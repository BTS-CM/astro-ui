import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import MyTradeSummary from "../Summary/MyTradeSummary";

import { TrendingDown, TrendingUp, Inbox } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

import type { Asset, AssetAmount, Price } from "@/types/chain";

/** `fill_order` operation payload from the account history feed. */
interface FillOrderOperation {
  pays: AssetAmount;
  receives: AssetAmount;
  fill_price: Price;
  [key: string]: unknown;
}

/** One account-history entry wrapping a `fill_order`. */
interface AccountHistoryRow {
  op: [number, FillOrderOperation];
  block_time: string;
  [key: string]: unknown;
}

interface MyCompletedTradesProps {
  type: "buy" | "sell";
  usrHistory: AccountHistoryRow[] | null;
  marketHistoryInProgress: boolean;
  reset: () => void;
  assetAData: Asset;
  assetBData: Asset;
}

// @lat: [[ui-components#Market detail components]]
export default function MyCompletedTrades(properties: MyCompletedTradesProps) {
  const {
    type,
    usrHistory,
    marketHistoryInProgress,
    reset,
    assetAData,
    assetBData,
  } = properties;
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });

  const isBuy = type === "buy";
  const accent = isBuy
    ? {
        text: "text-[hsl(var(--accent-success-fg))]",
        textBright: "dark:text-[hsl(var(--accent-success-fg))] text-[hsl(var(--accent-success-fg))]",
        chip: "bg-[hsl(var(--accent-success)/0.1)] border-[hsl(var(--accent-success)/0.3)] text-[hsl(var(--accent-success-fg))]",
        border: "border-[hsl(var(--accent-success)/0.3)]",
        glow: "from-[hsl(var(--accent-success)/0.15)] via-[hsl(var(--accent-success)/0.03)] to-transparent",
      }
    : {
        text: "text-[hsl(var(--accent-danger-fg))]",
        textBright: "dark:text-[hsl(var(--accent-danger-fg))] text-[hsl(var(--accent-danger-fg))]",
        chip: "bg-[hsl(var(--accent-danger)/0.1)] border-[hsl(var(--accent-danger)/0.3)] text-[hsl(var(--accent-danger-fg))]",
        border: "border-[hsl(var(--accent-danger)/0.3)]",
        glow: "from-[hsl(var(--accent-danger)/0.15)] via-[hsl(var(--accent-danger)/0.03)] to-transparent",
      };

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border bg-card/60 backdrop-blur-xl",
        accent.border
      )}
    >
      <div
        className={cn(
          "pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b",
          accent.glow
        )}
      />
      <div className="relative">
        <div className="flex items-center gap-2.5 border-b border-border/60 px-4 py-3">
          <div
            className={cn(
              "flex h-8 w-8 items-center justify-center rounded-lg border",
              accent.chip
            )}
          >
            {isBuy ? (
              <TrendingUp className="h-4 w-4" />
            ) : (
              <TrendingDown className="h-4 w-4" />
            )}
          </div>
          <div>
            <h3 className={cn("text-sm font-semibold", accent.textBright)}>
              {isBuy
                ? t("MyCompletedTrades:recentlyCompletedBuyOrdersTitle")
                : t("MyCompletedTrades:recentlyCompletedSellOrdersTitle")}
            </h3>
            <p className="text-[11px] text-muted-foreground/70">
              {isBuy
                ? t("MyCompletedTrades:recentlyCompletedBuyOrdersDescription")
                : t("MyCompletedTrades:recentlyCompletedSellOrdersDescription")}
            </p>
          </div>
        </div>

        <div className="p-4 space-y-2">
          {marketHistoryInProgress ? (
            <div className="space-y-2">
              <Skeleton className="h-8 w-full bg-muted" />
              <Skeleton className="h-8 w-full bg-muted" />
              <Skeleton className="h-8 w-full bg-muted" />
            </div>
          ) : null}
          {(!usrHistory || !usrHistory.length) && !marketHistoryInProgress ? (
            <div className="flex flex-col items-center justify-center gap-2 py-6 text-muted-foreground">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-border bg-accent/20">
                <Inbox className="h-5 w-5" />
              </div>
              <p className="text-xs">
                {isBuy
                  ? t("MyCompletedTrades:noRecentlyCompletedPurchases")
                  : t("MyCompletedTrades:noRecentlyCompletedSales")}
              </p>
            </div>
          ) : null}
          {usrHistory && usrHistory.length ? (
            <MyTradeSummary
              type={type}
              usrHistory={usrHistory}
              assetAData={assetAData}
              assetBData={assetBData}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
