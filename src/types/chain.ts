/**
 * Shared BitShares chain domain types.
 *
 * These describe the JSON the node returns (and the app passes around):
 * plain objects keyed by field name, with a `1.x.y` object id. Field names
 * mirror the C++ core structs in `bitshares-core-develop`; 64-bit integers
 * arrive over JSON-RPC as decimal strings, hence `Int64`.
 *
 * Shapes are intentionally open (`[key: string]: unknown`): the node adds
 * fields across hardforks, so consumers can always fall back to narrowing
 * an unknown field instead of casting.
 */

/** Object id in `space.type.instance` form, e.g. `1.2.123`. */
export type ObjectId = string;

/** Chain timestamp, `YYYY-MM-DDTHH:mm:ss` (UTC, no zone suffix). */
export type Timestamp = string;

/** 64-bit integer over JSON: usually a decimal string, sometimes a number. */
export type Int64 = string | number;

/** Base of every chain object: a string id plus open fields. */
export interface ChainObject {
  id: ObjectId;
  [key: string]: unknown;
}

/** An amount of one asset, as stored on chain. */
export interface AssetAmount {
  amount: Int64;
  asset_id: ObjectId;
}

/** Base/quote pair, as stored on chain. */
export interface Price {
  base: AssetAmount;
  quote: AssetAmount;
}

/** Owner/active authority of an account. */
export interface Authority {
  weight_threshold: number;
  account_auths: [ObjectId, number][];
  key_auths: [string, number][];
  address_auths: [string, number][];
}

export interface AccountOptions {
  memo_key: string;
  voting_account: ObjectId;
  num_witness: number;
  num_committee: number;
  votes: ObjectId[];
  extensions: unknown[];
}

/**
 * A `1.2.x` account object, including the indexes ChainStore attaches when
 * hydrating a full account.
 */
export interface Account extends ChainObject {
  name: string;
  owner: Authority;
  active: Authority;
  options: AccountOptions;
  statistics: ObjectId;
  membership_expiration_date: Timestamp;
  registrar: ObjectId;
  referrer: ObjectId;
  lifetime_referrer: ObjectId;
  network_fee_percentage: number;
  lifetime_referrer_fee_percentage: number;
  referrer_rewards_percentage: number;
  whitelisting_accounts: ObjectId[];
  whitelisted_accounts: ObjectId[];
  blacklisted_accounts: ObjectId[];
  blacklisting_accounts: ObjectId[];

  // Attached by ChainStore.fetchFullAccount / _updateObject.
  balances?: Record<ObjectId, ObjectId>;
  orders?: Set<ObjectId>;
  call_orders?: Set<ObjectId>;
  settle_orders?: Set<ObjectId>;
  proposals?: Set<ObjectId>;
  htlcs_to?: Set<ObjectId>;
  htlcs_from?: Set<ObjectId>;
  vesting_balances?: Set<ObjectId>;
  assets?: Asset[];
  referrer_name?: string;
  registrar_name?: string;
  lifetime_referrer_name?: string;
  more_data_available?: unknown;
}

export interface AssetOptions {
  max_supply: Int64;
  market_fee_percent: number;
  max_market_fee: Int64;
  issuer_permissions: number;
  flags: number;
  core_exchange_rate: Price;
  whitelist_authorities: ObjectId[];
  blacklist_authorities: ObjectId[];
  whitelist_markets: ObjectId[];
  blacklist_markets: ObjectId[];
  description: string;
  extensions: unknown[];
}

/** `2.3.x` per-asset dynamic data. */
export interface AssetDynamicData extends ChainObject {
  current_supply: Int64;
  confidential_supply: Int64;
  accumulated_fees: Int64;
  fee_pool: Int64;
  total_market_fees: AssetAmount;
}

