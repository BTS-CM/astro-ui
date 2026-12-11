import React, {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  memo,
} from "react";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import {
  Card,
  CardContent,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  ArrowLeftRight,
  ArrowUp,
  ArrowDown,
  ChevronRight,
  Coins,
  ListOrdered,
  Loader2Icon,
  RefreshCw,
  Zap,
  AlertTriangle,
  ShieldAlert,
} from "lucide-react";

import { List } from "react-window";

import {
  createUserCallOrdersStore,
  type UserCallOrder,
} from "@/nanoeffects/UserCallOrders.ts";
import { createObjectStore } from "@/nanoeffects/Objects.ts";
import { useInitCache } from "@/nanoeffects/Init.ts";
import { $currentUser } from "@/stores/users.ts";
import { $blockList } from "@/stores/blocklist.ts";
import { humanReadableFloat } from "@/lib/common";
import { cn } from "@/lib/utils";
import type { AssetAmount, Int64, Price } from "@/types/chain";

type Translator = ReturnType<typeof useTranslation>["t"];
type User = ReturnType<typeof $currentUser.get>;
type Blocklist = ReturnType<typeof $blockList.get>;

interface LegacyListProps<RowProps extends object> {
  height?: number | string;
  width?: number | string;
  rowComponent: React.ComponentType<
    RowProps & { index: number; style: React.CSSProperties }
  >;
  rowCount: number;
  rowHeight: number | string | ((index: number, props: RowProps) => number);
  rowProps: RowProps;
}

// react-window v2 types are stricter than the v1-style usage here
type LegacyListComponent = <RowProps extends object>(
  props: LegacyListProps<RowProps>
) => React.ReactElement | null;

const ListAny: LegacyListComponent = List as unknown as LegacyListComponent;

/** `1.3.x` asset as cached in the collections or fetched over RPC. */
interface CallAsset {
  id?: string;
  symbol?: string;
  precision?: number;
  bitasset_data_id?: string;
}

/** `2.4.x` bitasset data needed for the ratio computation. */
interface FetchedBitasset {
  asset_id: string;
  current_feed?: {
    settlement_price?: Price;
    maintenance_collateral_ratio?: number;
  };
}

interface EnrichedCallOrder {
  symbol: string;
  debtAssetId: string;
  collateralSymbol: string;
  collateralAmount: number;
  debtAmount: number;
  ratio: number;
  mcr: number;
  health: "ok" | "warn" | "danger";
}

interface CallSort {
  key: string;
  dir: "asc" | "desc";
}

// @lat: [[ui-components#DeFi components]]
/**
 * Derive the current settlement price in "debt per collateral" units from a
 * bitasset feed settlement_price, matching the orientation of the position.
 *
 * @param {object} settlementPrice  Feed settlement price `{ base, quote }`.
 * @param {string} collateralAssetId  Asset id of the collateral leg.
 * @param {string} debtAssetId  Asset id of the debt leg.
 * @returns {number}  Debt per one unit of collateral (0 if unknown).
 */
/**
 * Coerce a chain amount (either a raw number or `{ amount, asset_id }`) to a
 * JavaScript number.
 */
function toRaw(amount: Int64 | AssetAmount | null | undefined) {
  if (amount && typeof amount === "object" && amount.amount != null) {
    return Number(amount.amount);
  }
  return Number(amount) || 0;
}

// @lat: [[ui-components#DeFi components]]
function settlementPriceInDebtPerCollateral(
  settlementPrice: Price | undefined,
  collateralAssetId: string,
  debtAssetId: string,
  collateralPrecision: number,
  debtPrecision: number
) {
  if (!settlementPrice || !settlementPrice.base || !settlementPrice.quote) {
    return 0;
  }
  const { base, quote } = settlementPrice;
  const baseAmt = Number(base.amount);
  const quoteAmt = Number(quote.amount);
  if (!baseAmt || !quoteAmt) return 0;

  // The smartcoin page scales each leg by its own precision before dividing
  // (see `currentFeedSettlementPrice` in Smartcoin.jsx). Omitting this scaling
  // is what previously produced ratios in the billions.
  if (base.asset_id === debtAssetId && quote.asset_id === collateralAssetId) {
    // base = debt leg, quote = collateral leg
    return (
      humanReadableFloat(quoteAmt, collateralPrecision) /
      humanReadableFloat(baseAmt, debtPrecision)
    );
  }
  if (base.asset_id === collateralAssetId && quote.asset_id === debtAssetId) {
    // inverted: base = collateral leg, quote = debt leg
    return (
      humanReadableFloat(baseAmt, debtPrecision) /
      humanReadableFloat(quoteAmt, collateralPrecision)
    );
  }
  // Fallback: assume base = debt leg, quote = collateral leg
  return (
    humanReadableFloat(quoteAmt, collateralPrecision) /
    humanReadableFloat(baseAmt, debtPrecision)
  );
}

