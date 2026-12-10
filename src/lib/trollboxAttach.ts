/**
 * Trollbox attachment validation + resolution.
 *
 * Pure module (no DOM, no network, no store imports) so it can be unit
 * tested in Node. Trust model:
 * - Shape + ID structure are checked here with anchored regexes. Anything
 *   malformed decodes to null and never renders.
 * - Labels and navigation URLs are DERIVED from trusted sources
 *   (build-time asset/pool lists, live chain objects) — raw chain payload
 *   strings are never interpolated into hrefs. Symbols go through
 *   encodeURIComponent as a second barrier.
 */

export const ATTACH_TYPES = ["asset", "pair", "pool", "offer"];

// Protocol object type numbers (the middle of "1.<type>.<instance>").
// Stored on-chain instead of type name strings: 1-2 digits vs 5+ letters.
// Asset and pair share type 3 and are told apart by shape (id vs a/b).
// Barter has no chain object: 99 is an app-level namespace explicitly
// outside protocol object-type range, documented here to avoid collision.
const TYPE_NUMBER = { asset: 3, pair: 3, pool: 19, offer: 21, barter: 99 };
const VALID_TYPE_NUMS = [3, 19, 21, 99];
const BARTER_TYPE = 99;
const BARTER_MAX_LEGS = 10;

// Object-ID spaces per attachment type. Only the integer instance number
// is stored on-chain; the space prefix is re-attached on read. Storing
// bare integers saves bytes and lets validation prove the payload holds
// nothing but numbers. (Kept for legacy string-ID normalization.)
const TYPE_SPACE = {
  asset: "1.3.",
  pair: "1.3.",
  pool: "1.19.",
  offer: "1.21.",
};

// @lat: [[lib#Trollbox attachments]]
/** Coerce a type tag to its protocol type number. Legacy names map too. */
function toTypeNumber(t: any) {
  if (typeof t === "number") {
    return Number.isInteger(t) && VALID_TYPE_NUMS.includes(t) ? t : null;
  }
  if (
    typeof t === "string" &&
    Object.prototype.hasOwnProperty.call(TYPE_NUMBER, t)
  ) {
    return (TYPE_NUMBER as any)[t];
  }
  return null;
}

const LEGACY_ID_RE = /^1\.(\d+)\.(\d+)$/;

// @lat: [[lib#Trollbox attachments]]
/**
 * Coerce an ID to its integer instance number. Accepts canonical integers
 * and legacy "1.x.y" strings (space must match the expected type).
 * Anything else → null.
 */
function toIdNumber(value: any, space: any) {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === "string") {
    const m = LEGACY_ID_RE.exec(value);
    if (!m || `1.${m[1]}.` !== space || m[2].length > 15) {
      return null;
    }
    const n = Number(m[2]);
    return Number.isSafeInteger(n) ? n : null;
  }
  return null;
}

