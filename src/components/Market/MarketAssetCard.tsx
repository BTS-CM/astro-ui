import React, { useState, useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";
import { HeartFilledIcon, HeartIcon } from "@radix-ui/react-icons";
import { useStore } from "@nanostores/react";
import {
  CircleCheck,
  Coins,
  ExternalLink,
  FileJson,
  Info,
  Wallet,
  ChevronRight,
  CupSoda,
} from "lucide-react";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

import ExternalLinkButton from "../common/ExternalLink.tsx";
import CardRow from "../common/CardRow.tsx";
import AssetDropDown from "./AssetDropDownCard.tsx";

import { humanReadableFloat } from "@/lib/common";
import {
  $favouriteAssets,
  addFavouriteAsset,
  removeFavouriteAsset,
} from "@/stores/favourites.ts";

import type {
  Asset,
  AssetAmount,
  AssetBitassetData,
  AssetDynamicData,
} from "@/types/chain";

const TYPE_ACCENTS = {
  buy: {
    bar: "from-[hsl(var(--accent-success)/0.7)]",
    glow: "from-[hsl(var(--accent-success)/0.15)] via-[hsl(var(--accent-success)/0.03)] to-transparent",
    chip: "border-[hsl(var(--accent-success)/0.3)] bg-[hsl(var(--accent-success)/0.15)] text-[hsl(var(--accent-success-fg))]",
    label: "Buy",
    border: "border-[hsl(var(--accent-success)/0.2)]",
    bg: "bg-[hsl(var(--accent-success)/0.04)]",
    hoverBorder: "hover:border-[hsl(var(--accent-success)/0.5)]",
    hoverBg: "hover:bg-[hsl(var(--accent-success)/0.1)]",
    iconColor: "text-[hsl(var(--accent-success-fg))]",
    badge: "bg-[hsl(var(--accent-success)/0.1)] text-[hsl(var(--accent-success-fg))] border-[hsl(var(--accent-success)/0.3)]",
    rowBg: "bg-[hsl(var(--accent-success)/0.03)]",
  },
  sell: {
    bar: "from-[hsl(var(--accent-danger)/0.7)]",
    glow: "from-[hsl(var(--accent-danger)/0.15)] via-[hsl(var(--accent-danger)/0.03)] to-transparent",
    chip: "border-[hsl(var(--accent-danger)/0.3)] bg-[hsl(var(--accent-danger)/0.15)] text-[hsl(var(--accent-danger-fg))]",
    label: "Sell",
    border: "border-[hsl(var(--accent-danger)/0.2)]",
    bg: "bg-[hsl(var(--accent-danger)/0.04)]",
    hoverBorder: "hover:border-[hsl(var(--accent-danger)/0.5)]",
    hoverBg: "hover:bg-[hsl(var(--accent-danger)/0.1)]",
    iconColor: "text-[hsl(var(--accent-danger-fg))]",
    badge: "bg-[hsl(var(--accent-danger)/0.1)] text-[hsl(var(--accent-danger-fg))] border-[hsl(var(--accent-danger)/0.3)]",
    rowBg: "bg-[hsl(var(--accent-danger)/0.03)]",
  },
  pool: {
    bar: "from-[hsl(var(--accent-warning)/0.7)]",
    glow: "from-[hsl(var(--accent-warning)/0.15)] via-[hsl(var(--accent-warning)/0.03)] to-transparent",
    chip: "border-[hsl(var(--accent-warning)/0.3)] bg-[hsl(var(--accent-warning)/0.15)] text-[hsl(var(--accent-warning-fg))]",
    label: "Pool",
    border: "border-[hsl(var(--accent-warning)/0.2)]",
    bg: "bg-[hsl(var(--accent-warning)/0.04)]",
    hoverBorder: "hover:border-[hsl(var(--accent-warning)/0.5)]",
    hoverBg: "hover:bg-[hsl(var(--accent-warning)/0.1)]",
    iconColor: "text-[hsl(var(--accent-warning-fg))]",
    badge: "bg-[hsl(var(--accent-warning)/0.1)] text-[hsl(var(--accent-warning-fg))] border-[hsl(var(--accent-warning)/0.3)]",
    rowBg: "bg-[hsl(var(--accent-warning)/0.03)]",
  },
};

const DIALOG_CLASS =
  "!bg-card border border-border text-foreground/85";

/** One accent palette entry of {@link TYPE_ACCENTS}. */
type TypeAccent = (typeof TYPE_ACCENTS)[keyof typeof TYPE_ACCENTS];

/** Compressed market-list entry from the `marketData` content collection. */
interface MarketSearchAsset {
  id: string;
  s: string;
  u: string;
  p: number;
}

/**
 * A chain asset plus the legacy top-level fields this card reads. The node
 * only returns `market_fee_percent` under `options`, so the top-level copy is
 * usually absent (kept for parity with the pre-migration code).
 */
type MarketAssetData = Asset & { market_fee_percent?: number };

/** Bitasset option extensions the card reads (core `extensions_type`). */
interface BitassetExtensions {
  margin_call_fee_ratio?: number;
  force_settle_fee_percent?: number;
  black_swan_response_method?: number;
  maintenance_collateral_ratio?: number;
  initial_collateral_ratio?: number;
  maximum_short_squeeze_ratio?: number;
}

/**
 * `2.4.x` bitasset data with the extension fields the card consumes. The
 * node actually returns `extensions` as an array, so every extension field
 * reads as undefined at runtime; the shape documents the intended fields.
 */
type MarketBitassetData = AssetBitassetData & {
  options: AssetBitassetData["options"] & { extensions: BitassetExtensions };
  individual_settlement_debt?: number;
  individual_settlement_fund?: number;
};

interface MarketAssetCardProps {
  asset: string;
  assetData: MarketAssetData;
  assetDetails: AssetDynamicData;
  bitassetData: MarketBitassetData | null;
  marketSearch: MarketSearchAsset[];
  chain: string;
  usrBalances: AssetAmount[] | null;
  type: string;
  otherAsset?: string;
  storeCallback?: (asset: string) => void;
}

// @lat: [[ui-components#Market detail components]]
export default function MarketAssetCard(properties: MarketAssetCardProps) {
  const {
    asset,
    assetData,
    assetDetails,
    bitassetData,
    marketSearch,
    chain,
    usrBalances,
    type,
    otherAsset,
    storeCallback,
  } = properties;
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });

  const favouriteAssets = useStore($favouriteAssets);

  const isFavourite = useMemo(() => {
    return favouriteAssets[chain].map((x) => x.id).includes(assetData.id);
  }, [favouriteAssets, chain, asset]);

  const [assetBalance, setAssetBalance] = useState("0");
  useEffect(() => {
    if (assetData) {
      if (usrBalances) {
        const id = assetData.id;
        const foundBalance = usrBalances.find((x: AssetAmount) => x.asset_id === id);
        if (foundBalance) {
          const balance = humanReadableFloat(
            foundBalance.amount as number,
            assetData.precision,
          ).toLocaleString(undefined, {
            minimumFractionDigits: assetData.precision,
          });
          setAssetBalance(balance);
          return;
        }
      }
      setAssetBalance((0).toLocaleString(undefined, {
        minimumFractionDigits: assetData.precision,
      }));
    }
  }, [assetData, usrBalances]);

  const [baseAsset, setBaseAsset] = useState<MarketSearchAsset>();
  const [quoteAsset, setQuoteAsset] = useState<MarketSearchAsset>();
  const [backingAsset, setBackingAsset] = useState<MarketSearchAsset>();

  useEffect(() => {
    if (marketSearch && bitassetData) {
      setBaseAsset(
        marketSearch.find(
          (x: MarketSearchAsset) =>
            x.id === bitassetData.current_feed.settlement_price.base.asset_id,
        ),
      );
      setQuoteAsset(
        marketSearch.find(
          (x: MarketSearchAsset) =>
            x.id === bitassetData.current_feed.settlement_price.quote.asset_id,
        ),
      );
      setBackingAsset(
        marketSearch.find(
          (x: MarketSearchAsset) => x.id === bitassetData.options.short_backing_asset,
        ),
      );
    }
  }, [bitassetData, marketSearch]);

  const max_supply = useMemo(() => {
    return assetData.options
      ? assetData.options.max_supply
      : assetData.max_supply;
  }, [assetData]);

  const typeAccent: TypeAccent =
    (TYPE_ACCENTS as Record<string, TypeAccent>)[type] || TYPE_ACCENTS.buy;

  const isSmartcoin = !!bitassetData && !bitassetData.is_prediction_market;
  const isPredictionMarket = !!bitassetData && bitassetData.is_prediction_market;
  const isUIA = !bitassetData;

  const assetTypeLabel = isPredictionMarket
    ? t("MarketAssetCard:predictionMarket")
    : isSmartcoin
    ? t("MarketAssetCard:smartcoin")
    : t("MarketAssetCard:userIssuedAsset");

  const totalSupply = useMemo(() => {
    if (!assetDetails || !assetData) return null;
    return humanReadableFloat(
      assetDetails.current_supply as number,
      assetData.precision,
    ).toLocaleString(undefined, {
      minimumFractionDigits: assetData.precision,
    });
  }, [assetDetails, assetData]);

  const formattedMaxSupply = useMemo(() => {
    if (!assetData) return "???";
    return humanReadableFloat(
      max_supply as number,
      assetData.precision,
    ).toLocaleString(undefined, {
      minimumFractionDigits: assetData.precision,
    });
  }, [max_supply, assetData]);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border bg-card/60 backdrop-blur-xl",
        typeAccent.border,
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b",
          typeAccent.glow,
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r to-transparent",
          typeAccent.bar,
        )}
      />

      <div className="relative">
        {/* Header */}
        <div className="flex items-center gap-2.5 border-b border-border/60 px-4 py-3">
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg border",
              typeAccent.chip,
            )}
          >
            {type === "buy" ? (
              <Wallet className="h-4 w-4" />
            ) : (
              <Coins className="h-4 w-4" />
            )}
          </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-foreground truncate">
                  {asset}
                </h3>
                <span
                  className={cn(
                    "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
                    typeAccent.badge,
                  )}
                >
                  {typeAccent.label}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground/70 font-mono truncate">
                {assetData ? assetData.id : ""}
              </p>
              <p className="text-[11px] text-muted-foreground/60 flex items-center gap-1">
                {type === "buy" ? (
                  <>
                    <span>{t("MarketAssetCard:quoteAsset")}</span>
                    <span className="text-muted-foreground/30">·</span>
                    <span>{t("MarketAssetCard:buying")}</span>
                  </>
                ) : type === "sell" ? (
                  <>
                    <span>{t("MarketAssetCard:baseAsset")}</span>
                    <span className="text-muted-foreground/30">·</span>
                    <span>{t("MarketAssetCard:selling")}</span>
                  </>
                ) : type === "pool" ? (
                  <span>{t("MarketAssetCard:poolStakeAsset")}</span>
                ) : null}
              </p>
            </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      if (isFavourite) {
                        removeFavouriteAsset(chain, {
                          id: assetData.id,
                          symbol: assetData.symbol,
                          issuer: assetData.issuer,
                        });
                      } else {
                        addFavouriteAsset(chain, {
                          id: assetData.id,
                          symbol: assetData.symbol,
                          issuer: assetData.issuer,
                        });
                      }
                    }}
                    className={cn(
                      "inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors",
                      isFavourite
                        ? "border-[hsl(var(--accent-danger)/0.4)] bg-[hsl(var(--accent-danger)/0.15)] text-[hsl(var(--accent-danger-fg))] hover:bg-[hsl(var(--accent-danger)/0.25)]"
                        : "border-border bg-card/40 text-muted-foreground hover:text-[hsl(var(--accent-danger-fg))] hover:border-[hsl(var(--accent-danger)/0.3)] hover:bg-[hsl(var(--accent-danger)/0.1)]",
                    )}
                    aria-label={isFavourite ? "Unfavourite" : "Favourite"}
                  >
                    {isFavourite ? (
                      <HeartFilledIcon className="h-3.5 w-3.5" />
                    ) : (
                      <HeartIcon className="h-3.5 w-3.5" />
                    )}
                  </button>
                </TooltipTrigger>
                <TooltipContent className="!bg-background !border !text-card-foreground text-xs">
                  Favourite
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>

            {otherAsset ? (
              <AssetDropDown
                assetSymbol={assetData.symbol}
                assetData={assetData}
                storeCallback={storeCallback as (asset: string) => void}
                otherAsset={otherAsset}
                marketSearch={marketSearch}
                type={"base"}
                size="cog"
                chain={chain}
              />
            ) : null}
          </div>
        </div>

        {/* Balance hero */}
        <div className={cn("px-4 py-3 border-b border-border/40", typeAccent.rowBg)}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Wallet className={cn("h-3.5 w-3.5", typeAccent.iconColor)} />
              <span>{t("MarketAssetCard:yourBalance")} ({asset})</span>
            </div>
            <span className="text-sm font-semibold font-mono tabular-nums text-foreground">
              {assetBalance} <span className="text-muted-foreground/70 text-xs font-normal">{asset}</span>
            </span>
          </div>
        </div>

        {/* Asset Details Section */}
        <div className="px-4 py-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t("MarketAssetCard:assetDetails")}
          </p>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:assetType")}</span>
              <span className="text-xs font-semibold text-foreground/85">{assetTypeLabel}</span>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:issuer")}</span>
              <span className="text-xs font-mono font-semibold text-foreground/85 truncate ml-4">
                {marketSearch
                  ? marketSearch.find((x: MarketSearchAsset) => x.id === assetData.id)?.u ?? "?"
                  : "?"}
              </span>
            </div>

            <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
              <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:precision")}</span>
              <span className="text-xs font-mono font-semibold text-foreground/85">{assetData.precision}</span>
            </div>

            {assetData.market_fee_percent ? (
              <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:marketFee")}</span>
                <span className="text-xs font-mono font-semibold text-foreground/85">{assetData.market_fee_percent / 100}%</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Smartcoin Data Section */}
        {isSmartcoin && backingAsset ? (
          <div className="border-t border-border/40 px-4 py-3 space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              {t("MarketAssetCard:smartcoinParameters")}
            </p>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:backingAsset")}</span>
                <span className="text-xs font-mono font-semibold text-foreground/85">
                  {backingAsset.s} ({bitassetData.options.short_backing_asset})
                </span>
              </div>

              {bitassetData.current_feed?.settlement_price && baseAsset && quoteAsset ? (
                <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:feedPrice")}</span>
                  <span className="text-xs font-mono font-semibold text-foreground/85">
                    {(
                      humanReadableFloat(
                        bitassetData.current_feed.settlement_price.base.amount as number,
                        baseAsset.p,
                      ) /
                      humanReadableFloat(
                        bitassetData.current_feed.settlement_price.quote.amount as number,
                        quoteAsset.p,
                      )
                    ).toFixed(backingAsset.p)}
                  </span>
                </div>
              ) : null}

              {bitassetData.options.extensions?.margin_call_fee_ratio ? (
                <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:marginCallFeeRatio")}</span>
                  <span className="text-xs font-mono font-semibold text-foreground/85">
                    {bitassetData.options.extensions.margin_call_fee_ratio / 100}%
                  </span>
                </div>
              ) : null}

              {bitassetData.options.extensions?.force_settle_fee_percent ? (
                <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:forceSettleFeePercent")}</span>
                  <span className="text-xs font-mono font-semibold text-foreground/85">
                    {bitassetData.options.extensions.force_settle_fee_percent / 100}%
                  </span>
                </div>
              ) : null}

              {bitassetData.individual_settlement_debt && backingAsset ? (
                <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:individualSettlementDebt")}</span>
                  <span className="text-xs font-mono font-semibold text-foreground/85">
                    {humanReadableFloat(
                      bitassetData.individual_settlement_debt,
                      backingAsset.p,
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: backingAsset.p,
                    })} {asset}
                  </span>
                </div>
              ) : null}

              {bitassetData.individual_settlement_fund && backingAsset ? (
                <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:individualSettlementFund")}</span>
                  <span className="text-xs font-mono font-semibold text-foreground/85">
                    {humanReadableFloat(
                      bitassetData.individual_settlement_fund,
                      backingAsset.p,
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: backingAsset.p,
                    })} {asset}
                  </span>
                </div>
              ) : null}

              {bitassetData.settlement_fund ? (
                <div className="flex items-center justify-between rounded-md border border-border/40 bg-accent/15 px-3 py-2">
                  <span className="text-[11px] text-muted-foreground">{t("MarketAssetCard:settlementFund")}</span>
                  <span className="text-xs font-mono font-semibold text-foreground/85">
                    {humanReadableFloat(
                      bitassetData.settlement_fund as number,
                      backingAsset.p,
                    ).toLocaleString(undefined, {
                      minimumFractionDigits: backingAsset.p,
                    })}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Action Buttons */}
        <div className="border-t border-border/40 px-4 py-3">
          <div className="grid grid-cols-3 gap-2">
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "gap-1.5 border text-foreground/75 hover:text-accent-foreground text-xs h-8",
                    typeAccent.border,
                    typeAccent.bg,
                    typeAccent.hoverBorder,
                    typeAccent.hoverBg,
                  )}
                >
                  <Coins className={cn("h-3 w-3", typeAccent.iconColor)} />
                  {t("MarketAssetCard:supply")}
                </Button>
              </DialogTrigger>
              <DialogContent
                className={cn(DIALOG_CLASS, "sm:max-w-[420px]")}
              >
                <DialogHeader>
                  <DialogTitle>
                    {asset} {assetData ? `(${assetData.id})` : ""}
                  </DialogTitle>
                  <DialogDescription className="text-muted-foreground/80">
                    {totalSupply ? (
                      <>{totalSupply} {t("MarketAssetCard:totalCirculation", { asset })}<br /></>
                    ) : null}
                    {formattedMaxSupply} {t("MarketAssetCard:maximumSupply")}<br />
                    {assetDetails?.confidential_supply && assetData ? (
                      <>{humanReadableFloat(assetDetails.confidential_supply as number, assetData.precision).toLocaleString(undefined, { minimumFractionDigits: assetData.precision })} {t("MarketAssetCard:confidentialSupply", { asset })}</>
                    ) : null}
                  </DialogDescription>
                </DialogHeader>
              </DialogContent>
            </Dialog>

            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "gap-1.5 border text-foreground/75 hover:text-accent-foreground text-xs h-8",
                    typeAccent.border,
                    typeAccent.bg,
                    typeAccent.hoverBorder,
                    typeAccent.hoverBg,
                  )}
                >
                  <ExternalLink className={cn("h-3 w-3", typeAccent.iconColor)} />
                  {t("MarketAssetCard:links")}
                </Button>
              </DialogTrigger>
              <DialogContent
                className={cn(DIALOG_CLASS, "sm:max-w-[620px]")}
              >
                <DialogHeader>
                  <DialogTitle>{t("MarketAssetCard:externalLinks", { asset })}</DialogTitle>
                  <DialogDescription className="text-muted-foreground/80">
                    {t("MarketAssetCard:externalLinksDescription", { asset })}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-1 gap-2 text-foreground/85">
                  <div>
                    <b className="text-foreground">{t("MarketAssetCard:explorers")}</b>
                  </div>
                  <div>
                    {chain === "bitshares" ? (
                      <ExternalLinkButton
                        variant="outline"
                        classnamecontents="ml-2"
                        type="button"
                        text={"kibana.bitshares.dev"}
                        hyperlink={`https://kibana.bitshares.dev/app/dashboards#/view/a7571e94-a69f-4a97-940a-ef0eec76d070?_g=(refreshInterval:(pause:!t,value:0),time:(from:now-1M,to:now))&_a=(filters:!(('$state':(store:appState),meta:(alias:!n,disabled:!f,index:'55c28590-5c51-11eb-a22a-3fca5c3996eb',key:operation_type,negate:!t,params:(query:19),type:phrase),query:(match_phrase:(operation_type:19))),('$state':(store:appState),meta:(alias:!n,disabled:!f,index:'55c28590-5c51-11eb-a22a-3fca5c3996eb',key:operation_type,negate:!t,params:(query:2),type:phrase),query:(match_phrase:(operation_type:2)))),query:(language:kuery,query:'${assetData.id}'))`}
                      />
                    ) : null}
                    {chain === "bitshares" ? (
                      <ExternalLinkButton
                        variant="outline"
                        classnamecontents="ml-2"
                        type="button"
                        text={"Bitshareschain.com"}
                        hyperlink={`https://www.bitshareschain.com/asset/${asset}`}
                      />
                    ) : null}
                  </div>
                  <div>
                    <b className="text-foreground">{t("MarketAssetCard:webWallets")}</b>
                  </div>
                  <div>
                    <ExternalLinkButton
                      classnamecontents=""
                      variant="outline"
                      type="button"
                      text={"BTS.exchange"}
                      hyperlink={`https://bts.exchange/#/asset/${asset}`}
                    />
                    <ExternalLinkButton
                      classnamecontents="ml-2"
                      variant="outline"
                      type="button"
                      text={"XBTS.io"}
                      hyperlink={`https://ex.xbts.io/#/asset/${asset}`}
                    />
                  </div>
                </div>
              </DialogContent>
            </Dialog>

            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "gap-1.5 border text-foreground/75 hover:text-accent-foreground text-xs h-8",
                    typeAccent.border,
                    typeAccent.bg,
                    typeAccent.hoverBorder,
                    typeAccent.hoverBg,
                  )}
                >
                  <FileJson className={cn("h-3 w-3", typeAccent.iconColor)} />
                  {t("MarketAssetCard:json")}
                </Button>
              </DialogTrigger>
              <DialogContent
                className={cn(DIALOG_CLASS, "sm:max-w-[620px]")}
              >
                <DialogHeader>
                  <DialogTitle>{t("MarketAssetCard:jsonSummaryData", { asset })}</DialogTitle>
                  <DialogDescription className="text-muted-foreground/80">
                    {t("MarketAssetCard:jsonSummaryDataDescription", { asset })}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-1">
                  <div className="col-span-1">
                    <ScrollArea className="h-72 rounded-md border border-border bg-card/60 text-sm">
                      <pre className="text-xs text-foreground/80 p-3 font-mono">
                        {JSON.stringify(
                          { assetData, assetDetails, bitassetData },
                          null,
                          2,
                        )}
                      </pre>
                    </ScrollArea>
                    <Button
                      variant="outline"
                      className="mt-2 border-border bg-card/40 hover:border-[hsl(var(--accent-warning)/0.4)] hover:bg-[hsl(var(--accent-warning)/0.1)] text-foreground/80 hover:text-accent-foreground"
                      onClick={() => {
                        navigator.clipboard.writeText(
                          JSON.stringify(
                            { assetData, assetDetails, bitassetData },
                            null,
                            2,
                          ),
                        );
                      }}
                    >
                      <CircleCheck className="h-3.5 w-3.5 mr-1.5" />
                      {t("DeepLinkDialog:tabsContent.copyOperationJSON")}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Smartcoin Info Button */}
        {bitassetData ? (
          <div className="border-t border-border/40 px-4 py-3">
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  className={cn(
                    "w-full gap-1.5 border text-foreground/75 hover:text-accent-foreground text-xs h-8",
                    typeAccent.border,
                    typeAccent.bg,
                    typeAccent.hoverBorder,
                    typeAccent.hoverBg,
                  )}
                >
                  <Info className={cn("h-3 w-3", typeAccent.iconColor)} />
                  {t("MarketAssetCard:smartcoinInfoButton")}
                  <ChevronRight className={cn("h-3 w-3 ml-auto", typeAccent.iconColor)} />
                </Button>
              </DialogTrigger>
              <DialogContent
                className={cn(DIALOG_CLASS, "sm:max-w-[620px]")}
              >
                <DialogHeader>
                  <DialogTitle>{t("MarketAssetCard:additionalBitassetInfoTitle")}</DialogTitle>
                  <DialogDescription className="text-muted-foreground/80">
                    {t("MarketAssetCard:additionalBitassetInfoDescription")}
                  </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-1">
                  <div className="col-span-1">
                    {bitassetData && !bitassetData.is_prediction_market ? (
                      <>
                        <CardRow
                          title={t("MarketAssetCard:smartcoinID")}
                          button={bitassetData.id}
                          dialogtitle={t("MarketAssetCard:smartcoinIDInfo")}
                          dialogdescription={
                            <ul className="ml-2 list-disc [&>li]:mt-2">
                              <li>{t("MarketAssetCard:smartcoinIDDescription")}</li>
                            </ul>
                          }
                          tooltip={t("MarketAssetCard:moreAboutSmartcoinID")}
                        />

                        <CardRow
                          title={t("MarketAssetCard:feedQuantity")}
                          button={bitassetData.feeds.length}
                          dialogtitle={t("MarketAssetCard:feedQuantityInfo")}
                          dialogdescription={
                            <ul className="ml-2 list-disc [&>li]:mt-2">
                              <li>{t("MarketAssetCard:feedQuantityDescription1")}</li>
                              <li>{t("MarketAssetCard:feedQuantityDescription2")}</li>
                              <li>{t("MarketAssetCard:feedQuantityDescription3")}</li>
                            </ul>
                          }
                          tooltip={t("MarketAssetCard:moreAboutFeedQuantities")}
                        />

                        {bitassetData.options.force_settlement_delay_sec ? (
                          <CardRow
                            title={t("MarketAssetCard:forceSettlementDelay")}
                            button={<>{bitassetData.options.force_settlement_delay_sec / 60} mins</>}
                            dialogtitle={t("MarketAssetCard:forceSettlementDelayInfo")}
                            dialogdescription={
                              <ul className="ml-2 list-disc [&>li]:mt-2">
                                <li>{t("MarketAssetCard:forceSettlementDelayDescription")}</li>
                              </ul>
                            }
                            tooltip={t("MarketAssetCard:moreAboutForceSettlementDelays")}
                          />
                        ) : null}

                        <CardRow
                          title={t("MarketAssetCard:forceSettlementOffset")}
                          button={<>{bitassetData.options.force_settlement_offset_percent / 100}%</>}
                          dialogtitle={t("MarketAssetCard:forceSettlementOffsetInfo")}
                          dialogdescription={
                            <ul className="ml-2 list-disc [&>li]:mt-2">
                              <li>{t("MarketAssetCard:forceSettlementOffsetDescription")}</li>
                            </ul>
                          }
                          tooltip={t("MarketAssetCard:moreAboutForceSettlementOffset")}
                        />

                        <CardRow
                          title={t("MarketAssetCard:maxForceSettlementVolume")}
                          button={<>{bitassetData.options.maximum_force_settlement_volume / 100}%</>}
                          dialogtitle={t("MarketAssetCard:maxForceSettlementVolumeInfo")}
                          dialogdescription={
                            <ul className="ml-2 list-disc [&>li]:mt-2">
                              <li>{t("MarketAssetCard:maxForceSettlementVolumeDescription")}</li>
                            </ul>
                          }
                          tooltip={t("MarketAssetCard:moreAboutMaxForceSettlementVolume")}
                        />

                        {bitassetData.options.extensions.black_swan_response_method ? (
                          <CardRow
                            title={t("MarketAssetCard:globalSettlementResponseMethod")}
                            button={bitassetData.options.extensions.black_swan_response_method}
                            dialogtitle={t("MarketAssetCard:globalSettlementResponseMethodInfo")}
                            dialogdescription={
                              <ul className="ml-2 list-disc [&>li]:mt-2">
                                <li>{t("MarketAssetCard:globalSettlementResponseMethodDescription1")}</li>
                                <li>{t("MarketAssetCard:globalSettlementResponseMethodDescription2")}</li>
                              </ul>
                            }
                            tooltip={t("MarketAssetCard:moreAboutGlobalSettlementResponseMethods")}
                          />
                        ) : null}

                        {bitassetData.options.extensions.maintenance_collateral_ratio ? (
                          <CardRow
                            title={t("MarketAssetCard:maintenanceCollateralRatio")}
                            button={<>{bitassetData.options.extensions.maintenance_collateral_ratio / 10}%</>}
                            dialogtitle={t("MarketAssetCard:maintenanceCollateralRatioInfo")}
                            dialogdescription={
                              <ul className="ml-2 list-disc [&>li]:mt-2">
                                <li>{t("MarketAssetCard:maintenanceCollateralRatioDescription1")}</li>
                                <li>{t("MarketAssetCard:maintenanceCollateralRatioDescription2")}</li>
                                <li>{t("MarketAssetCard:maintenanceCollateralRatioDescription3")}</li>
                              </ul>
                            }
                            tooltip={t("MarketAssetCard:moreAboutMaintenanceCollateralRatio")}
                          />
                        ) : null}

                        {bitassetData.options.extensions.initial_collateral_ratio ? (
                          <CardRow
                            title={t("MarketAssetCard:initialCollateralRatio")}
                            button={<>{bitassetData.options.extensions.initial_collateral_ratio / 10}%</>}
                            dialogtitle={t("MarketAssetCard:initialCollateralRatioInfo")}
                            dialogdescription={
                              <ul className="ml-2 list-disc [&>li]:mt-2">
                                <li>{t("MarketAssetCard:initialCollateralRatioDescription1")}</li>
                                <li>{t("MarketAssetCard:initialCollateralRatioDescription2")}</li>
                              </ul>
                            }
                            tooltip={t("MarketAssetCard:moreAboutInitialCollateralRatio")}
                          />
                        ) : null}

                        {bitassetData.options.extensions.maximum_short_squeeze_ratio ? (
                          <CardRow
                            title={t("MarketAssetCard:maximumShortSqueezeRatio")}
                            button={<>{bitassetData.options.extensions.maximum_short_squeeze_ratio / 10}%</>}
                            dialogtitle={t("MarketAssetCard:maximumShortSqueezeRatioInfo")}
                            dialogdescription={
                              <ul className="ml-2 list-disc [&>li]:mt-2">
                                <li>{t("MarketAssetCard:maximumShortSqueezeRatioDescription")}</li>
                              </ul>
                            }
                            tooltip={t("MarketAssetCard:moreAboutMaximumShortSqueezeRatio")}
                          />
                        ) : null}
                      </>
                    ) : null}
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        ) : null}
      </div>
    </div>
  );
}