/** `2.4.x` market-issued asset data. */
export interface AssetBitassetData extends ChainObject {
  asset_id: ObjectId;
  current_feed: PriceFeed;
  current_feed_publication_time: Timestamp;
  options: {
    feed_lifetime_sec: number;
    minimum_feeds: number;
    force_settlement_delay_sec: number;
    force_settlement_offset_percent: number;
    maximum_force_settlement_volume: number;
    short_backing_asset: ObjectId;
    extensions: unknown[];
  };
  /** `flat_map<account, pair<time, feed>>` serializes as nested pairs. */
  feeds: [ObjectId, [Timestamp, PriceFeed]][];
  median_feed: PriceFeed;
  settlement_price: Price;
  settlement_fund: Int64;
  individual_settlement_debt?: Int64;
  individual_settlement_fund?: Int64;
  is_prediction_market: boolean;
  extensions: unknown[];
}

export interface PriceFeed {
  settlement_price: Price;
  maintenance_collateral_ratio: number;
  maximum_short_squeeze_ratio: number;
  core_exchange_rate: Price;
  /** BSIP-77; absent on older nodes. */
  initial_collateral_ratio?: number;
}

/** A `1.3.x` asset object. */
export interface Asset extends ChainObject {
  symbol: string;
  precision: number;
  issuer: ObjectId;
  options: AssetOptions;
  dynamic_asset_data_id: ObjectId;
  bitasset_data_id?: ObjectId;
  for_liquidity_pool?: ObjectId;

  // Attached by the data layer / ChainStore.
  bitasset?: AssetBitassetData;
  dynamic?: AssetDynamicData;
}

/** A `1.7.x` limit order. */
export interface LimitOrder extends ChainObject {
  expiration: Timestamp;
  seller: ObjectId;
  for_sale: Int64;
  sell_price: Price;
  deferred_fee: Int64;
  deferred_paid_fee?: AssetAmount;
  on_fill?: unknown[];
  take_profit_order_id?: ObjectId;
}

/** A `1.8.x` call order (margin position). */
export interface CallOrder extends ChainObject {
  borrower: ObjectId;
  collateral: Int64;
  debt: Int64;
  call_price: Price;
  /** BSIP-77: maximum CR to maintain when selling collateral on margin call. */
  target_collateral_ratio?: number;
}

/** A `1.4.x` force-settlement order. */
export interface SettleOrder extends ChainObject {
  owner: ObjectId;
  balance: AssetAmount;
  settlement_date: Timestamp;
}

/** A `1.19.x` liquidity pool. */
export interface LiquidityPool extends ChainObject {
  asset_a: ObjectId;
  asset_b: ObjectId;
  balance_a: Int64;
  balance_b: Int64;
  share_asset: ObjectId;
  taker_fee_percent: number;
  withdrawal_fee_percent: number;
  virtual_value: Int64;

  // Attached when resolved through ChainStore.
  asset_a_obj?: Asset;
  asset_b_obj?: Asset;
  share_asset_obj?: Asset;
}

/** A `1.10.x` proposal. */
export interface Proposal extends ChainObject {
  expiration_time: Timestamp;
  review_period_time?: Timestamp;
  proposed_transaction: Record<string, unknown>;
  required_active_approvals: ObjectId[];
  available_active_approvals: ObjectId[];
  required_owner_approvals: ObjectId[];
  available_owner_approvals: ObjectId[];
  available_key_approvals: string[];
  proposer: ObjectId;
  fail_reason: string;
}

/** Hash and time locks of an HTLC. */
export interface HtlcConditions {
  hash_lock: { preimage_hash: string; preimage_size: number };
  time_lock: { expiration: Timestamp };
}

/** Escrowed transfer of an HTLC. */
export interface HtlcTransfer {
  from: ObjectId;
  to: ObjectId;
  amount: Int64;
  asset_id: ObjectId;
}

/** A `1.16.x` HTLC. */
export interface Htlc extends ChainObject {
  transfer: HtlcTransfer;
  conditions: HtlcConditions;
  memo?: { from: string; to: string; nonce: Int64; message: string } | null;
}

/** Linear vesting policy (`vesting_policy` variant 0). */
export interface LinearVestingPolicy {
  begin_timestamp: Timestamp;
  vesting_cliff_seconds: number;
  vesting_duration_seconds: number;
  begin_balance: Int64;
}

/** Coin-days vesting policy (`vesting_policy` variant 1). */
export interface CddVestingPolicy {
  vesting_seconds: number;
  coin_seconds_earned: string;
  start_claim: Timestamp;
  coin_seconds_earned_last_update: Timestamp;
}

