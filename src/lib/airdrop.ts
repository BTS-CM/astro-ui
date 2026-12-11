import { humanReadableFloat } from "@/lib/common.ts";
import { getFullAccountDetails } from "@/nanoeffects/FullAccountDetails.ts";
import type { AccountBalance, Int64, ObjectId, Timestamp } from "@/types/chain";

const ACCOUNT_ID_REGEX = /^1\.2\.\d+$/;

/** A half-open ticket range `[from, to)` owned by one leaderboard entry. */
interface TicketRange {
  from: number;
  to: number;
}

/** One balance condensed from an account's balance objects. */
interface PoolBalance {
  asset_id: ObjectId;
  amount: Int64;
}

/** One weighted participant of the airdrop leaderboard. */
interface LeaderboardEntry {
  id: ObjectId;
  name: string | undefined;
  amount: number;
  range: TicketRange;
  votes: string[];
  balances: PoolBalance[];
  ltm: boolean;
}

/** Minimal entry shape accepted by {@link buildLeaderboardFromEntries}. */
interface LeaderboardSourceEntry {
  id: ObjectId;
  name?: string;
  weight: number;
  ltm?: boolean;
  votes?: string[];
  balances?: PoolBalance[];
}

/**
 * Loose shape of the `get_full_accounts` payload. Nodes nest the account
 * object differently across versions (a `[account, extra]` pair, or one object
 * carrying `account` plus balances), so every field is optional and unknown
 * extras are preserved.
 */
interface FullAccountResponse {
  id?: ObjectId;
  name?: string;
  membership_expiration_date?: Timestamp;
  balances?: AccountBalance[];
  options?: { votes?: string[] };
  account?: FullAccountResponse;
  [key: string]: unknown;
}

/** One element of the `get_full_accounts` result array. */
type FullAccountPair = [FullAccountResponse, FullAccountResponse?] | FullAccountResponse;

/** One account of the candidate pool, enriched from a full-account response. */
interface EnrichedAccount {
  id: ObjectId;
  name: string | undefined;
  ltm: boolean;
  votes: string[];
  balances: PoolBalance[];
  raw: FullAccountResponse;
}

/** A 1.18.x ticket object (only the fields the weighting reads). */
interface TicketLike {
  account?: ObjectId;
  target_type?: string;
  current_type?: string;
  /** Locked amount; a decimal string, since `parseInt` consumes it. */
  amount?: { amount?: string };
}

/** A 1.8.x call order (only the fields the weighting reads). */
interface CallOrderLike {
  borrower?: ObjectId;
  collateral?: { amount?: Int64 };
}

/** One recipient parsed from pasted text or an uploaded file. */
interface AirdropRecipient {
  account: string;
  amount?: number;
}

/** Intermediate row produced while parsing a recipient list. */
interface RawRecipientRow {
  account: string | undefined;
  amount?: number;
}

/**
 * One non-array row of a pasted/uploaded JSON recipient list.  This is raw
 * JSON, so the fields stay `unknown` until the parser coerces them.
 */
type RecipientJsonScalar =
  | string
  | { account?: unknown; amount?: unknown; [key: string]: unknown };

/** One row of a pasted/uploaded JSON recipient list (a tuple or a scalar). */
type RecipientJsonRow = unknown[] | RecipientJsonScalar;

/** Result of {@link parseRecipients}. */
interface ParsedRecipients {
  recipients: AirdropRecipient[];
  errors: string[];
  warnings: string[];
}

/** A recipient amount after conversion to display units and satoshis. */
interface ComputedAmount {
  account: string;
  humanAmount: number;
  satoshis: number;
}

/** Distribution mode for {@link computeAmounts}. */
type AirdropMode = "fixed" | "equal" | "custom";

/** Options for {@link computeAmounts}. */
interface ComputeAmountsOptions {
  fixedAmount?: number;
  totalAmount?: number;
  precision: number;
}

/** Serialized size model of a transfer operation vs the transaction header. */
interface ByteModel {
  perOp: number;
  header: number;
}

/** One entry of the offline fee schedule (`{ id, data }` pairs from fees.json). */
interface FeeScheduleEntry {
  id: number;
  data?: {
    fee?: number;
    price_per_kbyte?: number;
    [key: string]: unknown;
  } | null;
  [key: string]: unknown;
}

