import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
} from "react";
import { List } from "react-window";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex as toHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";

import { Button } from "@/components/ui/button";

import { useInitCache } from "@/nanoeffects/Init.ts";
import { $blockList } from "@/stores/blocklist.ts";

import type { TFunction } from "i18next";
import type { Asset } from "@/types/chain";

/**
 * react-window v2 dropped the height/width props from its `List` types;
 * they are still forwarded to the root element at runtime.
 */
type RowBaseProps = {
  ariaAttributes: {
    "aria-posinset": number;
    "aria-setsize": number;
    role: "listitem";
  };
  index: number;
  style: React.CSSProperties;
};
type VirtualListProps<RowProps extends object> = {
  height?: number;
  width?: number | string;
  style?: React.CSSProperties;
  overscanCount?: number;
  rowCount: number;
  rowHeight: number;
  rowComponent: React.ComponentType<RowProps & RowBaseProps>;
  rowProps: RowProps;
};
const ListAny = List as <RowProps extends object>(
  props: VirtualListProps<RowProps>
) => React.ReactElement;

/** Compressed market-list entry from the `marketData` content collection. */
interface MarketSearchAsset {
  id: string;
  s: string;
  u: string;
  p: number;
}

/** Content-collection asset summary (src/content.config.ts `assetSchema`). */
interface ContentAsset {
  id: string;
  symbol: string;
  precision: number;
  issuer: string;
  market_fee_percent: number;
  max_market_fee: number | string;
  max_supply: number | string;
  bitasset_data_id?: string;
}

/** Content-collection liquidity-pool summary (src/content.config.ts `poolSchema`). */
interface PoolSummary {
  id: string;
  asset_a_id: string;
  asset_a_symbol: string;
  asset_b_id: string;
  asset_b_symbol: string;
  share_asset_symbol: string;
  share_asset_id: string;
  balance_a: string | number;
  balance_b: string | number;
  taker_fee_percent: number;
  withdrawal_fee_percent: number;
}

/** Persisted blocklist shape (`$blockList`). */
interface StoredBlocklist {
  users: string[];
  timestamp: number;
}

interface RowHyperlinkProps {
  id: string;
  share_asset_symbol: string;
  asset_a_symbol: string;
  asset_b_symbol: string;
}

// @lat: [[ui-components#Market detail components]]
function RowHyperlink({
    id,
    share_asset_symbol,
    asset_a_symbol,
    asset_b_symbol,
  }: RowHyperlinkProps) {
    return (
      <>
        <div className="hidden md:grid md:grid-cols-10 hover:bg-accent">
          <div className="col-span-1">
            <p>{id}</p>
          </div>
          <div className="col-span-3">
            <p className="truncate">{share_asset_symbol}</p>
          </div>
          <div className="col-span-3">
            <p>{asset_a_symbol}</p>
          </div>
          <div className="col-span-3">
            <p>{asset_b_symbol}</p>
          </div>
        </div>
        <div
          className="grid md:hidden grid-cols-10 hover:bg-accent"
          title={share_asset_symbol}
        >
          <div className="col-span-2">
            <p>{id}</p>
          </div>
          <div className="col-span-4">
            <p>{asset_a_symbol}</p>
          </div>
          <div className="col-span-4">
            <p>{asset_b_symbol}</p>
          </div>
        </div>
      </>
    );
  }

interface PoolRowProps {
  index: number;
  style: React.CSSProperties;
  pools: PoolSummary[];
  t: TFunction;
}