/** A `1.13.x` vesting balance. `policy` is a `[type, policy]` static variant. */
export interface VestingBalance extends ChainObject {
  owner: ObjectId;
  balance: AssetAmount;
  policy: [
    type: number,
    policy: LinearVestingPolicy | CddVestingPolicy | Record<string, unknown>,
  ];
  balance_type?: string;
}

/** A `1.14.x` worker object. */
export interface Worker extends ChainObject {
  worker_account: ObjectId;
  work_begin_date: Timestamp;
  work_end_date: Timestamp;
  daily_pay: Int64;
  worker: Record<string, unknown>;
  vote_for: ObjectId;
  vote_against: ObjectId;
  total_votes_for: Int64;
  total_votes_against: Int64;
  name: string;
  url: string;
}

/** A `1.6.x` witness object. */
export interface Witness extends ChainObject {
  witness_account: ObjectId;
  last_aslot: number;
  signing_key: string;
  vote_id: string;
  total_votes: Int64;
  url: string;
  total_missed: number;
  last_confirmed_block_num: number;
}

/** A `1.5.x` committee member object. */
export interface CommitteeMember extends ChainObject {
  committee_member_account: ObjectId;
  vote_id: string;
  total_votes: Int64;
  url: string;
}

/** A `1.15.x` balance object (blind transfers). */
export interface BalanceObject extends ChainObject {
  owner: ObjectId;
  balance: AssetAmount;
  last_claim_date: Timestamp;
}

/** A `2.5.x` account balance object. */
export interface AccountBalance extends ChainObject {
  owner: ObjectId;
  asset_type: ObjectId;
  balance: Int64;
}

/** A `1.21.x` credit offer. */
export interface CreditOffer extends ChainObject {
  owner_account: ObjectId;
  asset_type: ObjectId;
  total_balance: Int64;
  current_balance: Int64;
  min_deal_amount: Int64;
  auto_disable_time: Timestamp;
  acceptable_collateral: [ObjectId, Price][];
  acceptable_borrowers: [ObjectId, Int64][];
  fee_rate: number;
  max_duration_seconds: number;
  enabled: boolean;
  extensions: unknown[];
}

/** A `1.22.x` credit deal. */
export interface CreditDeal extends ChainObject {
  borrower: ObjectId;
  offer_id: ObjectId;
  offer_owner: ObjectId;
  debt_asset: ObjectId;
  debt_amount: Int64;
  collateral_asset: ObjectId;
  collateral_amount: Int64;
  fee_rate: number;
  latest_repay_time: Timestamp;
  auto_repay?: number;
}

/** A `2.x` credit deal summary (implementation space). */
export interface CreditDealSummary extends ChainObject {
  borrower: ObjectId;
  offer_id: ObjectId;
  offer_owner: ObjectId;
  debt_asset: ObjectId;
  total_debt_amount: Int64;
}

/** A `2.0.0` global properties object. */
export interface GlobalProperties extends ChainObject {
  parameters: ChainParameters;
  next_available_vote_id: number;
  active_committee_members: ObjectId[];
  active_witnesses: ObjectId[];
}

export interface ChainParameters {
  current_fees: {
    parameters: [number, FeeSchedule | unknown][];
    scale: number;
  };
  block_interval: number;
  maintenance_interval: number;
  maintenance_skip_slots: number;
  committee_proposal_review_period: number;
  maximum_transaction_size: number;
  maximum_block_size: number;
  maximum_time_until_expiration: number;
  maximum_proposal_lifetime: number;
  maximum_asset_whitelist_authorities: number;
  maximum_asset_feed_publishers: number;
  maximum_witness_count: number;
  maximum_committee_count: number;
  maximum_authority_membership: number;
  reserve_percent_of_fee: number;
  network_percent_of_fee: number;
  lifetime_referrer_percent_of_fee: number;
  cashback_vesting_period_seconds: number;
  cashback_vesting_threshold: Int64;
  count_non_member_votes: boolean;
  allow_non_member_whitelists: boolean;
  witness_pay_per_block: Int64;
  worker_budget_per_day: Int64;
  max_predicate_opcode: number;
  fee_liquidation_threshold: Int64;
  accounts_per_fee_scale: number;
  account_fee_scale_bitshifts: number;
  max_authority_depth: number;
  extensions: unknown[];
}

