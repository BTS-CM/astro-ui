import React, { useState, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { Button } from "@/components/ui/button";

import MarketTradeContents from "./Contents/MarketTradeContents";
import MyOpenOrders from "./Contents/MyOpenOrders";
import MyCompletedTrades from "./Contents/MyCompletedTrades";

import type { Asset, AssetAmount, LimitOrder, Price } from "@/types/chain";

/**
 * A `LimitOrder` as consumed by the market summaries: the node encodes
 * 64-bit amounts as strings, but every value here is used numerically.
 */
interface MarketOrderRow extends LimitOrder {
  for_sale: number;
  sell_price: {
    base: { amount: number; asset_id: string };
    quote: { amount: number; asset_id: string };
  };
}

/** One `get_trade_history` row (core's `market_trade`), as reshaped by the data layer. */
interface MarketTradeRow {
  date: string;
  price: string;
  amount: string;
  value: string;
  type: string;
}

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

/** Session user as stored in `$currentUser`. */
interface MarketUser {
  username: string;
  id: string;
  chain: string;
  referrer: string;
}

interface MarketSummaryTabsProps {
  activeLimitCard: string;
  assetAData: Asset;
  assetBData: Asset;
  usr: MarketUser;
  marketItr: number;
  setMarketItr: React.Dispatch<React.SetStateAction<number>>;
  usrLimitOrders: MarketOrderRow[] | null;
  usrHistory: AccountHistoryRow[] | null;
  publicMarketHistory: MarketTradeRow[] | null;
  _resetMarketData: () => void;
}

// @lat: [[ui-components#Market detail components]]
export default function MarketSummaryTabs(properties: MarketSummaryTabsProps) {
  const {
    activeLimitCard,
    assetAData,
    assetBData,
    usr,
    marketItr,
    setMarketItr,
    usrLimitOrders,
    usrHistory,
    publicMarketHistory,
    _resetMarketData,
  } = properties;
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });

  const [marketHistoryInProgress, setMarketHistoryInProgress] = useState(false);
  useEffect(() => {
    if (publicMarketHistory) {
      setMarketHistoryInProgress(false);
    }
  }, [publicMarketHistory]);

  return (
    <>
      <div className="grid grid-cols-1 mt-5 gap-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <MarketTradeContents
            type="buy"
            publicMarketHistory={publicMarketHistory}
            marketHistoryInProgress={marketHistoryInProgress}
            reset={() => {
              _resetMarketData();
              setMarketHistoryInProgress(true);
              setMarketItr(marketItr + 1);
            }}
            assetAData={assetAData}
            assetBData={assetBData}
          />
          <MarketTradeContents
            type="sell"
            publicMarketHistory={publicMarketHistory}
            marketHistoryInProgress={marketHistoryInProgress}
            reset={() => {
              _resetMarketData();
              setMarketHistoryInProgress(true);
              setMarketItr(marketItr + 1);
            }}
            assetAData={assetAData}
            assetBData={assetBData}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <MyOpenOrders
            type="buy"
            assetAData={assetAData}
            assetBData={assetBData}
            usrLimitOrders={usrLimitOrders}
            usrHistory={usrHistory}
            marketHistoryInProgress={marketHistoryInProgress}
            reset={() => {
              _resetMarketData();
              setMarketHistoryInProgress(true);
              setMarketItr(marketItr + 1);
            }}
          />

          <MyOpenOrders
            type="sell"
            assetAData={assetAData}
            assetBData={assetBData}
            usrLimitOrders={usrLimitOrders}
            usrHistory={usrHistory}
            marketHistoryInProgress={marketHistoryInProgress}
            reset={() => {
              _resetMarketData();
              setMarketHistoryInProgress(true);
              setMarketItr(marketItr + 1);
            }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <MyCompletedTrades
            type="buy"
            assetAData={assetAData}
            assetBData={assetBData}
            usrHistory={usrHistory}
            marketHistoryInProgress={marketHistoryInProgress}
            reset={() => {
              _resetMarketData();
              setMarketHistoryInProgress(true);
              setMarketItr(marketItr + 1);
            }}
          />
          <MyCompletedTrades
            type="sell"
            assetAData={assetAData}
            assetBData={assetBData}
            usrHistory={usrHistory}
            marketHistoryInProgress={marketHistoryInProgress}
            reset={() => {
              _resetMarketData();
              setMarketHistoryInProgress(true);
              setMarketItr(marketItr + 1);
            }}
          />
        </div>
      </div>
    </>
  );
}