/** Transfer base fee and per-kbyte price, in core-asset satoshis. */
interface TransferFeeRates {
  fee: number;
  pricePerKbyte: number;
}

/** A transfer operation ready for serialization. */
interface TransferOperation {
  fee: { amount: number; asset_id: string };
  from: string;
  to: string;
  amount: { amount: string; asset_id: string };
  extensions: Record<string, never>;
}

// Maximum ticket number in the [0,1023]³ cube.  Coordinates are packed with a
// 3-D Morton (Z-order) curve: 30 bits total, 10 bits per axis (x→bits 0,3,6…,
// y→1,4,7…, z→2,5,8…).  Morton is an exact bijection onto `[0, 2³⁰−1]` for a
// power-of-two cube, so the holder ranges tile the space with no gaps, no
// overlaps, and — crucially — no "dead" ranges, and a drawn point's ticket maps
// back to a spatially-local cube coordinate.  x,y,z ∈ [0,1023] ⇒ max = 2³⁰−1.
const CUBE_TICKETS = 1073741823;

// @lat: [[lib#Airdrop engine]]
/**
 * Largest-remainder apportionment of `total` integer units across `weights`.
 * Each part is `floor(weight / wsum · total)`; any leftover units (always
 * fewer than `weights.length`) are handed to the largest fractional
 * remainders, so the parts always sum exactly to `total`.
 *
 * @param {number} total
 * @param {number[]} weights
 * @returns {number[]}
 */
