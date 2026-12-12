import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { AssetAmount, LimitOrder } from "@/types/chain";
import type { ChainApi, ChainConfigMap, Ticker } from "./src/common";

/** One row of `get_trade_history` (core's `market_trade`). */
export interface MarketTradeRow {
  sequence: number;
  date: string;
  price: string;
  amount: string;
  value: string;
  type: string;
  side1_account_id?: string;
  side2_account_id?: string;
}

/** A `fill_order` operation-history entry (`get_account_history_operations`). */
export interface AccountOperationRow {
  op: [number, { pays: AssetAmount; receives: AssetAmount }];
  [key: string]: unknown;
}

/** `[accountId, { limit_orders }]` tuple from `get_full_accounts`. */
type FullAccountTuple = [string, { limit_orders?: LimitOrder[] }];

/** Reshaped payload of {@link getMarketTradeHistory}. */
export interface MarketTradeHistoryResult {
  balances: AssetAmount[];
  marketHistory: Array<Pick<MarketTradeRow, "date" | "price" | "amount" | "value" | "type">>;
  accountLimitOrders: Array<Pick<LimitOrder, "id" | "expiration" | "for_sale" | "sell_price">>;
  usrTrades: AccountOperationRow[];
  ticker: Ticker;
}

// @lat: [[data-layer#Market and DEX data]]
function getTicker(
  chain: string,
  base: string,
  quote: string,
  specificNode?: string | null
): Promise<Ticker> {
  return new Promise<Ticker>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI: ChainApi;
    try {
      currentAPI = await Apis.instance(
        node,
        true,
        4000,
        { enableDatabase: true, enableHistory: true },
        (error: Error) => console.log({ error })
      );
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    try {
      const _ticker = await currentAPI
        .db_api()
        .exec<Ticker>("get_ticker", [base, quote]);
      resolve(_ticker);
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
    } finally {
      try {
        currentAPI.close();
      } catch (error) {
        console.log({ error });
      }
    }
  });
}

// @lat: [[data-layer#Market and DEX data]]
function getMultipleTickers(
  chain: string,
  tradingPairs: string[],
  specificNode?: string | null
): Promise<Record<string, Ticker>> {
  return new Promise<Record<string, Ticker>>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI: ChainApi;
    try {
      currentAPI = await Apis.instance(
        node,
        true,
        4000,
        { enableDatabase: true, enableHistory: true },
        (error: Error) => console.log({ error })
      );
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    let marketTickers: Record<string, Ticker> = {};
    for (let i = 0; i < tradingPairs.length; i++) {
      const pair = tradingPairs[i]!;
      let _result!: Ticker;
      try {
        _result = await currentAPI
          .db_api()
          .exec<Ticker>("get_ticker", [pair.split("_")[0]!, pair.split("_")[1]!]);
      } catch (error) {
        console.log({ error });
        currentAPI.close();
        reject(error);
        return;
      }

      marketTickers[pair] = _result;
    }

    currentAPI.close();
    return resolve(marketTickers);
  });
}

// @lat: [[data-layer#Market and DEX data]]
function getMarketTradeHistory(
  chain: string,
  base: string,
  quote: string,
  accountID: string,
  specificNode?: string | null
): Promise<MarketTradeHistoryResult> {
  return new Promise<MarketTradeHistoryResult>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI: ChainApi;
    try {
      currentAPI = await Apis.instance(
        node,
        true,
        4000,
        { enableDatabase: true, enableHistory: true },
        (error: Error) => console.log({ error })
      );
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    const now = new Date().toISOString().slice(0, 19);
    const oneMonthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 19);

    try {
      const [balances, marketHistory, fullAccount, usrTrades, ticker] =
        await Promise.all([
          currentAPI
            .db_api()
            .exec<AssetAmount[]>("get_account_balances", [accountID, [base, quote]]),
          currentAPI
            .db_api()
            .exec<MarketTradeRow[]>("get_trade_history", [base, quote, now, oneMonthAgo, 50]),
          currentAPI.db_api().exec<FullAccountTuple[]>("get_full_accounts", [[accountID], false]),
          currentAPI
            .history_api()
            .exec<AccountOperationRow[]>("get_account_history_operations", [
              accountID,
              4,
              "1.11.0",
              "1.11.0",
              50,
            ]),
          currentAPI.db_api().exec<Ticker>("get_ticker", [base, quote]),
        ]);

      const accountLimitOrders = fullAccount[0]![1].limit_orders;

      const result = {
        balances: balances ?? [], // qty held quote & base assets
        marketHistory:
          marketHistory && marketHistory.length
            ? marketHistory.map((x) => {
                return {
                  date: x.date,
                  price: x.price,
                  amount: x.amount,
                  value: x.value,
                  type: x.type,
                };
              })
            : [],
        accountLimitOrders:
          accountLimitOrders && accountLimitOrders.length
            ? accountLimitOrders
                .filter((x) => {
                  if (
                    [base, quote].includes(x.sell_price.base.asset_id) &&
                    [base, quote].includes(x.sell_price.quote.asset_id)
                  ) {
                    return true;
                  }
                })
                .map((x) => {
                  return {
                    id: x.id,
                    expiration: x.expiration,
                    for_sale: x.for_sale,
                    sell_price: x.sell_price,
                  };
                })
            : [],
        usrTrades:
          usrTrades && usrTrades.length
            ? usrTrades.filter((x) => {
                const payAsset = x.op[1].pays.asset_id;
                const receiveAsset = x.op[1].receives.asset_id;
                if (
                  [payAsset, receiveAsset].includes(base) &&
                  [payAsset, receiveAsset].includes(quote)
                ) {
                  return true;
                }
                return false;
              })
            : [],
        ticker: ticker ?? {},
      };
      resolve(result);
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
    } finally {
      try {
        currentAPI.close();
      } catch (error) {
        console.log({ error });
      }
    }
  });
}

const [createTickerStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const quote = args[1] as string;
    const base = args[2] as string;

    let specificNode = args[3] ? (args[3] as string) : null;

    let response;
    try {
      response = await getTicker(chain, base, quote, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch ticker`);
      return;
    }

    return response;
  },
});

const [createMultipleTickerStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const pairs = JSON.parse(args[1] as string);

    let specificNode = args[2] ? (args[2] as string) : null;

    let response;
    try {
      response = await getMultipleTickers(chain, pairs, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch multiple tickers`);
      return;
    }

    return response;
  },
});

const [createMarketTradeHistoryStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const quote = args[1] as string;
    const base = args[2] as string;
    const id = args[3] as string;

    let specificNode = args[4] ? (args[4] as string) : null;

    let response;
    try {
      response = await getMarketTradeHistory(
        chain,
        base,
        quote,
        id,
        specificNode
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch market trade history`);
      return;
    }

    return response;
  },
});

export {
  createMarketTradeHistoryStore,
  getMarketTradeHistory,
  createTickerStore,
  createMultipleTickerStore,
  getTicker,
  getMultipleTickers,
};