// @lat: [[ui-components#DeFi components]]
/**
 * Resolve the current collateral ratio of a margin position.
 *
 * Mirrors the formula used in `UsrMarginPositionCard`: cr = 1 / ((price *
 * debtAmount) / collateralAmount), where `price` is debt per collateral and
 * the amounts are human-readable.
 *
 * @returns {number}  Current collateral ratio (e.g. 2.45 = 245%).
 */
function currentCollateralRatio(
  collateral: number,
  collateralPrecision: number,
  debt: number,
  debtPrecision: number,
  settlementPrice: number
) {
  if (!settlementPrice) return 0;
  const collateralAmount = Number(
    humanReadableFloat(collateral, collateralPrecision)
  );
  const debtAmount = Number(humanReadableFloat(debt, debtPrecision));
  if (!collateralAmount || !debtAmount) return 0;
  return 1 / ((settlementPrice * debtAmount) / collateralAmount);
}

interface CallOrderRowProps {
  index: number;
  style: React.CSSProperties;
  callOrders?: UserCallOrder[];
  enriched?: Record<string, EnrichedCallOrder>;
  t: Translator;
  onSelect: (order: UserCallOrder) => void;
}

const CallOrderRow = memo(function CallOrderRow({
  index,
  style,
  callOrders,
  enriched,
  t,
  onSelect,
}: CallOrderRowProps) {
  const position = callOrders?.[index];
  if (!position) return null;
  const info = enriched?.[position.id];
  if (!info) return null;

  const {
    symbol,
    debtAssetId,
    collateralSymbol,
    collateralAmount,
    debtAmount,
    ratio,
    mcr,
    health,
  } = info;

  const healthColor =
    health === "danger"
      ? "text-[hsl(var(--accent-danger-fg))]"
      : health === "warn"
      ? "text-[hsl(var(--accent-warning-fg))]"
      : "text-[hsl(var(--accent-success-fg))]";

  // Left rail mirrors position health. The whole panel is tinted like the
  // SimpleSwap sell/receive panels: gradient wash + tinted border + hover glow
  // per health state, so risk reads at a glance without opening a row.
  const healthRail =
    health === "danger"
      ? "border-l-[hsl(var(--accent-danger)/0.6)]"
      : health === "warn"
      ? "border-l-[hsl(var(--accent-warning)/0.6)]"
      : "border-l-[hsl(var(--accent-success)/0.5)]";
  const healthPanel =
    health === "danger"
      ? "border-[hsl(var(--accent-danger)/0.35)] from-[hsl(var(--accent-danger)/0.08)] to-transparent hover:border-[hsl(var(--accent-danger)/0.6)] hover:shadow-[0_0_24px_-6px_hsl(var(--accent-danger)/0.4)]"
      : health === "warn"
      ? "border-[hsl(var(--accent-warning)/0.35)] from-[hsl(var(--accent-warning)/0.08)] to-transparent hover:border-[hsl(var(--accent-warning)/0.6)] hover:shadow-[0_0_24px_-6px_hsl(var(--accent-warning)/0.4)]"
      : "border-[hsl(var(--accent-1)/0.25)] from-[hsl(var(--accent-1)/0.07)] to-[hsl(var(--accent-1)/0.02)] hover:border-[hsl(var(--accent-1)/0.5)] hover:shadow-[0_0_24px_-6px_hsl(var(--accent-1)/0.35)]";
  const nearCall = mcr > 0 && health !== "danger" && ratio / mcr < 1.1;

  return (
    <div style={{ ...style, paddingRight: "10px", paddingBottom: "6px", overflow: "hidden" }}>
      <button
        type="button"
        onClick={() => onSelect(position)}
        className={cn(
          "group h-full w-full text-left rounded-2xl border border-l-2 bg-gradient-to-br transition-all",
          healthPanel,
          healthRail,
          nearCall && "ring-1 ring-[hsl(var(--accent-warning)/0.3)]"
        )}
      >
        <CardContent className="p-3">
          <div className="flex items-center gap-3">
            {/* Leftmost 50%: asset identity */}
            <div className="flex items-center gap-3 min-w-0" style={{ flex: "0 0 50%" }}>
              <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-[hsl(var(--accent-1)/0.15)] flex-shrink-0">
                <Coins className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
              </span>
              <div className="min-w-0 text-left">
                <div className="text-sm font-semibold text-foreground truncate">
                  {symbol}
                </div>
                <div className="text-[10px] text-muted-foreground font-mono truncate">
                  {debtAssetId}
                </div>
              </div>
            </div>

            {/* Remaining 50% split between extra columns, left-aligned */}
            <div className="flex items-center gap-2 text-left" style={{ flex: "1 1 50%" }}>
              <div className="min-w-0 text-left" style={{ flex: "1 1 0" }}>
                <div className="text-sm font-semibold text-foreground">
                  {collateralAmount}{" "}
                  <span className="text-[10px] text-muted-foreground font-normal">
                    {collateralSymbol}
                  </span>
                </div>
              </div>
              <div className="min-w-0 text-left" style={{ flex: "1 1 0" }}>
                <div className="text-sm font-semibold text-[hsl(var(--accent-danger-fg))]">
                  {debtAmount}{" "}
                  <span className="text-[10px] text-muted-foreground font-normal">
                    {symbol}
                  </span>
                </div>
              </div>
              <div className="min-w-0 text-left" style={{ flex: "1 1 0" }}>
                <div className={cn("text-sm font-semibold tabular-nums", ratio > 0 ? healthColor : "text-muted-foreground")}>
                  {ratio > 0 ? ratio.toFixed(3) : "—"}
                  <span className="text-[10px] text-[hsl(var(--accent-3-fg))]/70 font-normal ml-1">
                    / {mcr > 0 ? mcr.toFixed(3) : "—"}
                  </span>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-[hsl(var(--accent-1-fg))] transition-colors flex-shrink-0" />
            </div>
          </div>
        </CardContent>
      </button>
    </div>
  );
});