function apportion(total: number, weights: readonly number[]): number[] {
  const N = weights.length;
  if (N === 0) return [];
  const wsum = weights.reduce((s, w) => s + Math.max(0, w), 0);
  if (wsum <= 0) {
    // No meaningful weights: spread as evenly as possible.
    const base = Math.floor(total / N);
    const parts: number[] = new Array(N).fill(base);
    let rem = total - base * N;
    for (let i = 0; i < rem; i++) parts[i] += 1;
    return parts;
  }
  const quota = weights.map((w) => (Math.max(0, w) / wsum) * total);
  const floorQ = quota.map((q) => Math.floor(q));
  const allocated = floorQ.reduce((s, q) => s + q, 0);
  const leftover = total - allocated;
  const order = quota
    .map((q, i) => ({ i, frac: q - Math.floor(q) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < leftover; k++) floorQ[order[k].i] += 1;
  return floorQ;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Like {@link apportion} but guarantees every entry receives at least `min`
 * units, so even the tiniest holder owns a winnable cube position.  When the
 * total is too small to give everyone `min`, falls back to plain proportional
 * apportionment.
 *
 * @param {number} total
 * @param {number[]} weights
 * @param {number} min
 * @returns {number[]}
 */
function apportionWithMin(total: number, weights: readonly number[], min: number): number[] {
  const N = weights.length;
  if (N === 0) return [];
  if (N * min > total) return apportion(total, weights);
  const parts: number[] = new Array(N).fill(min);
  const extra = apportion(total - N * min, weights);
  for (let i = 0; i < N; i++) parts[i] += extra[i];
  return parts;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Rewrite each leaderboard entry's `range` so the union of all ranges tiles
 * the entire cube ticket space `[0, CUBE_TICKETS]` with no gaps or overlaps,
 * proportional to each entry's `amount`, and with a minimum width of one so
 * every participant is winnable.  This makes any drawn cube coordinate (the
 * Morton `x/y/z` packing of a ticket) fall inside exactly one account's range
 * — i.e. every ticket maps to a holder and the cube becomes a faithful map of
 * ownership.
 *
 * @param {Array<{amount:number, range:{from:number,to:number}}>} leaderboard
 */
function normalizeRangesToCube(leaderboard: LeaderboardEntry[]): void {
  const N = leaderboard.length;
  if (N === 0) return;
  const weights = leaderboard.map((a) => Math.max(0, Number(a.amount) || 0));
  const parts = apportionWithMin(CUBE_TICKETS, weights, 1);
  let from = 0;
  for (let i = 0; i < N; i++) {
    const to = from + parts[i];
    leaderboard[i].range = { from, to };
    from = to;
  }
}

// @lat: [[lib#Airdrop engine]]
/**
 * Fetch on-chain details for a list of account ids (the "candidate pool")
 * used by the algorithm-based airdrop calculator. Mirrors the reference app's
 * "leaderboard" enrichment, but sourced from user-provided accounts instead of
 * TUSC ticket objects.
 *
 * @param {string[]} accountIDs
 * @param {string} chain "bitshares" | "bitshares_testnet"
 * @param {string} [specificNode]
 * @returns {Promise<Array<{id:string,name:string,ltm:boolean,votes:string[],balances:Array<{asset_id:string,amount:string}>,raw:object}>>}
 */
async function enrichPool(
  accountIDs: string[],
  chain: string,
  specificNode?: string | null,
): Promise<EnrichedAccount[]> {
  const enriched: EnrichedAccount[] = [];
  const batches = sliceIntoChunks(accountIDs, 20);
  for (const batch of batches) {
    const results = await Promise.all(
      batch.map(async (id) => {
        try {
          const resp = await getFullAccountDetails(chain, id, specificNode) as
            | FullAccountPair[]
            | undefined;
          const pair = resp && resp[0];
          let account: FullAccountResponse | undefined;
          let extra: FullAccountResponse = {};
          if (Array.isArray(pair)) {
            account = pair[0];
            extra = pair[1] || {};
          } else if (pair && pair.account) {
            account = pair.account;
            extra = pair;
          } else {
            account = pair;
          }
          if (!account || !account.id) return null;

          const balances = (extra.balances || account.balances || []).map(
            (b) => ({
              asset_id: b.asset_type,
              amount: b.balance,
            }),
          );

          const membershipExpiry = account.membership_expiration_date;
          const ltm =
            !!membershipExpiry &&
            new Date(`${membershipExpiry}Z`).getTime() > Date.now();

          return {
            id: account.id,
            name: account.name,
            ltm,
            votes: (account.options && account.options.votes) || [],
            balances,
            raw: account,
          };
        } catch (error) {
          console.log({ enrichPoolError: id, error });
          return null;
        }
      }),
    );
    enriched.push(...(results.filter(Boolean) as EnrichedAccount[]));
  }
  return enriched;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Turn enriched accounts into a weighted "leaderboard" where each account owns
 * a contiguous half-open [from, to) range proportional to its weight. The
 * signature-derived
 * lottery algorithms draw a number in this range to select a winner.
 *
 * @param {Array} accounts result of enrichPool
 * @param {string|null} weightAssetId if set, weight = balance of this asset
 * @returns {Array<{id:string,name:string,amount:number,range:{from:number,to:number},votes:string[],balances:Array,ltm:boolean}>}
 */
function buildLeaderboard(
  accounts: EnrichedAccount[],
  weightAssetId: ObjectId | null = null,
): LeaderboardEntry[] {
  const leaderboard: LeaderboardEntry[] = [];
  for (const acc of accounts) {
    let weight = 1;
    if (weightAssetId) {
      const bal = acc.balances.find((b) => b.asset_id === weightAssetId);
      weight = bal ? Number(bal.amount) : 0;
      if (!Number.isFinite(weight) || weight < 0) weight = 0;
    }
    const w = Math.max(weight, 0);
    leaderboard.push({
      id: acc.id,
      name: acc.name,
      amount: w,
      range: { from: 0, to: 0 },
      votes: acc.votes,
      balances: acc.balances,
      ltm: acc.ltm,
    });
  }
  normalizeRangesToCube(leaderboard);
  return leaderboard;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Build a leaderboard from pre-computed entries (used by the non-manual pool
 * sources: tickets, call orders, asset holders). Each entry supplies its own
 * weight directly.
 *
 * @param {Array<{id:string,name?:string,weight:number,ltm?:boolean,votes?:string[],balances?:Array}>} entries
 * @returns {Array}
 */
function buildLeaderboardFromEntries(entries: LeaderboardSourceEntry[]): LeaderboardEntry[] {
  const leaderboard: LeaderboardEntry[] = [];
  for (const e of entries) {
    const w = Math.max(Number(e.weight) || 0, 0);
    leaderboard.push({
      id: e.id,
      name: e.name || e.id,
      amount: w,
      range: { from: 0, to: 0 },
      votes: e.votes || [],
      balances: e.balances || [],
      ltm: !!e.ltm,
    });
  }
  normalizeRangesToCube(leaderboard);
  return leaderboard;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Effective (weighted) ticket amount, mirroring the reference app. Locks are
 * multiplied so longer locks count for more of the leaderboard range.
 */
function effectiveTicketAmount(ticket: TicketLike): number {
  const type = ticket.target_type || ticket.current_type;
  let amt = parseInt(ticket.amount && ticket.amount.amount ? ticket.amount.amount : 0 as unknown as string, 10);
  if (type === "lock_180_days") amt *= 2;
  else if (type === "lock_360_days") amt *= 4;
  else if (type === "lock_720_days") amt *= 8;
  else if (type === "lock_forever") amt *= 8;
  else amt = 0;
  return amt;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Build a leaderboard weighted by Bitshares ticket locks.
 * @param {Array} tickets objects from list_tickets (1.18.x)
 */
function buildTicketLeaderboard(tickets: readonly TicketLike[]): LeaderboardEntry[] {
  const byAccount: Record<string, number> = {};
  for (const tk of tickets) {
    if (!tk || !tk.account) continue;
    const amt = effectiveTicketAmount(tk);
    if (!amt) continue;
    byAccount[tk.account] = (byAccount[tk.account] || 0) + amt;
  }
  const entries = Object.entries(byAccount).map(([id, weight]) => ({
    id,
    weight,
  }));
  return buildLeaderboardFromEntries(entries);
}

// @lat: [[lib#Airdrop engine]]
/**
 * Build a leaderboard weighted by call-order (debt) collateral. Each call order
 * is a 1.8.x object with a `borrower` account and `collateral` amount.
 * @param {Array} callOrders call order objects
 */
function buildCallOrderLeaderboard(callOrders: readonly CallOrderLike[]): LeaderboardEntry[] {
  const byAccount: Record<string, number> = {};
  for (const co of callOrders) {
    if (!co || !co.borrower) continue;
    const amt = Number(co.collateral && co.collateral.amount ? co.collateral.amount : 0);
    if (!amt) continue;
    byAccount[co.borrower] = (byAccount[co.borrower] || 0) + amt;
  }
  const entries = Object.entries(byAccount).map(([id, weight]) => ({
    id,
    weight,
  }));
  return buildLeaderboardFromEntries(entries);
}

// @lat: [[lib#Airdrop engine]]
/**
 * Parse a recipient list from pasted text or an uploaded file.
 *
 * Accepted formats (one recipient per line, comma/tab/space or JSON):
 *  - JSON array: [{"account":"1.2.1","amount":10}, ...] or [["1.2.1",10], ...]
 *  - CSV / text:  "1.2.1,10" | "1.2.1 10" | "1.2.1"
 *
 * No network calls are made; recipients are expected to be account ids (1.2.x).
 *
 * @param {string} input raw text
 * @returns {{recipients: Array<{account:string, amount?:number}>, errors: string[], warnings: string[]}}
 */
function parseRecipients(input: string): ParsedRecipients {
  const recipients: AirdropRecipient[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!input || !input.trim()) {
    return { recipients, errors: ["Empty recipient list"], warnings };
  }

  const trimmed = input.trim();
  const looksLikeJson = trimmed.startsWith("[") || trimmed.startsWith("{");

  let rawRows: RawRecipientRow[] = [];
  if (looksLikeJson) {
    try {
      // Raw JSON: a row is a tuple, a bare account string or an object.
      const parsed = JSON.parse(trimmed) as RecipientJsonRow[] | RecipientJsonScalar;
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      rawRows = arr.map((row) => {
        if (Array.isArray(row)) return { account: String(row[0]), amount: row[1] !== undefined ? Number(row[1]) : undefined };
        if (typeof row === "string") return { account: row };
        return { account: row.account !== undefined ? String(row.account) : undefined, amount: row.amount !== undefined ? Number(row.amount) : undefined };
      });
    } catch (e) {
      errors.push("Unable to parse JSON recipient list");
      return { recipients, errors, warnings };
    }
  } else {
    const lines = trimmed.split(/\r?\n/);
    for (const line of lines) {
      const clean = line.trim();
      if (!clean || clean.startsWith("#")) continue;
      // split on comma, tab or whitespace
      const parts = clean.split(/[\s,;\t]+/).filter((p) => p.length);
      if (!parts.length) continue;
      const account = parts[0];
      const amount = parts[1] !== undefined && parts[1] !== "" ? Number(parts[1]) : undefined;
      rawRows.push({ account, amount });
    }
  }

  const seen = new Map<string, boolean>();
  for (const row of rawRows) {
    const account = (row.account || "").trim();
    if (!account) continue;
    if (!ACCOUNT_ID_REGEX.test(account)) {
      errors.push(`Invalid account id: ${account}`);
      continue;
    }
    let amount: number | undefined;
    if (row.amount !== undefined && (row.amount as number | string) !== "" && !Number.isNaN(row.amount)) {
      amount = Number(row.amount);
      if (amount <= 0) {
        errors.push(`Amount must be greater than 0 for ${account}`);
        continue;
      }
    }

    if (seen.has(account)) {
      warnings.push(`Duplicate account ignored: ${account}`);
      continue;
    }
    seen.set(account, true);
    recipients.push({ account, amount });
  }

  if (!recipients.length) {
    errors.push("No valid recipients found");
  }

  return { recipients, errors, warnings };
}

// @lat: [[lib#Airdrop engine]]
/**
 * Split an array into chunks of the given size.
 * @param {Array} arr
 * @param {number} size
 * @returns {Array<Array>}
 */
function sliceIntoChunks<T>(arr: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  const safeSize = Math.max(1, Math.floor(size));
  for (let i = 0; i < arr.length; i += safeSize) {
    chunks.push(arr.slice(i, i + safeSize));
  }
  return chunks;
}

/**
 * Estimate the serialized byte size of a single transfer operation vs the
 * fixed transaction header. Uses an offline TransactionBuilder probe (no
 * network) so we can compute how many recipients fit per transaction.
 * @returns {Promise<{perOp: number, header: number}>}
 */
let _byteModelCache: ByteModel | null = null;
// @lat: [[lib#Airdrop engine]]
async function estimateTransferByteModel(): Promise<ByteModel> {
  if (_byteModelCache) return _byteModelCache;
  const { default: TransactionBuilder } = await import("../bts/chain/TransactionBuilder");
  const mk = () => ({
    fee: { amount: 0, asset_id: "1.3.0" },
    from: "1.2.100",
    to: "1.2.200",
    amount: { amount: 100000, asset_id: "1.3.0" },
    extensions: {},
  });

  const build = async (count: number) => {
    const tr = new TransactionBuilder();
    for (let i = 0; i < count; i++) tr.add_type_operation("transfer", mk());
    tr.expiration = 1;
    tr.ref_block_num = 1;
    tr.ref_block_prefix = 1;
    await tr.finalize();
    return tr.tr_buffer!.byteLength;
  };

  const b1 = await build(1);
  const b2 = await build(2);
  const perOp = b2 - b1;
  const header = b1 - perOp;
  _byteModelCache = { perOp, header };
  return _byteModelCache;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Compute the serialized byte size for a batch of `count` recipients.
 * @param {number} count
 * @returns {Promise<number>}
 */
async function estimateBatchBytes(count: number): Promise<number> {
  const model = await estimateTransferByteModel();
  return model.header + model.perOp * count;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Given the chain's maximum transaction size, compute how many recipients fit.
 * @param {number} maxBytes
 * @param {{perOp:number, header:number}} model
 * @param {number} [safety=0.95] fraction of maxBytes to actually use
 * @returns {number}
 */
function maxRecipientsPerTx(maxBytes: number, model: ByteModel | null, safety = 0.95): number {
  if (!maxBytes || !model || model.perOp <= 0) return 1;
  const usable = Math.floor(maxBytes * safety) - model.header;
  if (usable <= 0) return 1;
  return Math.max(1, Math.floor(usable / model.perOp));
}

// @lat: [[lib#Airdrop engine]]
/**
 * Read the transfer base fee + price per kbyte from the offline fee schedule.
 * @param {Array<{id:number, data:{fee?:number, price_per_kbyte?:number}}>} globalParams
 * @returns {{fee:number, pricePerKbyte:number}}
 */
function getTransferFeeSat(globalParams: readonly FeeScheduleEntry[] | null | undefined): TransferFeeRates {
  const found = (globalParams || []).find((x) => x.id === 0);
  if (!found || !found.data) return { fee: 0, pricePerKbyte: 0 };
  return {
    fee: found.data.fee || 0,
    pricePerKbyte: found.data.price_per_kbyte || 0,
  };
}

// @lat: [[lib#Airdrop engine]]
/**
 * Estimate the network fee (in core asset satoshis) for a batch.
 * @param {number} batchSize
 * @param {number} transferFeeSat
 * @param {number} pricePerKbyteSat
 * @param {number} bytes
 * @returns {number}
 */
function estimateBatchFeeSat(batchSize: number, transferFeeSat: number, pricePerKbyteSat: number, bytes: number): number {
  const perOpFee = batchSize * transferFeeSat;
  const kbyteFee = pricePerKbyteSat * Math.ceil(bytes / 1000);
  return perOpFee + kbyteFee;
}

// @lat: [[lib#Airdrop engine]]
/**
 * Allocate amounts to recipients based on the chosen distribution mode.
 *  - "fixed": every recipient gets `fixedAmount`
 *  - "equal": `totalAmount` split equally (remainder to the first recipient)
 *  - "custom": use the per-recipient amount parsed from the input
 * @param {Array<{account:string, amount?:number}>} recipients
 * @param {"fixed"|"equal"|"custom"} mode
 * @param {{fixedAmount?:number, totalAmount?:number, precision:number}} opts
 * @returns {Array<{account:string, humanAmount:number, satoshis:number}>}
 */
function computeAmounts(recipients: readonly AirdropRecipient[], mode: AirdropMode, opts: ComputeAmountsOptions): ComputedAmount[] {
  const precision = opts.precision || 0;
  const factor = 10 ** precision;
  const round = (v: number) => Math.round(v * factor) / factor;

  if (mode === "fixed") {
    const amt = Number(opts.fixedAmount) || 0;
    return recipients.map((r) => ({
      account: r.account,
      humanAmount: amt,
      satoshis: Math.round(amt * factor),
    }));
  }

  if (mode === "equal") {
    const total = Number(opts.totalAmount) || 0;
    const n = recipients.length;
    if (n === 0) return [];
    const each = Math.floor((total / n) * factor) / factor;
    const remainder = round(total - each * n);
    return recipients.map((r, i) => {
      const amt = i === 0 ? round(each + remainder) : each;
      return {
        account: r.account,
        humanAmount: amt,
        satoshis: Math.round(amt * factor),
      };
    });
  }

  // custom
  return recipients.map((r) => {
    const amt = Number(r.amount) || 0;
    return {
      account: r.account,
      humanAmount: amt,
      satoshis: Math.round(amt * factor),
    };
  });
}

// @lat: [[lib#Airdrop engine]]
/**
 * Build an array of transfer operation objects for a batch.
 * @param {string} senderId
 * @param {string} assetId
 * @param {Array<{account:string, satoshis:number}>} batch
 * @returns {Array<object>}
 */
function buildTransferOps(senderId: string, assetId: string, batch: readonly { account: string; satoshis: number }[]): TransferOperation[] {
  return batch.map((r) => ({
    fee: { amount: 0, asset_id: "1.3.0" },
    from: senderId,
    to: r.account,
    amount: { amount: String(r.satoshis), asset_id: assetId },
    extensions: {},
  }));
}

export {
  ACCOUNT_ID_REGEX,
  apportion,
  parseRecipients,
  sliceIntoChunks,
  enrichPool,
  buildLeaderboard,
  buildLeaderboardFromEntries,
  effectiveTicketAmount,
  buildTicketLeaderboard,
  buildCallOrderLeaderboard,
  estimateTransferByteModel,
  estimateBatchBytes,
  maxRecipientsPerTx,
  getTransferFeeSat,
  estimateBatchFeeSat,
  computeAmounts,
  buildTransferOps,
  humanReadableFloat,
};