// @lat: [[lib#Trollbox attachments]]
function isPlainObject(v: any) {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

// @lat: [[lib#Trollbox attachments]]
/** Human amount string: positive decimal, at most 12 fraction digits
 *  (asset precision itself is checked against chain data at pick/send). */
function isAmountString(v: any) {
  return (
    typeof v === "string" &&
    /^\d+(\.\d{1,12})?$/.test(v) &&
    parseFloat(v) > 0
  );
}

// @lat: [[lib#Trollbox attachments]]
/** Validate one barter leg (offer/want): 1..10 unique-asset entries. */
function validBarterLeg(leg: any) {
  if (!Array.isArray(leg) || leg.length === 0 || leg.length > BARTER_MAX_LEGS) {
    return null;
  }
  const out = [];
  const seen = new Set();
  for (const e of leg) {
    if (!isPlainObject(e) || !hasExactKeys(e, ["a", "n"])) {
      return null;
    }
    const a = toIdNumber(e.a, "1.3.");
    if (a === null || seen.has(a)) {
      return null;
    }
    seen.add(a);
    if (!isAmountString(e.n)) {
      return null;
    }
    out.push({ a, n: e.n });
  }
  return out;
}

// @lat: [[lib#Trollbox attachments]]
/** Validate the optional barter escrow block. Absent → undefined. */
function validBarterEscrow(e: any) {
  if (e === undefined || e === null) {
    return undefined;
  }
  if (!isPlainObject(e) || !hasExactKeys(e, ["a", "f", "first"])) {
    return null;
  }
  const a = toIdNumber(e.a, "1.2.");
  if (a === null) {
    return null;
  }
  if (!isAmountString(e.f)) {
    return null;
  }
  if (e.first !== "me" && e.first !== "them") {
    return null;
  }
  return { a, f: e.f, first: e.first };
}

// @lat: [[lib#Trollbox attachments]]
function hasExactKeys(obj: any, keys: any) {
  const actual = Object.keys(obj).sort();
  const expected = [...keys].sort();
  return (
    actual.length === expected.length &&
    actual.every((k, i) => k === expected[i])
  );
}

// @lat: [[lib#Trollbox attachments]]
/**
 * Strictly validate a raw attachment (parsed from a chain message value).
 * Returns a canonical {t: <type number>, ...} object with INTEGER ids, or
 * null. Accepts legacy string tags ("asset"…) and legacy "1.x.y" string
 * IDs (normalized) for backward compatibility. Asset and pair share type
 * 3 and are told apart by shape (id vs a/b).
 * Rejects: non-objects, unknown types, missing/extra keys, non-numeric
 * values, space mismatches, identical pair legs. "__proto__" style keys
 * fail the exact-keys check.
 */
export function validateAttachmentShape(raw: any) {
  if (!isPlainObject(raw)) {
    return null;
  }
  const tn = toTypeNumber(raw.t);
  if (tn === null) {
    return null;
  }
  if (tn === BARTER_TYPE) {
    const hasEscrow = Object.prototype.hasOwnProperty.call(raw, "escrow");
    if (
      !hasExactKeys(
        raw,
        hasEscrow ? ["t", "offer", "want", "escrow"] : ["t", "offer", "want"]
      )
    ) {
      return null;
    }
    const offer = validBarterLeg(raw.offer);
    const want = validBarterLeg(raw.want);
    if (!offer || !want) {
      return null;
    }
    const out: any = { t: BARTER_TYPE, offer, want };
    if (hasEscrow) {
      const escrow = validBarterEscrow(raw.escrow);
      if (!escrow) {
        return null;
      }
      out.escrow = escrow;
    }
    return out;
  }
  const space = `1.${tn}.`;
  if (tn === 3 && hasExactKeys(raw, ["t", "a", "b"])) {
    const a = toIdNumber(raw.a, space);
    const b = toIdNumber(raw.b, space);
    if (a === null || b === null || a === b) {
      return null;
    }
    return { t: 3, a, b };
  }
  if (!hasExactKeys(raw, ["t", "id"])) {
    return null;
  }
  const id = toIdNumber(raw.id, space);
  if (id === null) {
    return null;
  }
  return { t: tn, id };
}

// @lat: [[lib#Trollbox attachments]]
/**
 * Display kind name for a (validated or dialog-built) attachment:
 * "asset" | "pair" | "pool" | "offer" | null. Used for icons, labels and
 * branching — never stored on-chain.
 */
export function attachKind(attach: any) {
  if (!isPlainObject(attach)) {
    return null;
  }
  if (attach.t === BARTER_TYPE) {
    return "barter";
  }
  if (
    attach.t === 3 &&
    typeof attach.a === "number" &&
    typeof attach.b === "number"
  ) {
    return "pair";
  }
  if (attach.t === 3 && typeof attach.id === "number") {
    return "asset";
  }
  if (attach.t === 19 && typeof attach.id === "number") {
    return "pool";
  }
  if (attach.t === 21 && typeof attach.id === "number") {
    return "offer";
  }
  return null;
}

// @lat: [[lib#Trollbox attachments]]
/** Full object ID for a stored type number + integer instance number. */
export function fullObjectId(typeNum: any, instance: any) {
  if (
    typeof typeNum !== "number" ||
    !VALID_TYPE_NUMS.includes(typeNum) ||
    typeof instance !== "number"
  ) {
    return null;
  }
  return `1.${typeNum}.${instance}`;
}

// @lat: [[lib#Trollbox attachments]]
/** Object IDs referenced by an attachment (for live existence checks). */
export function attachmentObjectIds(attach: any) {
  const kind = attachKind(attach);
  if (kind === "pair") {
    const a = fullObjectId(3, attach.a);
    const b = fullObjectId(3, attach.b);
    return a && b ? [a, b] : [];
  }
  if (kind === "barter") {
    const ids = [];
    for (const leg of [attach.offer, attach.want]) {
      if (!Array.isArray(leg)) {
        return [];
      }
      for (const e of leg) {
        if (!e || typeof e.a !== "number") {
          return [];
        }
        ids.push(`1.3.${e.a}`);
      }
    }
    if (
      attach.escrow &&
      typeof attach.escrow.a === "number"
    ) {
      ids.push(`1.2.${attach.escrow.a}`);
    }
    return ids;
  }
  if (!kind) {
    return [];
  }
  const id = fullObjectId(attach.t, attach.id);
  return id ? [id] : [];
}

// @lat: [[lib#Trollbox attachments]]
function findAsset(assets: any, id: any) {
  return (assets || []).find((a: any) => a && a.id === id) || null;
}

// ---- Cached-data layer: id index + amount caps (no network) ----

// Id sets + highest known instance per object space, memoized per list
// reference (WeakMap: build-time snapshots are stable, so this builds once).
// Lets resolution reject absurd instances BEFORE scanning, and resolve in
// O(1). Anything unknown stays hidden — same outcome as a list miss, so a
// stale snapshot can only hide (never invent) attachments.
const idIndexCache = new WeakMap();
// @lat: [[lib#Trollbox attachments]]
function idIndexFor(list: any, space: any) {
  const key = Array.isArray(list) ? list : null;
  if (key) {
    const cached = idIndexCache.get(key);
    if (cached) {
      return cached;
    }
  }
  const re = new RegExp(`^${space.split(".").join("\\.")}(\\d+)$`);
  const set = new Set();
  let max = -1;
  for (const item of list || []) {
    const id = item && item.id;
    if (typeof id !== "string") {
      continue;
    }
    const m = re.exec(id);
    if (!m) {
      continue;
    }
    const n = Number(m[1]);
    if (!Number.isSafeInteger(n) || n < 0) {
      continue;
    }
    set.add(n);
    if (n > max) {
      max = n;
    }
  }
  const entry = { set, max };
  if (key) {
    try {
      idIndexCache.set(key, entry);
    } catch {
      // non-extensible key: skip caching, entry is still correct
    }
  }
  return entry;
}
// @lat: [[lib#Trollbox attachments]]
function assetIdIndex(assets: any) {
  return idIndexFor(assets, "1.3.");
}
// @lat: [[lib#Trollbox attachments]]
function poolIdIndex(pools: any) {
  return idIndexFor(pools, "1.19.");
}

// @lat: [[lib#Trollbox attachments]]
/**
 * Amount validity against an asset's on-chain limits (cached data, exact
 * integer math — no float rounding): fraction digits must fit the asset
 * precision and the value must not exceed max_supply. Breach → false and
 * callers must reject the asset's presence entirely (hide, don't clamp).
 */
export function isAmountWithinAsset(amountStr: any, asset: any) {
  if (typeof amountStr !== "string" || !asset) {
    return false;
  }
  const precision = asset.precision;
  if (!Number.isInteger(precision) || precision < 0 || precision > 12) {
    return false;
  }
  const dot = amountStr.indexOf(".");
  const intPart = dot === -1 ? amountStr : amountStr.slice(0, dot);
  const fracPart = dot === -1 ? "" : amountStr.slice(dot + 1);
  if (!/^\d+$/.test(intPart)) {
    return false;
  }
  if (fracPart !== "" && !/^\d+$/.test(fracPart)) {
    return false;
  }
  if (fracPart.length > precision) {
    return false;
  }
  if (!(parseFloat(amountStr) > 0)) {
    return false;
  }
  // Cached snapshots are flat ({max_supply} top-level); live chain
  // objects nest it under options. Accept both — missing entirely means
  // malformed data and must reject (hide, never clamp).
  const opts = asset.options || {};
  const rawMax =
    asset.max_supply !== undefined && asset.max_supply !== null
      ? asset.max_supply
      : opts.max_supply;
  let maxInt;
  if (typeof rawMax === "string" && /^\d+$/.test(rawMax)) {
    maxInt = BigInt(rawMax);
  } else if (
    typeof rawMax === "number" &&
    Number.isInteger(rawMax) &&
    rawMax >= 0
  ) {
    maxInt = BigInt(rawMax);
  } else {
    return false;
  }
  const scale = 10n ** BigInt(precision);
  let amountInt;
  try {
    amountInt =
      BigInt(intPart) * scale +
      BigInt((fracPart + "0".repeat(precision)).slice(0, precision) || "0");
  } catch {
    return false;
  }
  return amountInt <= maxInt;
}

// @lat: [[lib#Trollbox attachments]]
function findPool(pools: any, id: any) {
  return (pools || []).find((p: any) => p && p.id === id) || null;
}

// @lat: [[lib#Trollbox attachments]]
function marketOf(a: any, b: any) {
  return `${encodeURIComponent(a)}_${encodeURIComponent(b)}`;
}

// @lat: [[lib#Trollbox attachments]]
/**
 * Resolve a validated attachment into a display label + navigation actions,
 * using ONLY trusted lists. Returns null when anything fails to resolve —
 * callers must not render in that case.
 *
 * @arg {object} attach - output of validateAttachmentShape
 * @arg {Array} assets - full asset objects ({id, symbol, bitasset_data_id?})
 * @arg {Array} pools - pool objects ({id, asset_a_id, asset_a_symbol, ...})
 */
/**
 * Resolve a validated attachment into a display label + navigation actions,
 * using ONLY trusted lists. Returns null when anything fails to resolve —
 * callers must not render in that case. Layered, cheapest first, no network:
 * offline shape (validateAttachmentShape, before this) → cached id bounds
 * + membership (instances past the highest known id short-circuit) →
 * cached amount caps (precision + max_supply per asset). Live existence is
 * proven separately at send time (verifyAttachmentOnChain).
 *
 * @arg {object} attach - output of validateAttachmentShape
 * @arg {object} lists - {assets, pools} build-time lists
 * @arg {object} context - {counterparty} message-author account id, used
 *   only by the barter proceed link
 */
export function resolveAttachmentMeta(
  attach: any,
  { assets = [], pools = [] } = {},
  context = {}
) {
  const kind = attachKind(attach);
  if (!kind) {
    return null;
  }
  // Cached id bounds (no network): highest known instances for this
  // snapshot. Anything past them short-circuits to hidden below.
  const assetIdx = assetIdIndex(assets);
  const poolIdx = poolIdIndex(pools);
  if (kind === "barter") {
    const resolveLeg = (leg: any) => {
      if (!Array.isArray(leg)) {
        return null;
      }
      const out = [];
      for (const e of leg) {
        if (
          !e ||
          typeof e.a !== "number" ||
          typeof e.n !== "string"
        ) {
          return null;
        }
        // Layer 2a: instance past the highest cached id (or absent from
        // the set) rejects the asset's presence before any scan.
        if (e.a > assetIdx.max || !assetIdx.set.has(e.a)) {
          return null;
        }
        const asset = findAsset(assets, `1.3.${e.a}`);
        if (!asset || typeof asset.symbol !== "string") {
          return null;
        }
        // Layer 2b: amount must fit precision and max_supply — breach
        // rejects the asset's presence entirely (hide, never clamp).
        if (!isAmountWithinAsset(e.n, asset)) {
          return null;
        }
        out.push({
          instance: e.a,
          id: `1.3.${e.a}`,
          symbol: asset.symbol,
          amount: e.n,
        });
      }
      return out;
    };
    const offer = resolveLeg(attach.offer);
    const want = resolveLeg(attach.want);
    if (!offer || !want) {
      return null;
    }
    let escrow = null;
    if (attach.escrow) {
      const e = attach.escrow;
      if (
        typeof e.a !== "number" ||
        typeof e.f !== "string" ||
        (e.first !== "me" && e.first !== "them")
      ) {
        return null;
      }
      // Fee is paid in the core asset: enforce its precision and max
      // supply when 1.3.0 is in the cached list, else a precision-only
      // gate (5 = BTS/TEST precision). Breach hides the attachment.
      const coreAsset = findAsset(assets, "1.3.0");
      const feeOk = coreAsset
        ? isAmountWithinAsset(e.f, coreAsset)
        : /^\d+(\.\d{1,5})?$/.test(e.f) && parseFloat(e.f) > 0;
      if (!feeOk) {
        return null;
      }
      escrow = { account: `1.2.${e.a}`, fee: e.f, first: e.first };
    }
    const actions = [];
    const counterparty = (context as any).counterparty;
    if (typeof counterparty === "string" && /^1\.2\.\d+$/.test(counterparty)) {
      // Viewer takes the opposite side of the poster: the viewer's offer
      // is the poster's want and vice versa. "first" flips perspective —
      // creator-first "me" means the viewer goes second.
      const legParam = (entries: any) =>
        entries.map((e: any) => `1.3.${e.instance}:${e.amount}`).join(",");
      const params = new URLSearchParams();
      params.set("from", legParam(want));
      params.set("to", legParam(offer));
      params.set("counterparty", counterparty);
      if (escrow) {
        params.set("escrow", escrow.account);
        params.set("escrowFee", escrow.fee);
        params.set("first", escrow.first === "me" ? "counterparty" : "self");
      }
      actions.push({
        key: "proceed",
        href: `/barter.html?${params.toString()}`,
      });
    }
    return { type: "barter", details: { offer, want, escrow }, actions };
  }
  switch (kind) {
    case "asset": {
      if (attach.id > assetIdx.max || !assetIdx.set.has(attach.id)) return null;
      const asset = findAsset(assets, fullObjectId(3, attach.id));
      if (!asset || typeof asset.symbol !== "string") return null;
      const sym = asset.symbol;
      const quote = sym === "BTS" ? "USD" : "BTS";
      const actions = [
        { key: "trade", href: `/dex.html?market=${marketOf(sym, quote)}` },
        { key: "borrow", href: `/borrow.html?tab=searchOffers&searchTab=borrow&searchText=${encodeURIComponent(sym)}` },
        { key: "lend", href: `/lend.html?asset=${encodeURIComponent(sym)}` },
      ];
      if (asset.bitasset_data_id) {
        actions.push({ key: "asset", href: `/smartcoin.html?id=${encodeURIComponent(fullObjectId(3, attach.id) as string)}` });
      }
      return { type: "asset", label: sym, actions };
    }
    case "pair": {
      if (
        attach.a > assetIdx.max ||
        attach.b > assetIdx.max ||
        !assetIdx.set.has(attach.a) ||
        !assetIdx.set.has(attach.b)
      )
        return null;
      const a = findAsset(assets, fullObjectId(3, attach.a));
      const b = findAsset(assets, fullObjectId(3, attach.b));
      if (!a || !b || typeof a.symbol !== "string" || typeof b.symbol !== "string") {
        return null;
      }
      const market = marketOf(a.symbol, b.symbol);
      return {
        type: "pair",
        label: `${a.symbol}/${b.symbol}`,
        actions: [
          { key: "limit", href: `/dex.html?market=${market}` },
          { key: "instant", href: `/instant_trade.html?market=${market}` },
        ],
      };
    }
    case "pool": {
      if (attach.id > poolIdx.max || !poolIdx.set.has(attach.id)) return null;
      const pool = findPool(pools, fullObjectId(19, attach.id));
      if (
        !pool ||
        typeof pool.asset_a_symbol !== "string" ||
        typeof pool.asset_b_symbol !== "string"
      ) {
        return null;
      }
      const id = encodeURIComponent(fullObjectId(19, attach.id) as string);
      return {
        type: "pool",
        label: `${pool.asset_a_symbol}/${pool.asset_b_symbol}`,
        actions: [
          { key: "swap", href: `/swap.html?pool=${id}` },
          { key: "stake", href: `/stake.html?pool=${id}` },
        ],
      };
    }
    case "offer": {
      // Offers have no build-time list; the label is the instance number
      // (credit-page "#N" convention) and details are live-verified when
      // the dialog opens.
      return {
        type: "offer",
        label: `#${attach.id}`,
        actions: [
          {
            key: "view",
            href: `/offer.html?id=${encodeURIComponent(fullObjectId(21, attach.id) as string)}`,
          },
        ],
      };
    }
    default:
      return null;
  }
}