/** Per-operation fee entry (see `operations.ts` fee parameter types). */
export interface FeeSchedule {
  fee?: Int64;
  basic_fee?: Int64;
  premium_fee?: Int64;
  price_per_kbyte?: Int64;
  [key: string]: Int64 | undefined;
}

/** A `2.1.0` dynamic global properties object. */
export interface DynamicGlobalProperties extends ChainObject {
  head_block_number: number;
  head_block_id: string;
  time: Timestamp;
  current_witness: ObjectId;
  next_maintenance_time: Timestamp;
  last_budget_time: Timestamp;
  witness_budget: Int64;
  accounts_registered_this_interval: number;
  recently_missed_count: number;
  current_aslot: number;
  recent_slots_filled: string;
  participation: number;
  last_irreversible_block_num: number;
  vote_tally: Int64;
  total_vesting_fund_policy: Int64;
  total_vesting_shares_policy: Int64;
  total_vesting_fund: Int64;
  total_vesting_shares: Int64;
  total_reward_fund: Int64;
  total_reward_shares: Int64;
  total_reward_shares2: Int64;
  delegation_support: Int64;
  max_virtual_supply: Int64;
}

/** One operation in a transaction envelope. */
export interface OperationEnvelope {
  op: [operationId: number, data: Record<string, unknown>];
}

/** Transaction envelope as returned by `ops.transaction.toObject`. */
export interface TransactionObject {
  ref_block_num: number;
  ref_block_prefix: number;
  expiration: Timestamp;
  operations: OperationEnvelope[];
  extensions: unknown[];
}

/** Signed transaction envelope. */
export interface SignedTransactionObject extends TransactionObject {
  signatures: string[];
}

/** `more_data` bitfield: which `get_full_accounts` sections were truncated. */
export interface MoreData {
  balances: boolean;
  vesting_balances: boolean;
  limit_orders: boolean;
  call_orders: boolean;
  settle_orders: boolean;
  proposals: boolean;
  assets: boolean;
  withdraws_from: boolean;
  withdraws_to: boolean;
  htlcs_from: boolean;
  htlcs_to: boolean;
}

/** `get_full_accounts` entry (core `full_account`). */
export interface FullAccount {
  account: Account;
  statistics: ChainObject;
  registrar_name: string;
  referrer_name: string;
  lifetime_referrer_name: string;
  votes: ChainObject[];
  cashback_balance?: VestingBalance;
  balances: AccountBalance[];
  vesting_balances: VestingBalance[];
  limit_orders: LimitOrder[];
  call_orders: CallOrder[];
  settle_orders: SettleOrder[];
  proposals: Proposal[];
  assets: ObjectId[];
  withdraws_from: ChainObject[];
  withdraws_to: ChainObject[];
  htlcs_from: Htlc[];
  htlcs_to: Htlc[];
  more_data_available: MoreData;
}

/** `get_ticker` result (core `market_ticker`). */
export interface MarketTicker {
  time: Timestamp;
  base: string;
  quote: string;
  latest: string;
  lowest_ask: string;
  lowest_ask_base_size: string;
  lowest_ask_quote_size: string;
  highest_bid: string;
  highest_bid_base_size: string;
  highest_bid_quote_size: string;
  percent_change: string;
  base_volume: string;
  quote_volume: string;
  mto_id?: ObjectId;
}

/** One order-book row (core `order`). */
export interface OrderBookOrder {
  price: string;
  quote: string;
  base: string;
  id: ObjectId;
  owner_id: ObjectId;
  owner_name: string;
  expiration: Timestamp;
}

/** `get_order_book` result (core `order_book`). */
export interface OrderBook {
  base: string;
  quote: string;
  bids: OrderBookOrder[];
  asks: OrderBookOrder[];
}

