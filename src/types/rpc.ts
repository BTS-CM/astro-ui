/**
 * Typed JSON-RPC handles for the BitShares node APIs.
 *
 * Each interface declares the subset of methods the app calls as explicit
 * `exec` overloads (canonical signatures live in
 * `bitshares-core-develop/libraries/app/include/graphene/app/database_api.hpp`
 * and `api.hpp`), followed by a generic fallback for dynamic method names.
 * Overloads are resolved in declaration order, so literal method names get a
 * real result type while dynamic ones stay at the untyped RPC boundary.
 *
 * The last overload in every interface is the boundary: the JSON-RPC payload
 * is dynamic, so it defaults to `any` and callers that know the shape pass a
 * type argument (`exec<ChainObject[]>(...)`).
 */
import type {
  Account,
  Asset,
  BalanceObject,
  CallOrder,
  ChainObject,
  CommitteeMember,
  FeeScheduleEntry,
  FullAccount,
  GlobalProperties,
  LimitOrder,
  LiquidityPool,
  MarketHistoryBucket,
  MarketTicker,
  ObjectId,
  OrderBook,
  SettleOrder,
  VestingBalance,
  Witness,
  Worker,
} from "./chain.ts";

export type { FeeScheduleEntry };

/** A fee as returned by `get_required_fees`: a fee, or a fee plus proposal fees. */
export type RequiredFeeResult =
  | { amount: number | string; asset_id: ObjectId }
  | [
      { amount: number | string; asset_id: ObjectId },
      { amount: number | string; asset_id: ObjectId }[],
    ];

/** Untyped handle for an API without a method table. */
export interface LazyApi {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  exec<T = any>(method: string, params: unknown[]): Promise<T>;
}

/** BitShares `database_api` methods used by the app. */
export interface DatabaseApi {
  exec(
    method: "get_objects",
    params: [object_ids: ObjectId[], subscribe?: boolean]
  ): Promise<(ChainObject | null)[]>;
  exec(
    method: "get_accounts",
    params: [account_names_or_ids: string[], subscribe?: boolean]
  ): Promise<(Account | null)[]>;
  exec(
    method: "lookup_account_names",
    params: [account_names: string[]]
  ): Promise<(Account | null)[]>;
  exec(
    method: "get_full_accounts",
    params: [names_or_ids: string[], subscribe: boolean]
  ): Promise<[string, FullAccount][]>;
  exec(method: "get_global_properties", params: []): Promise<GlobalProperties>;
  exec(method: "get_chain_id", params: []): Promise<string>;
  exec(
    method: "get_assets",
    params: [asset_symbols_or_ids: string[], subscribe?: boolean]
  ): Promise<(Asset | null)[]>;
  exec(
    method: "lookup_asset_symbols",
    params: [symbols_or_ids: string[]]
  ): Promise<(Asset | null)[]>;
  exec(
    method: "get_limit_orders",
    params: [a: string, b: string, limit: number]
  ): Promise<LimitOrder[]>;
  exec(
    method: "get_limit_orders_by_account",
    params: [account: string, limit?: number]
  ): Promise<LimitOrder[]>;
  exec(
    method: "get_call_orders",
    params: [a: string, limit: number]
  ): Promise<CallOrder[]>;
  exec(
    method: "get_settle_orders",
    params: [a: string, limit: number]
  ): Promise<SettleOrder[]>;
  exec(
    method: "get_balance_objects",
    params: [addrs: string[]]
  ): Promise<BalanceObject[]>;
  exec(
    method: "get_vesting_balances",
    params: [account_name_or_id: string]
  ): Promise<VestingBalance[]>;
  exec(
    method: "get_liquidity_pools_by_asset_a",
    params: [asset: string, limit: number, start_id?: string]
  ): Promise<LiquidityPool[]>;
  exec(
    method: "get_liquidity_pools_by_asset_b",
    params: [asset: string, limit: number, start_id?: string]
  ): Promise<LiquidityPool[]>;
  exec(
    method: "get_liquidity_pools_by_both_assets",
    params: [asset_a: string, asset_b: string, limit: number, start_id?: string]
  ): Promise<LiquidityPool[]>;
  exec(
    method: "get_liquidity_pools_by_share_asset",
    params: [assets: ObjectId[], subscribe: boolean]
  ): Promise<(LiquidityPool | null)[]>;
  exec(
    method: "get_ticker",
    params: [base: string, quote: string]
  ): Promise<MarketTicker>;
  exec(
    method: "get_order_book",
    params: [base: string, quote: string, limit?: number]
  ): Promise<OrderBook>;
  exec(
    method: "get_market_history",
    params: [
      asset_a: ObjectId,
      asset_b: ObjectId,
      bucket_seconds: number,
      start: string,
      end: string,
    ]
  ): Promise<MarketHistoryBucket[]>;
  exec(
    method: "get_key_references",
    params: [keys: string[]]
  ): Promise<ObjectId[][]>;
  exec(
    method: "get_account_references",
    params: [account_name_or_id: string]
  ): Promise<ObjectId[]>;
  exec(method: "lookup_vote_ids", params: [votes: string[]]): Promise<unknown[]>;
  exec(
    method: "get_witnesses",
    params: [witness_ids: ObjectId[]]
  ): Promise<(Witness | null)[]>;
  exec(
    method: "get_witness_by_account",
    params: [account_name_or_id: string]
  ): Promise<Witness | null>;
  exec(
    method: "get_committee_members",
    params: [committee_member_ids: ObjectId[]]
  ): Promise<(CommitteeMember | null)[]>;
  exec(
    method: "get_committee_member_by_account",
    params: [account_name_or_id: string]
  ): Promise<CommitteeMember | null>;
  exec(
    method: "get_workers_by_account",
    params: [account_name_or_id: string]
  ): Promise<Worker[]>;
  exec(
    method: "get_required_signatures",
    params: [trx: unknown, available_keys: string[]]
  ): Promise<string[]>;
  exec(
    method: "get_potential_signatures",
    params: [trx: unknown]
  ): Promise<string[]>;
  exec(
    method: "get_potential_address_signatures",
    params: [trx: unknown]
  ): Promise<string[]>;
  exec(
    method: "get_required_fees",
    params: [ops: unknown[], asset_id: string]
  ): Promise<RequiredFeeResult[]>;
  exec(
    method: "set_subscribe_callback",
    params: [cb: (variant: unknown) => void, notify_remove_create: boolean]
  ): Promise<void>;
  exec(
    method: "set_block_applied_callback",
    params: [cb: (block_id: unknown) => void]
  ): Promise<void>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  exec<T = any>(method: string, params: unknown[]): Promise<T>;
}