const PoolRowA = React.memo(function PoolRowA({ index, style, pools, t }: PoolRowProps) {
    const pool = pools[index];
    const link = `/swap.html?pool=${pool.id}`;
    return (
      <div style={{ ...style, paddingBottom: 6, overflow: "hidden" }} key={`a_${pool.id}`} className="flex items-center justify-between gap-2">
        <a href={link} className="flex-1">
          <RowHyperlink
            id={pool.id}
            share_asset_symbol={pool.share_asset_symbol}
            asset_a_symbol={pool.asset_a_symbol}
            asset_b_symbol={pool.asset_b_symbol}
          />
        </a>
        <div className="flex-shrink-0 flex items-center gap-2">
          <a href={link} className="inline-flex items-center px-2 py-1 rounded-md border border-border bg-card/40 text-xs">
            {t("PoolDialogs:openPool")}
          </a>
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              try {
                navigator.clipboard.writeText(link);
              } catch (e) {
                console.log("clipboard error", e);
              }
            }}
            title={t("PoolDialogs:copyPoolLink")}
          >
            ⧉
          </Button>
        </div>
      </div>
    );
  });

const PoolRowB = React.memo(function PoolRowB({ index, style, pools, t }: PoolRowProps) {
    const pool = pools[index];
    const link = `/swap.html?pool=${pool.id}`;
    return (
      <div style={{ ...style, paddingBottom: 6, overflow: "hidden" }} key={`b_${pool.id}`} className="flex items-center justify-between gap-2">
        <a href={link} className="flex-1">
          <RowHyperlink
            id={pool.id}
            share_asset_symbol={pool.share_asset_symbol}
            asset_a_symbol={pool.asset_a_symbol}
            asset_b_symbol={pool.asset_b_symbol}
          />
        </a>
        <div className="flex-shrink-0 flex items-center gap-2">
          <a href={link} className="inline-flex items-center px-2 py-1 rounded-md border border-border bg-card/40 text-xs">
            {t("PoolDialogs:openPool")}
          </a>
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              try {
                navigator.clipboard.writeText(link);
              } catch (e) {
                console.log("clipboard error", e);
              }
            }}
            title={t("PoolDialogs:copyPoolLink")}
          >
            ⧉
          </Button>
        </div>
      </div>
    );
  });

const PoolRowMarket = React.memo(function PoolRowMarket({ index, style, pools, t }: PoolRowProps) {
    const pool = pools[index];
    const link = `/swap.html?pool=${pool.id}`;
    return (
      <div style={{ ...style, paddingBottom: 6, overflow: "hidden" }} key={`m_${pool.id}`} className="flex items-center justify-between gap-2">
        <a href={link} className="flex-1">
          <RowHyperlink
            id={pool.id}
            share_asset_symbol={pool.share_asset_symbol}
            asset_a_symbol={pool.asset_a_symbol}
            asset_b_symbol={pool.asset_b_symbol}
          />
        </a>
        <div className="flex-shrink-0 flex items-center gap-2">
          <a href={link} className="inline-flex items-center px-2 py-1 rounded-md border border-border bg-card/40 text-xs">
            {t("PoolDialogs:openPool")}
          </a>
          <Button
            variant="outline"
            size="icon"
            onClick={() => {
              try {
                navigator.clipboard.writeText(link);
              } catch (e) {
                console.log("clipboard error", e);
              }
            }}
            title={t("PoolDialogs:copyPoolLink")}
          >
            ⧉
          </Button>
        </div>
      </div>
    );
  });

interface PoolDialogsProps {
  assetA: string;
  assetB: string;
  assetAData: Asset;
  assetBData: Asset;
  chain: string;
  _assetsBTS?: ContentAsset[];
  _assetsTEST?: ContentAsset[];
  _poolsBTS?: PoolSummary[];
  _poolsTEST?: PoolSummary[];
}

interface PoolDialogProps {
  title: string;
  poolArray: PoolSummary[] | undefined;
  dialogTitle: string;
  dialogDescription: string;
  type: "A" | "B" | "Market";
}

