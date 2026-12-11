import { useEffect, useState, useRef } from "react";
import { subscribeMarketOrderBook } from "@/nanoeffects/DexLiveOrderBook";
import { subscribeAccountLimitOrders } from "@/nanoeffects/DexAccountOrdersLive";
import {
  acquireChainStore,
  nodeUrlFor,
} from "@/bts/chain/chainStoreReady";
import { useSubscriptionGuard } from "@/hooks/useSubscriptionGuard";
import chain_store from "@/bts/chain/ChainStore";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainObject } from "@/bts/chain/ChainStore";
import type { ChainConfigMap } from "@/nanoeffects/src/common";
import type { LiveMarketData } from "@/nanoeffects/DexLiveOrderBook";

export interface UseDexLiveOptions {
  chain: string;
  baseId: string | null;
  quoteId: string | null;
  accountId?: string | null;
  specificNode?: string | null;
  limit?: number;
  enabled?: boolean;
}

// @lat: [[data-layer#React hooks]]
/** Shared Apis+ChainStore hard reset used by all DEX hooks on reconnect. */
function resetConnections() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    Apis.destroy().catch(() => {});
    try {
      chain_store.clearCache();
      chain_store.subscribed = false;
    } catch {}
  } catch {}
}

// @lat: [[data-layer#React hooks]]
function useDexReconnect() {
  const [reconnectNonce, setReconnectNonce] = useState(0);
  const attemptReconnect = () => {
    resetConnections();
    setReconnectNonce((n) => n + 1);
  };
  return { reconnectNonce, attemptReconnect };
}

const DISCONNECT_STALE_MS = 10000; // 10s without any block/orderbook update => Disconnected (matches footer ⚠️)

/** 2.1.0 dynamic global properties as read from the cache (head fields). */
interface CachedHeadObject extends ChainObject {
  head_block_number?: number;
  block_number?: number;
  head_block_num?: number;
  blockNumber?: number;
}