/** One `get_market_history` bucket (market_history plugin `bucket_object`). */
export interface MarketHistoryBucket extends ChainObject {
  key: { base: ObjectId; quote: ObjectId; open: Timestamp; seconds?: number };
  high_base: Int64;
  high_quote: Int64;
  low_base: Int64;
  low_quote: Int64;
  open_base: Int64;
  open_quote: Int64;
  close_base: Int64;
  close_quote: Int64;
  base_volume: Int64;
  quote_volume: Int64;
}

/**
 * `liquidity_pool_ticker_object` (market_history plugin): rolling and
 * lifetime statistics attached to a liquidity pool.
 */
export interface LiquidityPoolStatistics extends ChainObject {
  _24h_deposit_count?: number;
  _24h_deposit_amount_a?: Int64;
  _24h_deposit_amount_b?: Int64;
  _24h_deposit_share_amount?: Int64;
  _24h_withdrawal_count?: number;
  _24h_withdrawal_amount_a?: Int64;
  _24h_withdrawal_amount_b?: Int64;
  _24h_withdrawal_share_amount?: Int64;
  _24h_withdrawal_fee_a?: Int64;
  _24h_withdrawal_fee_b?: Int64;
  _24h_exchange_a2b_count?: number;
  _24h_exchange_a2b_amount_a?: Int64;
  _24h_exchange_a2b_amount_b?: Int64;
  _24h_exchange_b2a_count?: number;
  _24h_exchange_b2a_amount_a?: Int64;
  _24h_exchange_b2a_amount_b?: Int64;
  _24h_exchange_fee_a?: Int64;
  _24h_exchange_fee_b?: Int64;
  _24h_balance_delta_a?: Int64;
  _24h_balance_delta_b?: Int64;
  total_deposit_count?: number;
  total_deposit_amount_a?: Int64;
  total_deposit_amount_b?: Int64;
  total_deposit_share_amount?: Int64;
  total_withdrawal_count?: number;
  total_withdrawal_amount_a?: Int64;
  total_withdrawal_amount_b?: Int64;
  total_withdrawal_share_amount?: Int64;
  total_withdrawal_fee_a?: Int64;
  total_withdrawal_fee_b?: Int64;
  total_exchange_a2b_count?: number;
  total_exchange_a2b_amount_a?: Int64;
  total_exchange_a2b_amount_b?: Int64;
  total_exchange_b2a_count?: number;
  total_exchange_b2a_amount_a?: Int64;
  total_exchange_b2a_amount_b?: Int64;
  total_exchange_fee_a?: Int64;
  total_exchange_fee_b?: Int64;
}

/** Asset row from the `allAssets` snapshot / asset dropdowns. */
export interface AssetSummary {
  id: ObjectId;
  symbol: string;
  precision: number;
  issuer?: ObjectId | undefined;
  bitasset_data_id?: ObjectId | undefined;
  max_supply?: Int64 | undefined;
  [key: string]: unknown;
}

/** Compact market-search entry: id, symbol, issuer label, precision. */
export interface MarketSearchAsset {
  id: ObjectId;
  s: string;
  u: string;
  p: number;
}

/**
 * Liquidity pool row covering both the `pools` and `allPools` snapshots
 * (their field names differ; see the AssetSummary-style optional fields).
 */
export interface PoolSummary {
  id: ObjectId;
  asset_a_id?: ObjectId | undefined;
  asset_a_symbol?: string | undefined;
  asset_b_id?: ObjectId | undefined;
  asset_b_symbol?: string | undefined;
  share_asset_id?: ObjectId | undefined;
  share_asset_symbol?: string | undefined;
  asset_a?: ObjectId | undefined;
  asset_b?: ObjectId | undefined;
  share_asset?: ObjectId | undefined;
  balance_a?: Int64 | undefined;
  balance_b?: Int64 | undefined;
  taker_fee_percent?: number | undefined;
  withdrawal_fee_percent?: number | undefined;
  statistics?: LiquidityPoolStatistics | undefined;
  [key: string]: unknown;
}

/** A `current_fees.parameters` entry as passed around the UI. */
export interface FeeScheduleEntry {
  id: number | string;
  data?: Record<string, number> | null | undefined;
  [key: string]: unknown;
}