/**
 * Clickable column header: cycles none -> asc -> desc -> none on click, with
 * an up/down arrow shown while its column drives the sort. Keeps the same
 * flex sizing as the row columns so headers stay aligned with row values.
 */
interface SortHeaderButtonProps {
  columnKey: string;
  label: string;
  sort: CallSort | null;
  onCycle: (key: string) => void;
  title: string;
}

const SortHeaderButton = memo(function SortHeaderButton({
  columnKey,
  label,
  sort,
  onCycle,
  title,
}: SortHeaderButtonProps) {
  const active = sort?.key === columnKey;
  return (
    <button
      type="button"
      onClick={() => onCycle(columnKey)}
      title={title}
      aria-label={title}
      className="flex items-center gap-1 min-w-0 text-[10px] uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors cursor-pointer text-left bg-transparent border-0 p-0"
      style={{ flex: "1 1 0" }}
    >
      <span className="truncate">{label}</span>
      {active && sort.dir === "asc" ? (
        <ArrowUp className="h-3 w-3 shrink-0" />
      ) : null}
      {active && sort.dir === "desc" ? (
        <ArrowDown className="h-3 w-3 shrink-0" />
      ) : null}
    </button>
  );
});

interface CallOrdersProps {
  _assetsBTS?: CallAsset[];
  _assetsTEST?: CallAsset[];
}