// @lat: [[data-layer#React hooks]]
export function useDexOrderBookLive(options: UseDexLiveOptions) {
  const {
    chain,
    baseId,
    quoteId,
    accountId = null,
    specificNode,
    limit = 50,
    enabled = true,
  } = options;
  const [bids, setBids] = useState<LiveMarketData["bids"] | null>(null);
  const [asks, setAsks] = useState<LiveMarketData["asks"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [lastFetchAt, setLastFetchAt] = useState<number | null>(null);
  const [blockNumber, setBlockNumber] = useState<number | null>(null);
  // market slice setters - declared before effects so onUpdate can reference them
  const [balances, setBalancesSafe] = useState<
    LiveMarketData["balances"] | null
  >(null);
  const [marketHistory, setMarketHistorySafe] = useState<
    LiveMarketData["marketHistory"] | null
  >(null);
  const [usrLimitOrders, setUsrLimitOrdersSafe] = useState<
    LiveMarketData["accountLimitOrders"] | null
  >(null);
  const [usrTrades, setUsrTradesSafe] = useState<
    LiveMarketData["usrTrades"] | null
  >(null);
  const [ticker, setTickerSafe] = useState<LiveMarketData["ticker"] | null>(
    null
  );
  const [historyAvailable, setHistoryAvailableSafe] = useState(true);
  const { reconnectNonce, attemptReconnect } = useDexReconnect();
  const unsubRef = useRef<(() => Promise<void>) | null>(null);
  const blockUnsubRef = useRef<(() => void) | null>(null);
  const failureCountRef = useRef(0);
  const blockNumberRef = useRef<number | null>(null);
  const lastFetchAtRef = useRef<number | null>(null);
  const isSubscribedRef = useRef(false);

  // keep refs in sync for stale checks
  useEffect(() => {
    lastFetchAtRef.current = lastFetchAt;
  }, [lastFetchAt]);
  useEffect(() => {
    isSubscribedRef.current = isSubscribed;
  }, [isSubscribed]);

  const handleFailure = (e: unknown) => {
    failureCountRef.current += 1;
    console.log(`useDexOrderBookLive error attempt ${failureCountRef.current}`, e);
    if (failureCountRef.current >= 3) {
      setError(e ?? new Error("connection error"));
      setIsSubscribed(false);
    }
    setLoading(false);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setIsSubscribed(false);
    }
  };

  useSubscriptionGuard({
    lastFetchAtRef,
    isSubscribedRef,
    staleMs: DISCONNECT_STALE_MS,
    onStale: () => {
      setIsSubscribed(false);
      handleFailure(new Error("stale: no block/orderbook for 10s"));
    },
    onOnline: () => {
      attemptReconnect();
    },
    onOffline: () => {
      handleFailure(new Error("offline: wifi/network lost"));
    },
    onConnectionError: (status) => {
      handleFailure(new Error(`connection ${status}`));
    },
    onReconnectNeeded: () => {
      attemptReconnect();
      failureCountRef.current = 0;
    },
  });

  useEffect(() => {
    if (!enabled || !chain || !baseId || !quoteId) {
      setBids(null);
      setAsks(null);
      setLoading(false);
      setError(null);
      setIsSubscribed(false);
      setLastFetchAt(null);
      setBlockNumber(null);
      blockNumberRef.current = null;
      lastFetchAtRef.current = null;
      failureCountRef.current = 0;
      // cleanup block sub if existed
      if (blockUnsubRef.current) {
        try { blockUnsubRef.current(); } catch {}
        blockUnsubRef.current = null;
      }
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    failureCountRef.current = 0;
    blockNumberRef.current = null;

    const onUpdate = (data: LiveMarketData) => {
      if (cancelled) return;
      const now = Date.now();
      setBids(data.bids ?? []);
      setAsks(data.asks ?? []);
      // live market slices - each independent; history slices empty when node lacks plugin
      setBalancesSafe(data.balances ?? null);
      setMarketHistorySafe(data.marketHistory ?? null);
      setUsrLimitOrdersSafe(data.accountLimitOrders ?? null);
      setUsrTradesSafe(data.usrTrades ?? null);
      setTickerSafe(data.ticker ?? null);
      if (typeof data.historyAvailable === "boolean") {
        setHistoryAvailableSafe(data.historyAvailable);
      }
      setLastFetchAt(now);
      setLoading(false);
      setIsSubscribed(true);
      setError(null);
      failureCountRef.current = 0;
    };

    const onError = (e: unknown) => {
      if (cancelled) return;
      handleFailure(e);
    };

    subscribeMarketOrderBook(
      chain,
      baseId,
      quoteId,
      onUpdate,
      onError,
      limit,
      specificNode,
      accountId
    )
      .then((unsub) => {
        if (cancelled) {
          unsub();
          return;
        }
        unsubRef.current = unsub;
      })
      .catch((e) => {
        onError(e);
      });

    const isTestnet = (chains as ChainConfigMap)[chain]?.testnet;

    // Block heartbeat is ChainStore mainnet-only (footer). On testnet we
    // don't render the footer and must not touch ChainStore (REFERENCE_CODE
    // nanoeffects polling is used instead).
    let releaseToken: (() => void) | null = null;
    let blockCallback: (() => void) | null = null;
    if (!isTestnet) {
      blockCallback = () => {
        if (cancelled) return;
        try {
          const obj = chain_store.getObject("2.1.0") as
            | CachedHeadObject
            | true
            | null
            | undefined;
          if (obj && obj !== true) {
            const num = obj.head_block_number ?? obj.block_number ?? obj.head_block_num ?? obj.blockNumber;
            if (num && num !== blockNumberRef.current) {
              blockNumberRef.current = num;
              setBlockNumber(num);
              const now = Date.now();
              setLastFetchAt(now);
            }
          }
        } catch {}
      };

      acquireChainStore(chain, specificNode)
        .then((release) => {
          if (cancelled) {
            release();
            return;
          }
          releaseToken = release;
          // Subscribe only once the shared ChainStore connection is held, so
          // callbacks never fire against a torn-down socket and cleanup
          // always has a matching unsubscribe + release pair.
          try {
            chain_store.subscribe(blockCallback!);
            blockUnsubRef.current = () => {
              try { if (blockCallback) chain_store.unsubscribe(blockCallback); } catch {}
            };
          } catch (e) {
            console.log("block subscription error", e);
          }
          if (blockCallback) blockCallback();
        })
        .catch((e) => {
          console.log("block subscription error", e);
          handleFailure(e);
        });
    }

    return () => {
      cancelled = true;
      if (blockUnsubRef.current) {
        try { blockUnsubRef.current(); } catch {}
        blockUnsubRef.current = null;
      }
      if (releaseToken) {
        try { releaseToken(); } catch {}
        releaseToken = null;
      }
      if (unsubRef.current) {
        const fn = unsubRef.current;
        unsubRef.current = null;
        fn().catch((e) => console.log("unsubscribe error", e));
      }
    };
  }, [chain, baseId, quoteId, specificNode, limit, enabled, reconnectNonce]);

  useEffect(() => {
    if (!enabled || !chain || !baseId || !quoteId) {
      setBalancesSafe(null);
      setMarketHistorySafe(null);
      setUsrLimitOrdersSafe(null);
      setUsrTradesSafe(null);
      setTickerSafe(null);
      setHistoryAvailableSafe(true);
    }
  }, [enabled, chain, baseId, quoteId]);

  return {
    bids,
    asks,
    loading,
    error,
    isSubscribed,
    lastFetchAt,
    blockNumber,
    balances,
    marketHistory,
    usrLimitOrders,
    usrTrades,
    ticker,
    historyAvailable,
  };
}

// @lat: [[data-layer#React hooks]]
export function useDexAccountOrdersLive(options: UseDexLiveOptions) {
  const { chain, accountId, specificNode, enabled = true } = options;
  const [orders, setOrders] = useState<ChainObject[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [lastFetchAt, setLastFetchAt] = useState<number | null>(null);
  const [blockNumber, setBlockNumber] = useState<number | null>(null);
  const { reconnectNonce, attemptReconnect } = useDexReconnect();
  const unsubRef = useRef<(() => void) | null>(null);
  const blockNumberRef = useRef<number | null>(null);
  const lastFetchAtRef = useRef<number | null>(null);
  const isSubscribedRef = useRef(false);

  useEffect(() => {
    lastFetchAtRef.current = lastFetchAt;
  }, [lastFetchAt]);
  useEffect(() => {
    isSubscribedRef.current = isSubscribed;
  }, [isSubscribed]);

  useSubscriptionGuard({
    lastFetchAtRef,
    isSubscribedRef,
    staleMs: DISCONNECT_STALE_MS,
    onStale: () => setIsSubscribed(false),
    onOffline: () => setIsSubscribed(false),
    onReconnectNeeded: attemptReconnect,
  });

  useEffect(() => {
    if (!enabled || !chain || !accountId) {
      setOrders(null);
      setLoading(false);
      setError(null);
      setIsSubscribed(false);
      setLastFetchAt(null);
      setBlockNumber(null);
      blockNumberRef.current = null;
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    const onUpdate = (liveOrders: ChainObject[]) => {
      if (cancelled) return;
      setOrders(liveOrders);
      setLastFetchAt(Date.now());
      setIsSubscribed(true);
      setLoading(false);
    };
    const onError = (e: unknown) => {
      if (cancelled) return;
      setError(e);
      setLoading(false);
    };

    const isTestnetOrders = (chains as ChainConfigMap)[chain]?.testnet;

    // Block heartbeat is mainnet-only (footer hidden on testnet). Do not
    // touch ChainStore on testnet — subscribeAccountLimitOrders already
    // falls back to nanoeffects polling (REFERENCE_CODE) there.
    let blockCallback: (() => void) | null = null;
    if (!isTestnetOrders) {
      blockCallback = () => {
        if (cancelled) return;
        try {
          const obj = chain_store.getObject("2.1.0") as
            | CachedHeadObject
            | true
            | null
            | undefined;
          if (obj && obj !== true) {
            const num =
              obj.head_block_number ??
              obj.block_number ??
              obj.head_block_num ??
              obj.blockNumber;
            if (num && num !== blockNumberRef.current) {
              blockNumberRef.current = num;
              setBlockNumber(num);
              setLastFetchAt(Date.now());
              if (!isSubscribed) setIsSubscribed(true);
            }
          }
        } catch {}
      };
    }

    subscribeAccountLimitOrders(chain, accountId, onUpdate, onError, specificNode)
      .then((unsub) => {
        if (cancelled) {
          unsub();
          return;
        }
        unsubRef.current = () => {
          unsub();
          if (blockCallback) {
            try {
              chain_store.unsubscribe(blockCallback);
            } catch {}
          }
        };
      })
      .catch((e) => onError(e));

    if (blockCallback) {
      try {
        chain_store.subscribe(blockCallback);
      } catch {}
    }

    return () => {
      cancelled = true;
      if (unsubRef.current) {
        const fn = unsubRef.current;
        unsubRef.current = null;
        try { fn(); } catch (e) { console.log(e); }
      }
    };
  }, [chain, accountId, specificNode, enabled, reconnectNonce]);

  return { orders, loading, error, isSubscribed, lastFetchAt, blockNumber };
}
