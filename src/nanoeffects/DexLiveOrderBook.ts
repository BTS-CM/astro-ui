import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import {
  subscribeSharedTopic,
  shouldSkipBackgroundWork,
} from "@/lib/liveShare";
import type { AssetAmount, LimitOrder } from "@/types/chain";
import type {
  ChainApi,
  ChainConfigMap,
  OrderBook,
  OrderBookRow,
  Ticker,
} from "./src/common";

/** One row of the account's trade-history slice (core's `market_trade`). */
export interface MarketHistoryEntry {
  date: string;
  price: string;
  amount: string;
  value: string;
  type: string;
}

/** One `get_account_history_operations` row for a fill operation. */
interface AccountHistoryOperation {
  op: [number, { pays: AssetAmount; receives: AssetAmount }];
  [key: string]: unknown;
}

/** Limit-order subset emitted to the UI. */
export type LimitOrderSummary = Pick<
  LimitOrder,
  "id" | "expiration" | "for_sale" | "sell_price"
>;

/** `[accountId, { limit_orders }]` tuple from `get_full_accounts`. */
type FullAccountTuple = [string, { limit_orders?: LimitOrder[] }];

/**
 * Live order book subscriptions - NEW file for DEX pilot.
 * Does NOT edit existing MarketOrderBook.ts / MarketTradeHistory.ts fetchers.
 *
 * Mirrors bitshares-ui MarketsActions.subscribeMarket batching:
 *  - subscribe_to_market callback batches via 500ms timeout
 *  - on flush, re-fetches order book + ticker + trade history + balances + user limit orders
 *  - keeps single retained Apis connection (no close() while subscribed)
 *
 * History-disabled nodes: `get_trade_history` and `get_account_history_operations`
 * require the history plugin on the node. Some nodes reject these calls whilst
 * permitting all other database API calls. We therefore attempt them per-call,
 * catch rejections/empties independently, and set `historyAvailable: false`
 * so the UI can fall back to its existing polling path without killing the
 * subscription.
 */

const SUB_BATCH_TIME = 500; // ms, matches bitshares-ui subBatchTime

export interface LiveMarketData {
  bids: OrderBookRow[];
  asks: OrderBookRow[];
  balances: AssetAmount[];
  marketHistory: MarketHistoryEntry[];
  accountLimitOrders: LimitOrderSummary[];
  usrTrades: AccountHistoryOperation[];
  ticker: Partial<Ticker>;
  historyAvailable: boolean;
}

// @lat: [[data-layer#Live subscriptions]]
/**
 * Fetch non-orderbook slices of market data. Each call is independent so a
 * history-disabled node only loses trade history, not the whole payload.
 */
async function fetchMarketSlices(
  api: ChainApi,
  baseId: string,
  quoteId: string,
  accountId: string | null
): Promise<{
  balances: AssetAmount[];
  marketHistory: MarketHistoryEntry[];
  accountLimitOrders: LimitOrderSummary[];
  usrTrades: AccountHistoryOperation[];
  ticker: Partial<Ticker>;
  historyAvailable: boolean;
}> {
  const now = new Date().toISOString().slice(0, 19);
  const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 19);

  const safe = async <T>(fn: () => Promise<T>, fallback: T): Promise<{ ok: boolean; value: T }> => {
    try {
      const value = await fn();
      return { ok: true, value };
    } catch (e) {
      console.log("DexLiveOrderBook slice error", e);
      return { ok: false, value: fallback };
    }
  };

  const tickerRes = await safe(
    () => api.db_api().exec<Ticker>("get_ticker", [baseId, quoteId]),
    null
  );

  let balances: AssetAmount[] = [];
  if (accountId) {
    const res = await safe(
      () => api.db_api().exec<AssetAmount[]>("get_account_balances", [accountId, [baseId, quoteId]]),
      []
    );
    balances = Array.isArray(res.value) ? res.value : [];
  }

  // history-plugin dependent calls - may fail on restricted nodes
  const tradeHistoryRes = await safe(
    () => api.db_api().exec<MarketHistoryEntry[]>("get_trade_history", [baseId, quoteId, now, oneMonthAgo, 50]),
    []
  );
  const usrTradesRes: { ok: boolean; value: AccountHistoryOperation[] } =
    accountId && tradeHistoryRes.ok
      ? await safe(() =>
          api.history_api().exec<AccountHistoryOperation[]>("get_account_history_operations", [
            accountId,
            4,
            "1.11.0",
            "1.11.0",
            50,
          ])
        , [])
      : { ok: false, value: [] };

  const fullAccountRes: { ok: boolean; value: FullAccountTuple[] } =
    accountId && tradeHistoryRes.ok
      ? await safe(() => api.db_api().exec<FullAccountTuple[]>("get_full_accounts", [[accountId], false]), [])
      : { ok: false, value: [] };

  const historyAvailable = tradeHistoryRes.ok && usrTradesRes.ok;

  let marketHistory: MarketHistoryEntry[] = [];
  if (tradeHistoryRes.ok && Array.isArray(tradeHistoryRes.value)) {
    marketHistory = tradeHistoryRes.value.map((x) => ({
      date: x.date,
      price: x.price,
      amount: x.amount,
      value: x.value,
      type: x.type,
    }));
  }

  let usrTrades: AccountHistoryOperation[] = [];
  if (usrTradesRes.ok && Array.isArray(usrTradesRes.value)) {
    usrTrades = usrTradesRes.value.filter((x) => {
      if (!x?.op?.[1]) return false;
      const payAsset = x.op[1].pays.asset_id;
      const receiveAsset = x.op[1].receives.asset_id;
      return (
        [payAsset, receiveAsset].includes(baseId) &&
        [payAsset, receiveAsset].includes(quoteId)
      );
    });
  }

  let accountLimitOrders: LimitOrderSummary[] = [];
  if (
    fullAccountRes.ok &&
    Array.isArray(fullAccountRes.value) &&
    fullAccountRes.value.length &&
    fullAccountRes.value[0]![1]?.limit_orders
  ) {
    accountLimitOrders = fullAccountRes.value[0]![1].limit_orders!
      .filter((x) => {
        return (
          [baseId, quoteId].includes(x.sell_price.base.asset_id) &&
          [baseId, quoteId].includes(x.sell_price.quote.asset_id)
        );
      })
      .map((x) => ({
        id: x.id,
        expiration: x.expiration,
        for_sale: x.for_sale,
        sell_price: x.sell_price,
      }));
  }

  return {
    balances,
    marketHistory,
    accountLimitOrders,
    usrTrades,
    ticker: tickerRes.value ?? {},
    historyAvailable,
  };
}