/** BitShares `network_broadcast_api` methods used by the app. */
export interface NetworkApi {
  exec(method: "broadcast_transaction", params: [trx: unknown]): Promise<void>;
  exec(
    method: "broadcast_transaction_with_callback",
    params: [cb: (result: unknown) => void, trx: unknown]
  ): Promise<void>;
  exec(method: "verify_authority", params: [trx: unknown]): Promise<boolean>;
  exec(
    method: "verify_account_authority",
    params: [account: string, keys: string[]]
  ): Promise<boolean>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  exec<T = any>(method: string, params: unknown[]): Promise<T>;
}

/** BitShares `history_api` methods used by the app. */
export interface HistoryApi {
  exec(
    method: "get_account_history",
    params: [
      account_name_or_id: string,
      stop?: ObjectId,
      limit?: number,
      start?: ObjectId,
    ]
  ): Promise<ChainObject[]>;
  exec(
    method: "get_account_history_by_time",
    params: [account_name_or_id: string, limit?: number, start?: string]
  ): Promise<ChainObject[]>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  exec<T = any>(method: string, params: unknown[]): Promise<T>;
}

/** BitShares `crypto_api` methods used by the app. */
export interface CryptoApi {
  exec(method: "blind", params: unknown[]): Promise<unknown>;
  exec(method: "unblind", params: unknown[]): Promise<unknown>;
  exec(method: "blind_sum", params: unknown[]): Promise<unknown>;
  exec(method: "range_proof_info", params: unknown[]): Promise<unknown>;
  exec(method: "range_get_info", params: unknown[]): Promise<unknown>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  exec<T = any>(method: string, params: unknown[]): Promise<T>;
}

/** BitShares `orders_api` methods used by the app. */
export interface OrdersApi {
  exec(
    method: "get_grouped_limit_orders",
    params: [base_asset: string, quote_asset: string, limit: number, start?: string]
  ): Promise<unknown[]>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  exec<T = any>(method: string, params: unknown[]): Promise<T>;
}