// @lat: [[ui-components#Market detail components]]
export default function PoolDialogs(properties: PoolDialogsProps) {
  const { assetA, assetB, assetAData, assetBData, chain } = properties;
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const blocklist = useSyncExternalStore(
    $blockList.subscribe,
    $blockList.get,
    () => true as unknown as StoredBlocklist
  );

  const { _assetsBTS, _assetsTEST, _poolsBTS, _poolsTEST } = properties;

  useInitCache(chain ?? "bitshares", []);

  const assets = useMemo<ContentAsset[]>(() => {
    if (chain && (_assetsBTS || _assetsTEST)) {
      return chain === "bitshares" ? _assetsBTS! : _assetsTEST!;
    }
    return [];
  }, [_assetsBTS, _assetsTEST, chain]);

  const pools = useMemo<PoolSummary[]>(() => {
    if (!chain || (!_poolsBTS && !_poolsTEST)) {
      return [];
    }

    if (chain !== "bitshares") {
      return _poolsTEST!;
    }

    const relevantPools = _poolsBTS!.filter((pool: PoolSummary) => {
      const poolShareAsset = assets.find(
        (asset: ContentAsset) => asset.id === pool.share_asset_id
      );
      if (!poolShareAsset) return false;
      return !blocklist.users.includes(
        toHex(sha256(utf8ToBytes(poolShareAsset.issuer)))
      );
    });

    return relevantPools;
  }, [assets, _poolsBTS, _poolsTEST, chain]);

  const [assetAPools, setAssetAPools] = useState<PoolSummary[]>();
  const [assetBPools, setAssetBPools] = useState<PoolSummary[]>();
  const [assetMarketPools, setAssetMarketPools] = useState<PoolSummary[]>();

  useEffect(() => {
    function fetchAssetAPools() {
      //console.log("Processing asset A pools");
      const foundPools = pools.filter(
        (pool: PoolSummary) =>
          pool.asset_a_symbol === assetA || pool.asset_b_symbol === assetA
      );
      setAssetAPools(foundPools);
    }
    if (pools && assetA) {
      fetchAssetAPools();
    }
  }, [pools, assetA]);

  useEffect(() => {
    function fetchAssetBPools() {
      //console.log("Processing asset B pools");
      const foundPools = pools.filter(
        (pool: PoolSummary) =>
          pool.asset_a_symbol === assetB || pool.asset_b_symbol === assetB
      );
      setAssetBPools(foundPools);
    }

    if (pools && assetB) {
      fetchAssetBPools();
    }
  }, [pools, assetB]);

  useEffect(() => {
    function fetchAssetMarketPools() {
      // Searching for market matching pools
      //console.log("Processing asset market pools");
      const foundPools = pools.filter(
        (pool: PoolSummary) =>
          (pool.asset_a_symbol === assetA && pool.asset_b_symbol === assetB) ||
          (pool.asset_a_symbol === assetB && pool.asset_b_symbol === assetA)
      );
      setAssetMarketPools(foundPools && foundPools.length ? foundPools : []);
    }

    if (pools && assetA && assetB) {
      fetchAssetMarketPools();
    }
  }, [pools, assetA, assetB]);

  function PoolDialog({
    title,
    poolArray,
    dialogTitle,
    dialogDescription,
    type,
  }: PoolDialogProps) {
    if (!poolArray) {
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{title}</CardTitle>
            <CardDescription>{t("PoolDialogs:loadingMessage")}</CardDescription>
          </CardHeader>
        </Card>
      );
    }
    if (!poolArray.length) {
      return (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{title}</CardTitle>
            <CardDescription>
              {t("PoolDialogs:noPoolsFoundMessage")}
            </CardDescription>
          </CardHeader>
        </Card>
      );
    }

    let PoolRow: React.ComponentType<PoolRowProps>;
    let poolsForRow: PoolSummary[] | undefined;
    if (type === "A") {
      PoolRow = PoolRowA;
      poolsForRow = assetAPools;
    } else if (type === "B") {
      PoolRow = PoolRowB;
      poolsForRow = assetBPools;
    } else {
      PoolRow = PoolRowMarket;
      poolsForRow = assetMarketPools;
    }

    // poolArray is the same array as poolsForRow for every type, so a
    // non-empty poolArray guarantees poolsForRow is defined.
    const rowProps = useMemo(() => ({ pools: poolsForRow!, t }), [poolsForRow, t]);

    return (
      <Dialog>
        <DialogTrigger asChild>
          <Card>
            <CardHeader className="pb-3 pt-3">
              <CardTitle>{title}</CardTitle>
              <CardDescription>
                {t("PoolDialogs:poolsFound", {
                  count: poolArray && poolArray.length,
                })}
              </CardDescription>
            </CardHeader>
          </Card>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[800px] bg-card">
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>{dialogDescription}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1">
            <div className="hidden md:grid md:grid-cols-10">
              <div className="col-span-1">{t("PoolDialogs:idColumnTitle")}</div>
              <div className="col-span-3">
                {t("PoolDialogs:shareAssetColumnTitle")}
              </div>
              <div className="col-span-3">
                {t("PoolDialogs:assetAColumnTitle")}
              </div>
              <div className="col-span-3">
                {t("PoolDialogs:assetBColumnTitle")}
              </div>
            </div>
            <div className="grid md:hidden grid-cols-10">
              <div className="col-span-2">{t("PoolDialogs:idColumnTitle")}</div>
              <div className="col-span-4">
                {t("PoolDialogs:assetAColumnTitle")}
              </div>
              <div className="col-span-4">
                {t("PoolDialogs:assetBColumnTitle")}
              </div>
            </div>
            <div className="w-full h-[300px]">
              <ListAny
                height={300}
                width="100%"
                rowComponent={PoolRow}
                rowCount={poolArray.length}
                rowHeight={44}
                rowProps={rowProps}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-3">
      <HoverCard key="hover_a">
        <HoverCardTrigger asChild>
          <div>
            <PoolDialog
              title={t("PoolDialogs:assetAPoolsTitle", {
                assetA: assetA && assetA.length < 12 ? assetA : assetAData.id,
              })}
              poolArray={assetAPools}
              dialogTitle={t("PoolDialogs:assetAPoolsDialogTitle", { assetA })}
              dialogDescription={t("PoolDialogs:assetAPoolsDialogDescription", {
                assetA,
                assetAId: assetAData.id,
              })}
              type="A"
            />
          </div>
        </HoverCardTrigger>
        <HoverCardContent className="w-60">
          {t("PoolDialogs:assetAHoverCardContent", { assetA })}
        </HoverCardContent>
      </HoverCard>
      <HoverCard key="hover_b">
        <HoverCardTrigger asChild>
          <div>
            <PoolDialog
              title={t("PoolDialogs:marketPoolsTitle")}
              poolArray={assetMarketPools}
              dialogTitle={t("PoolDialogs:marketPoolsDialogTitle", {
                assetA,
                assetB,
              })}
              dialogDescription={t("PoolDialogs:marketPoolsDialogDescription", {
                assetA,
                assetB,
              })}
              type="Market"
            />
          </div>
        </HoverCardTrigger>
        <HoverCardContent className="w-60">
          {t("PoolDialogs:marketHoverCardContent", { assetA, assetB })}
        </HoverCardContent>
      </HoverCard>
      <HoverCard key="hover_c">
        <HoverCardTrigger asChild>
          <div>
            <PoolDialog
              title={t("PoolDialogs:assetBPoolsTitle", {
                assetB: assetB && assetB.length < 12 ? assetB : assetBData.id,
              })}
              poolArray={assetBPools}
              dialogTitle={t("PoolDialogs:assetBPoolsDialogTitle", { assetB })}
              dialogDescription={t("PoolDialogs:assetBPoolsDialogDescription", {
                assetB,
                assetBId: assetBData.id,
              })}
              type="B"
            />
          </div>
        </HoverCardTrigger>
        <HoverCardContent className="w-60">
          {t("PoolDialogs:assetBHoverCardContent", { assetB })}
        </HoverCardContent>
      </HoverCard>
    </div>
  );
}