// @lat: [[data-layer#Live subscriptions]]
/**
 * Subscribe to market order book live updates.
 * Uses `subscribe_to_market` (ChainWebSocket.ts:169) which registers callback in subs map.
 * Batches rapid notices at 500ms (bitshares-ui parity) then refetches order book +
 * ticker + trade history + balances + user limit orders (each slice independent).
 *
 * @param onUpdate receives full LiveMarketData including historyAvailable flag
 * @returns unsubscribe function
 */
export async function subscribeMarketOrderBook(
  chain: string,
  baseId: string,
  quoteId: string,
  onUpdate: (data: LiveMarketData) => void,
  onError: (e: unknown) => void,
  limit: number = 50,
  specificNode?: string | null,
  accountId?: string | null
): Promise<() => Promise<void>> {
  const nodeKey = specificNode ?? (chains as ChainConfigMap)[chain]?.nodeList?.[0]?.url ?? "";
  // One underlying WS/poll per market+account: concurrent mounts (e.g.
  // Market + chart + footer widgets) previously opened N connections and
  // N 3.5s testnet polls for identical params.
  const key = `orderbook|${chain}|${baseId}|${quoteId}|${limit}|${nodeKey}|${accountId ?? ""}`;
  const release = subscribeSharedTopic<LiveMarketData>(
    key,
    (emit, fail) =>
      subscribeMarketOrderBookDirect(
        chain,
        baseId,
        quoteId,
        emit,
        fail,
        limit,
        specificNode,
        accountId
      ),
    onUpdate,
    onError
  );
  return async () => {
    await release();
  };
}