// @lat: [[ui-components#DeFi components]]
export default function CallOrders({
  _assetsBTS,
  _assetsTEST,
}: CallOrdersProps) {
  const { t } = useTranslation(locale.get(), { i18n: i18nInstance });
  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    () => true as unknown as User
  );
  const blocklist = useSyncExternalStore(
    $blockList.subscribe,
    $blockList.get,
    () => true as unknown as Blocklist
  );
  const _chain = useMemo(
    () => (usr && usr.chain ? usr.chain : "bitshares"),
    [usr]
  );

  useInitCache(_chain ?? "bitshares", []);

  const assets = useMemo(() => {
    if (!_chain || (!_assetsBTS && !_assetsTEST)) return [];
    if (_chain !== "bitshares") return _assetsTEST;
    return _assetsBTS;
  }, [blocklist, _assetsBTS, _assetsTEST, _chain]);

  const assetMap = useMemo(() => {
    const map: Record<string, CallAsset> = {};
    for (const a of assets || []) {
      if (a && a.id) map[a.id] = a;
    }
    return map;
  }, [assets]);

  // Fetched (network) state must be declared before the memos that read it
  // (avoids a temporal dead zone at render time).
  const [fetchedAssets, setFetchedAssets] = useState<Record<string, CallAsset>>({});
  const [fetchedBitassets, setFetchedBitassets] = useState<FetchedBitasset[]>([]);

  const bitAssetMap = useMemo(() => {
    const map: Record<string, FetchedBitasset> = {};
    for (const b of fetchedBitassets || []) {
      if (b && b.asset_id) map[b.asset_id] = b;
    }
    return map;
  }, [fetchedBitassets]);

  // State must be declared before the memos that read it (avoids TDZ).
  const [callOrderCounter, setCallOrderCounter] = useState(0);
  const [callOrders, setCallOrders] = useState<UserCallOrder[]>();
  const [callOrdersLoading, setCallOrdersLoading] = useState(false);
  const [selected, setSelected] = useState<UserCallOrder | null>(null);
  const [rowHeight, setRowHeight] = useState(72);

  const fullAssetMap = useMemo(
    () => ({ ...assetMap, ...fetchedAssets }),
    [assetMap, fetchedAssets]
  );

  // Assets / bitassets not present in the cached collection are fetched from
  // the network via the existing object store nanoeffect.
  const missingAssetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const o of callOrders || []) {
      if (o.debt_asset && !assetMap[o.debt_asset]) ids.add(o.debt_asset);
      if (o.collateral_asset && !assetMap[o.collateral_asset]) {
        ids.add(o.collateral_asset);
      }
    }
    return [...ids];
  }, [callOrders, assetMap]);

  // Resolve the bitasset_data ids for every debt asset (these hold the feed
  // settlement price and the MCR used to compute the collateral ratio).
  const missingBitassetIds = useMemo(() => {
    const ids = new Set<string>();
    for (const o of callOrders || []) {
      const debtAsset = fullAssetMap?.[o.debt_asset];
      const bitassetId = debtAsset?.bitasset_data_id;
      if (bitassetId && !bitAssetMap[o.debt_asset]) ids.add(bitassetId);
    }
    return [...ids];
  }, [callOrders, fullAssetMap, bitAssetMap]);

  useEffect(() => {
    if (!missingAssetIds.length) return;
    let cancelled = false;
    const store = createObjectStore<CallAsset[]>([
      _chain,
      JSON.stringify(missingAssetIds),
    ]);
    const unsub = store.subscribe(({data, error}) => {
      if (cancelled) return;
      if (data && !error) {
        const next: Record<string, CallAsset> = {};
        for (const a of data) {
          if (a && a.id) next[a.id] = a;
        }
        setFetchedAssets((prev) => ({ ...prev, ...next }));
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [missingAssetIds, _chain]);

  useEffect(() => {
    if (!missingBitassetIds.length) return;
    let cancelled = false;
    const store = createObjectStore<FetchedBitasset[]>([
      _chain,
      JSON.stringify(missingBitassetIds),
    ]);
    const unsub = store.subscribe(({data, error}) => {
      if (cancelled) return;
      if (data && !error) {
        setFetchedBitassets((prev) => {
          const existing = new Map(prev.map((b) => [b.asset_id, b]));
          for (const b of data) {
            if (b && b.asset_id) existing.set(b.asset_id, b);
          }
          return [...existing.values()];
        });
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [missingBitassetIds, _chain]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const update = () => {
      setRowHeight(window.innerWidth < 768 ? 96 : 72);
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (usr && usr.id) {
      const store = createUserCallOrdersStore<UserCallOrder[]>([_chain, usr.id]);
      const unsub = store.subscribe(({data, error, loading}) => {
        setCallOrdersLoading(Boolean(loading));
        if (data && !error && !loading) {
          setCallOrders(data);
        }
        if (!data && !loading && error) {
          setCallOrders([]);
        }
      });
      return unsub;
    }
  }, [usr, callOrderCounter]);

  // Default order (by debt asset id). Column sorts apply on top of this via
  // the enriched numeric values below.
  const baseCallOrders = useMemo(() => {
    if (!callOrders || !callOrders.length) return callOrders;
    return [...callOrders].sort((a, b) =>
      a.debt_asset < b.debt_asset ? -1 : a.debt_asset > b.debt_asset ? 1 : 0
    );
  }, [callOrders]);

  // Column sort driven by the clickable headers: none -> asc -> desc -> none.
  const [sort, setSort] = useState<CallSort | null>(null);
  const cycleSort = (key: string) => {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return null;
    });
  };

  // Enrich each position with formatted amounts, current CR and MCR.
  const enriched = useMemo(() => {
    const map: Record<string, EnrichedCallOrder> = {};
    for (const o of baseCallOrders || []) {
      const debtAsset = fullAssetMap[o.debt_asset];
      const collateralAsset = fullAssetMap[o.collateral_asset];
      const debtPrecision = debtAsset?.precision ?? 0;
      const collateralPrecision = collateralAsset?.precision ?? 0;

      const bitasset = bitAssetMap[o.debt_asset];
      const settlementPrice = settlementPriceInDebtPerCollateral(
        bitasset?.current_feed?.settlement_price,
        o.collateral_asset,
        o.debt_asset,
        collateralPrecision,
        debtPrecision
      );
      const mcrRaw = bitasset?.current_feed?.maintenance_collateral_ratio;
      // Chain stores MCR in thousandths (1750 = 175% = 1.75x). Dividing by 10
      // rendered "175.000" and flagged healthy positions as margin calls.
      const mcr = mcrRaw ? Number(mcrRaw) / 1000 : 0;

  const ratio = currentCollateralRatio(
    toRaw(o.collateral),
    collateralPrecision,
    toRaw(o.debt),
    debtPrecision,
    settlementPrice
  );

      const health =
        !ratio || !mcr
          ? "ok"
          : ratio < mcr
          ? "danger"
          : ratio < mcr * 1.2
          ? "warn"
          : "ok";

      map[o.id] = {
        symbol: debtAsset?.symbol ?? o.debt_asset,
        debtAssetId: o.debt_asset,
        collateralSymbol: collateralAsset?.symbol ?? o.collateral_asset,
        collateralAmount: humanReadableFloat(toRaw(o.collateral), collateralPrecision),
        debtAmount: humanReadableFloat(toRaw(o.debt), debtPrecision),
        ratio,
        mcr,
        health,
      };
    }
    return map;
  }, [baseCallOrders, fullAssetMap, bitAssetMap]);

  // Final order: default, or by the active column's enriched numeric value.
  // Unknown ratios (<= 0, shown as "—") always sink to the bottom.
  const sortedCallOrders = useMemo(() => {
    if (!baseCallOrders || !baseCallOrders.length || !sort) {
      return baseCallOrders;
    }
    const dir = sort.dir === "asc" ? 1 : -1;
    const field =
      sort.key === "collateral"
        ? "collateralAmount"
        : sort.key === "debt"
        ? "debtAmount"
        : null;
    return [...baseCallOrders].sort((a, b) => {
      if (sort.key === "ratio") {
        const av = Number((enriched as unknown as Record<string, EnrichedCallOrder>)?.[a.id]?.ratio) || 0;
        const bv = Number((enriched as unknown as Record<string, EnrichedCallOrder>)?.[b.id]?.ratio) || 0;
        const aUnknown = !(av > 0);
        const bUnknown = !(bv > 0);
        if (aUnknown && bUnknown) return 0;
        if (aUnknown) return 1;
        if (bUnknown) return -1;
        return (av - bv) * dir;
      }
      const av = Number((enriched as unknown as Record<string, Record<string, unknown>>)?.[a.id]?.[field as string]) || 0;
      const bv = Number((enriched as unknown as Record<string, Record<string, unknown>>)?.[b.id]?.[field as string]) || 0;
      return (av - bv) * dir;
    });
  }, [baseCallOrders, enriched, sort]);

  const hasOrders = sortedCallOrders && sortedCallOrders.length > 0;

  const selectedInfo = selected ? enriched?.[selected.id] : null;
  const selectedDebtAsset = selected ? fullAssetMap[selected.debt_asset] : null;
  // Hero stats strip (SimpleSwap-style summary): counts per health state.
  const healthCounts = useMemo(() => {
    let warn = 0;
    let danger = 0;
    for (const k of Object.keys(enriched || {})) {
      const h = enriched[k].health;
      if (h === "danger") danger += 1;
      else if (h === "warn") warn += 1;
    }
    return { total: sortedCallOrders?.length ?? 0, warn, danger };
  }, [enriched, sortedCallOrders]);
  const selectedCollateralAsset = selected
    ? fullAssetMap[selected.collateral_asset]
    : null;
  const selectedPrecision = selectedDebtAsset?.precision ?? 0;
  const selectedCollateralPrecision = selectedCollateralAsset?.precision ?? 0;
  const selectedSymbol = selectedInfo?.symbol ?? selected?.debt_asset ?? "";
  const selectedCollateralSymbol =
    selectedInfo?.collateralSymbol ?? selected?.collateral_asset ?? "";

  const callOrderRowProps = useMemo(
    () => ({ callOrders: sortedCallOrders, enriched, t, onSelect: setSelected }),
    [sortedCallOrders, enriched, t]
  );

  // Tooltip / screen-reader text for the sortable headers: describes the
  // next click action (sort ascending -> sort descending -> clear).
  const sortTitle = (columnKey: string, label: string) => {
    if (!sort || sort.key !== columnKey) {
      return t("CallOrders:sortHintAsc", { column: label });
    }
    if (sort.dir === "asc") {
      return t("CallOrders:sortHintDesc", { column: label });
    }
    return t("CallOrders:sortHintClear", { column: label });
  };

  const dexHref = selected
    ? `/dex.html?market=${selectedCollateralSymbol}_${selectedSymbol}`
    : "/dex.html";
  const instantTradeHref = selected
    ? `/instant_trade.html?market=${selectedSymbol}_${selectedCollateralSymbol}`
    : "/instant_trade.html";
  const smartcoinHref = selected
    ? `/smartcoin.html?id=${selected.debt_asset}`
    : "/smartcoins.html";

  return (
    <div className="container mx-auto mt-5 mb-5 max-w-5xl text-foreground">
      <div className="grid grid-cols-1 gap-3">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-[0_8px_30px_-12px_rgba(0,0,0,0.35),inset_0_1px_0_0_rgba(255,255,255,0.04)]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.7)] to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -left-20 h-64 w-64 rounded-full bg-[hsl(var(--accent-1)/0.2)] blur-3xl"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-24 -right-20 h-64 w-64 rounded-full bg-[hsl(var(--accent-2)/0.2)] blur-3xl"
          />
          <div className="relative p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] border border-[hsl(var(--accent-1)/0.4)] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)]">
                    <ListOrdered className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
                  </span>
                  {t("CallOrders:title")}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("CallOrders:description")}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setCallOrders(undefined);
                  setCallOrdersLoading(true);
                  if (usr && usr.id) {
                    const store = createUserCallOrdersStore([_chain, usr.id]);
                    store.invalidate();
                  }
                  setCallOrderCounter((c) => c + 1);
                }}
                disabled={callOrdersLoading}
                aria-busy={callOrdersLoading}
                className="gap-2 shrink-0 bg-[hsl(var(--accent-1))] hover:bg-[hsl(var(--accent-1))] text-[hsl(var(--accent-1-gradFg))]"
              >
                {callOrdersLoading ? (
                  <Loader2Icon className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                <span>{t("CallOrders:refreshButton")}</span>
              </Button>
            </div>
            {hasOrders ? (
              <div className="mt-5">
                <span
                  aria-hidden="true"
                  className="block h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.25)] to-transparent mb-3"
                />
                {/* Column headers above the list to save row vertical space */}
                <div className="flex items-center gap-3 px-3 pb-2 mb-1 border-b border-border/60">
                  <div
                    className="text-[10px] uppercase tracking-wide text-muted-foreground"
                    style={{ flex: "0 0 50%" }}
                  >
                    {t("CallOrders:assetHeader")}
                  </div>
                  <div className="flex items-center gap-2 text-left" style={{ flex: "1 1 50%" }}>
                    <SortHeaderButton
                      columnKey="collateral"
                      label={t("CallOrders:collateralHeader")}
                      sort={sort}
                      onCycle={cycleSort}
                      title={sortTitle("collateral", t("CallOrders:collateralHeader"))}
                    />
                    <SortHeaderButton
                      columnKey="debt"
                      label={t("CallOrders:debtHeader")}
                      sort={sort}
                      onCycle={cycleSort}
                      title={sortTitle("debt", t("CallOrders:debtHeader"))}
                    />
                    <SortHeaderButton
                      columnKey="ratio"
                      label={t("CallOrders:ratioHeader")}
                      sort={sort}
                      onCycle={cycleSort}
                      title={sortTitle("ratio", t("CallOrders:ratioHeader"))}
                    />
                    <div className="w-4 flex-shrink-0" />
                  </div>
                </div>
                <div className="w-full h-[400px] -mx-2 pt-2">
                  <ListAny
                    height={400}
                    width="100%"
                    rowComponent={CallOrderRow}
                    rowCount={sortedCallOrders.length}
                    rowHeight={rowHeight}
                    rowProps={callOrderRowProps}
                  />
                </div>
              </div>
            ) : callOrdersLoading ? (
              <div className="mt-5 space-y-2" aria-busy="true" aria-live="polite">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="flex items-center gap-3 p-4 rounded-2xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.05)] to-transparent"
                  >
                    <Skeleton className="h-8 w-8 rounded-lg bg-accent/50" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-40 bg-accent/50" />
                      <Skeleton className="h-3 w-24 bg-accent/50" />
                    </div>
                    <Skeleton className="h-4 w-20 bg-accent/50" />
                    <Skeleton className="h-4 w-20 bg-accent/50" />
                  </div>
                ))}
              </div>
            ) : (
              <Empty className="mt-5 border border-[hsl(var(--accent-1)/0.2)] rounded-xl bg-[hsl(var(--accent-1)/0.04)]">
                <EmptyHeader>
                  <EmptyMedia variant="icon" className="bg-[hsl(var(--accent-1)/0.15)] text-[hsl(var(--accent-1-fg))]">
                    <ListOrdered className="h-6 w-6" />
                  </EmptyMedia>
                  <EmptyTitle className="text-foreground/80">
                    {t("CallOrders:noOrdersTitle")}
                  </EmptyTitle>
                  <EmptyDescription className="text-muted-foreground">
                    {t("CallOrders:noOrdersDescription")}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button asChild className="bg-[hsl(var(--accent-1))] hover:bg-[hsl(var(--accent-1))] text-[hsl(var(--accent-1-gradFg))]">
                    <a href="/dex.html">{t("CallOrders:noOrdersCta")}</a>
                  </Button>
                </EmptyContent>
              </Empty>
            )}
            {hasOrders && (healthCounts.warn > 0 || healthCounts.danger > 0) ? (
              <div className="mt-4">
                <span
                  aria-hidden="true"
                  className="block h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.25)] to-transparent mb-3"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {healthCounts.warn > 0 ? (
                    <div className="rounded-2xl border border-[hsl(var(--accent-warning)/0.3)] bg-gradient-to-br from-[hsl(var(--accent-warning)/0.08)] to-transparent p-3 flex items-center gap-2.5">
                      <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-[hsl(var(--accent-warning)/0.15)] shrink-0">
                        <AlertTriangle className="h-4 w-4 text-[hsl(var(--accent-warning-fg))]" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-lg font-extrabold tabular-nums text-[hsl(var(--accent-warning-fg))] leading-none">{healthCounts.warn}</div>
                        <div className="text-[11px] text-muted-foreground mt-1">{t("CallOrders:nearCallTitle", { defaultValue: "Near call" })}</div>
                      </div>
                    </div>
                  ) : null}
                  {healthCounts.danger > 0 ? (
                    <div className="rounded-2xl border border-[hsl(var(--accent-danger)/0.3)] bg-gradient-to-br from-[hsl(var(--accent-danger)/0.08)] to-transparent p-3 flex items-center gap-2.5">
                      <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-[hsl(var(--accent-danger)/0.15)] shrink-0">
                        <ShieldAlert className="h-4 w-4 text-[hsl(var(--accent-danger-fg))]" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-lg font-extrabold tabular-nums text-[hsl(var(--accent-danger-fg))] leading-none">{healthCounts.danger}</div>
                        <div className="text-[11px] text-muted-foreground mt-1">{t("CallOrders:marginCallTitle", { defaultValue: "Margin call" })}</div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {selected && selectedInfo ? (
        <Dialog
          open={Boolean(selected)}
          onOpenChange={(open) => {
            if (!open) setSelected(null);
          }}
        >
          <DialogContent className="sm:max-w-[500px] bg-card">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Coins className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
                {t("CallOrders:dialogTitle")}
              </DialogTitle>
              <DialogDescription>
                {t("CallOrders:dialogDescription", {
                  symbol: selectedSymbol,
                  assetId: selected.debt_asset,
                })}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl border border-[hsl(var(--accent-1)/0.25)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.07)] to-[hsl(var(--accent-1)/0.02)] p-2">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {t("CallOrders:dialogCollateral")}
                </div>
                <div className="text-sm font-semibold text-foreground">
                  {humanReadableFloat(toRaw(selected.collateral), selectedCollateralPrecision)}{" "}
                  <span className="text-[10px] font-normal text-muted-foreground">
                    {selectedCollateralSymbol}
                  </span>
                </div>
              </div>
              <div className="rounded-2xl border border-[hsl(var(--accent-danger)/0.3)] bg-gradient-to-br from-[hsl(var(--accent-danger)/0.08)] to-transparent p-2">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {t("CallOrders:dialogDebt")}
                </div>
                <div className="text-sm font-semibold text-[hsl(var(--accent-danger-fg))]">
                  {humanReadableFloat(toRaw(selected.debt), selectedPrecision)}{" "}
                  <span className="text-[10px] font-normal text-muted-foreground">
                    {selectedSymbol}
                  </span>
                </div>
              </div>
              <div className="rounded-2xl border border-[hsl(var(--accent-3)/0.3)] bg-gradient-to-br from-[hsl(var(--accent-3)/0.08)] to-transparent p-2">
                <div className="text-[10px] uppercase text-muted-foreground">
                  {t("CallOrders:dialogCollateralRatio")}
                </div>
                <div className={cn(
                  "text-sm font-semibold tabular-nums",
                  selectedInfo.health === "danger"
                    ? "text-[hsl(var(--accent-danger-fg))]"
                    : selectedInfo.health === "warn"
                    ? "text-[hsl(var(--accent-warning-fg))]"
                    : "text-[hsl(var(--accent-success-fg))]"
                )}>
                  {selectedInfo.ratio > 0 ? selectedInfo.ratio.toFixed(3) : "—"}
                  <span className="text-[10px] font-normal text-muted-foreground ml-1">
                    / {selectedInfo.mcr > 0 ? selectedInfo.mcr.toFixed(3) : "—"}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 mt-2">
              <a
                href={dexHref}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[hsl(var(--accent-1)/0.25)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent hover:border-[hsl(var(--accent-1)/0.5)] transition-colors p-3"
              >
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[hsl(var(--accent-1)/0.15)] flex-shrink-0">
                    <ListOrdered className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
                  </span>
                  <div className="min-w-0 text-left">
                    <div className="text-sm font-semibold text-foreground">
                      {t("CallOrders:openDex")}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {t("CallOrders:openDexDescription")}
                    </div>
                  </div>
                </div>
                <ArrowLeftRight className="h-4 w-4 text-muted-foreground" />
              </a>

              <a
                href={instantTradeHref}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[hsl(var(--accent-2)/0.25)] bg-gradient-to-br from-[hsl(var(--accent-2)/0.06)] to-transparent hover:border-[hsl(var(--accent-2)/0.5)] transition-colors p-3"
              >
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[hsl(var(--accent-2)/0.15)] flex-shrink-0">
                    <Zap className="h-4 w-4 text-[hsl(var(--accent-2-fg))]" />
                  </span>
                  <div className="min-w-0 text-left">
                    <div className="text-sm font-semibold text-foreground">
                      {t("CallOrders:openInstantTrade")}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {t("CallOrders:openInstantTradeDescription")}
                    </div>
                  </div>
                </div>
                <Zap className="h-4 w-4 text-muted-foreground" />
              </a>

              <a
                href={smartcoinHref}
                className="flex items-center justify-between gap-3 rounded-2xl border border-[hsl(var(--accent-1)/0.25)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent hover:border-[hsl(var(--accent-1)/0.5)] transition-colors p-3"
              >
                <div className="flex items-center gap-3 min-w-0 text-left">
                  <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[hsl(var(--accent-1)/0.15)] flex-shrink-0">
                    <Coins className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
                  </span>
                  <div className="min-w-0 text-left">
                    <div className="text-sm font-semibold text-foreground">
                      {t("CallOrders:openSmartcoin")}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {t("CallOrders:openSmartcoinDescription")}
                    </div>
                  </div>
                </div>
                <Coins className="h-4 w-4 text-muted-foreground" />
              </a>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
