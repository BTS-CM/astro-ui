import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainApi, ChainConfigMap, OrderBook } from "./src/common";

// @lat: [[data-layer#Market and DEX data]]
function getMarketOrderBook(
  chain: string,
  base: string,
  quote: string,
  limit?: number | null,
  specificNode?: string | null
): Promise<OrderBook> {
  return new Promise<OrderBook>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI: ChainApi;
    try {
      currentAPI = await Apis.instance(
        node,
        true,
        4000,
        { enableDatabase: true },
        (error: Error) => console.log({ error })
      );
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    let orderBook: OrderBook | undefined;
    try {
      orderBook = await currentAPI
        .db_api()
        .exec<OrderBook>("get_order_book", [base, quote, limit]);
    } catch (error) {
      console.log({ error });
    }

    try {
      await currentAPI.close();
    } catch (error) {
      console.log({ error });
    }

    if (!orderBook) {
      return reject(new Error("Couldn't retrieve orderbook"));
    }

    resolve(orderBook);
  });
}

const [createMarketOrderStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const quote = args[1] as string;
    const base = args[2] as string;
    const limit = args[3] as number;

    let specificNode = args[4] ? (args[4] as string) : null;

    let response: OrderBook | undefined;
    try {
      response = await getMarketOrderBook(
        chain,
        base,
        quote,
        limit,
        specificNode
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch market order book`);
      return;
    }

    return response;
  },
});

export { createMarketOrderStore, getMarketOrderBook };