// @lat: [[data-layer#Live subscriptions]]
async function subscribeMarketOrderBookDirect(
  chain: string,
  baseId: string,
  quoteId: string,
  onUpdate: (data: LiveMarketData) => void,
  onError: (e: unknown) => void,
  limit: number = 50,
  specificNode?: string | null,
  accountId?: string | null
): Promise<() => Promise<void>> {
  // Testnet: never use subscribe_to_market (ChainStore-adjacent). Use
  // REFERENCE_CODE nanoeffects polling (createMarketOrderStore pattern).
  const isTestnet = (chains as ChainConfigMap)[chain]?.testnet;
  if (isTestnet) {
    let unsubscribedPoll = false;
    let pollId: ReturnType<typeof setInterval> | null = null;

    const pollOnce = async () => {
      if (unsubscribedPoll) return;
      if (shouldSkipBackgroundWork()) return;
      const nodePoll = specificNode ? specificNode : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;
      let pollApi: ChainApi | null = null;
      try {
        pollApi = await Apis.instance(nodePoll, true, 4000, { enableDatabase: true, enableHistory: true }, () => {});
        const book = await pollApi.db_api().exec<OrderBook>("get_order_book", [baseId, quoteId, limit]);
        if (!book || unsubscribedPoll) return;
        const slices = await fetchMarketSlices(pollApi, baseId, quoteId, accountId ?? null);
        if (!unsubscribedPoll) {
          onUpdate({ bids: book.bids ?? [], asks: book.asks ?? [], ...slices });
        }
      } catch (e) {
        console.log("DexLiveOrderBook testnet poll error", e);
      } finally {
        if (pollApi) { try { pollApi.close(); } catch {} }
      }
    };

    await pollOnce();
    pollId = setInterval(pollOnce, 3500);

    return async () => {
      unsubscribedPoll = true;
      if (pollId) clearInterval(pollId);
    };
  }

  const node = specificNode ? specificNode : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;
  const api = await Apis.instance(
    node,
    true,
    4000,
    { enableDatabase: true, enableHistory: true },
    (error: Error) => console.log({ error })
  );
  // retain already bumped by instance(); keep it for subscription lifetime
  // Do NOT call close() here.

  let pending = false;
  let batchTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribed = false;
  let flushing = false;

  const doFlush = async () => {
    pending = false;
    batchTimer = null;
    try {
      const book = await api.db_api().exec<OrderBook>("get_order_book", [baseId, quoteId, limit]);
      if (!book || unsubscribed) return;
      const slices = await fetchMarketSlices(api, baseId, quoteId, accountId ?? null);
      if (!unsubscribed) {
        onUpdate({
          bids: book.bids ?? [],
          asks: book.asks ?? [],
          ...slices,
        });
      }
    } catch (e) {
      console.log("DexLiveOrderBook flush error", e);
      onError(e);
    }
  };

  const flush = async () => {
    if (unsubscribed || flushing) {
      pending = false;
      batchTimer = null;
      return;
    }
    flushing = true;
    await doFlush();
    // If a notice arrived during the flush, run another pass
    if (pending && !unsubscribed) {
      flushing = true;
      await doFlush();
    }
    flushing = false;
  };

  const marketCallback = (_subResult: unknown) => {
    // bitshares-ui checks marketId !== currentMarket to ignore stale; we only have one market per subscription
    if (unsubscribed) return;
    if (batchTimer) return; // already scheduled, will include this notice in batch
    pending = true;
    batchTimer = setTimeout(flush, SUB_BATCH_TIME);
  };

  // initial fetch first, then subscribe
  try {
    const initialBook = await api.db_api().exec<OrderBook>("get_order_book", [baseId, quoteId, limit]);
    if (initialBook && !unsubscribed) {
      try {
        const slices = await fetchMarketSlices(api, baseId, quoteId, accountId ?? null);
        onUpdate({
          bids: initialBook.bids ?? [],
          asks: initialBook.asks ?? [],
          ...slices,
        });
      } catch (e) {
        console.log("DexLiveOrderBook initial slices error", e);
        onUpdate({ bids: initialBook.bids ?? [], asks: initialBook.asks ?? [], balances: [], marketHistory: [], accountLimitOrders: [], usrTrades: [], ticker: {}, historyAvailable: false });
      }
    }
  } catch (e) {
    console.log("DexLiveOrderBook initial fetch error", e);
    onError(e);
    // still try to subscribe
  }

  try {
    await api.db_api().exec<unknown>("subscribe_to_market", [marketCallback, baseId, quoteId]);
  } catch (e) {
    console.log("subscribe_to_market failed", e);
    onError(e);
    // release the retain since subscription failed
    try { await api.close(); } catch {}
    throw e;
  }

  const unsubscribe = async () => {
    unsubscribed = true;
    if (batchTimer) {
      clearTimeout(batchTimer);
      batchTimer = null;
    }
    try {
      await api.db_api().exec<unknown>("unsubscribe_from_market", [marketCallback, baseId, quoteId]);
    } catch (e) {
      // Expected during page teardown / sibling reconnect: the shared socket
      // was already idle-closed, destroyed, or mid-close (readyState 2), so
      // _db is gone or calls are rejected. Same db API succeeds elsewhere
      // while connected — downgrade teardown signatures to debug so console
      // noise doesn't mask real subscription failures.
      const msg = (e as { message?: string })?.message ?? String(e);
      if (
        msg.includes("_db API not available") ||
        msg.includes("connection closed") ||
        msg.includes("websocket state error") ||
        msg.includes("websocket is not connected")
      ) {
        console.debug("unsubscribe_from_market skipped (socket already torn down)", msg);
      } else {
        console.log("unsubscribe_from_market error", e);
      }
    } finally {
      try { await api.close(); } catch {}
    }
  };

  return unsubscribe;
}
