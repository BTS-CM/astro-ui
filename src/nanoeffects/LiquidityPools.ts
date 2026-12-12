import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { LiquidityPool } from "@/types/chain";
import type { ChainApi, ChainConfigMap, Ticker } from "./src/common";

const MAXIMUM_DEALS = 1000;
const BTS_LIMIT = 50;
const TEST_LIMIT = 10;

const MAX_BTS_ITERATIONS = MAXIMUM_DEALS / BTS_LIMIT;
const MAX_TEST_ITERATIONS = MAXIMUM_DEALS / TEST_LIMIT;
// @lat: [[data-layer#Liquidity pool data]]
function fetchLiquidityPools(
  chain: string,
  specificNode?: string | null,
  existingAPI?: ChainApi,
): Promise<LiquidityPool[]> {
  return new Promise<LiquidityPool[]>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI: ChainApi;
    try {
      currentAPI = existingAPI
        ? existingAPI
        : await Apis.instance(
            node,
            true,
            4000,
            { enableDatabase: true },
            (error: Error) => console.log({ error }),
          );
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    const iterations =
      chain === "bitshares" ? MAX_BTS_ITERATIONS : MAX_TEST_ITERATIONS;
    const limit = chain === "bitshares" ? BTS_LIMIT : TEST_LIMIT;

    let pools: LiquidityPool[] = [];
    try {
      pools = await currentAPI
        .db_api()
        .exec<LiquidityPool[]>("list_liquidity_pools", [limit, "1.19.0", true]);
    } catch (error) {
      console.log({ error });
      if (!existingAPI) {
        currentAPI.close();
      }
      reject(error);
      return;
    }

    if (!pools || !pools.length) {
      reject(new Error("No pools found"));
      return;
    }

    if (pools.length === limit) {
      for (let i = 1; i < iterations; i++) {
        let nextPage: LiquidityPool[] | undefined;
        try {
          // Compute a start id that is one higher than the last fetched id's numeric suffix.
          // The DB API treats the start id as inclusive, so passing the last id returns it again.
          let startId = pools[pools.length - 1]!.id;
          try {
            const parts = startId.split(".");
            const lastNum = parseInt(parts[parts.length - 1]!, 10);
            if (!isNaN(lastNum)) {
              parts[parts.length - 1] = String(lastNum + 1);
              startId = parts.join(".");
            }
          } catch (e) {
            // if anything goes wrong, fall back to the original id (existing behavior)
          }

          nextPage = await currentAPI
            .db_api()
            .exec<LiquidityPool[]>("list_liquidity_pools", [limit, startId, true]);
        } catch (error) {
          console.log({ error });
          if (!existingAPI) {
            currentAPI.close();
          }
          reject(error);
          return;
        }

        if (nextPage && nextPage.length) {
          pools = [...pools, ...nextPage];
          if (nextPage.length < limit) {
            break;
          }
        } else {
          break;
        }
      }
    }

    if (!existingAPI) {
      currentAPI.close();
    }

    return resolve(pools);
  });
}

// @lat: [[data-layer#Liquidity pool data]]
function fetchLPTradingVolume(
  chain: string,
  pools: string[],
  specificNode?: string | null,
  existingAPI?: ChainApi,
): Promise<Record<string, Ticker | 0>> {
  return new Promise<Record<string, Ticker | 0>>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI: ChainApi;
    try {
      currentAPI = existingAPI
        ? existingAPI
        : await Apis.instance(
            node,
            true,
            4000,
            { enableDatabase: true },
            (error: Error) => console.log({ error }),
          );
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    let results: Array<Record<string, Ticker | 0>>;
    try {
      results = await Promise.all(
        pools.map(async (pool) => {
          const _poolID = pool.split("_")[0]!;
          const _base = pool.split("_")[1];
          const _quote = pool.split("_")[2];

          let _output: Record<string, Ticker | 0> = {};

          let _res: Ticker | undefined;
          try {
            _res = await currentAPI
              .db_api()
              .exec<Ticker>("get_ticker", [_base, _quote]);
          } catch (error) {
            console.log({ error });
          }

          _output[_poolID] = _res ? _res : 0;

          return _output;
        }),
      );
    } catch (error) {
      console.log({ error });
      if (!existingAPI) {
        currentAPI.close();
      }
      reject(error);
      return;
    } finally {
      if (!existingAPI) {
        try {
          currentAPI.close();
        } catch (error) {
          console.log({ error });
        }
      }
    }

    let finalResult = results.reduce((acc, curr) => {
      return { ...acc, ...curr };
    }, {} as Record<string, Ticker | 0>);

    return resolve(finalResult);
  });
}

/**
 * Fetches every liquidity pool
 */
const [createEveryLiquidityPoolStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    let specificNode = args[1] ? (args[1] as string) : null;

    let response;
    try {
      response = await fetchLiquidityPools(chain, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch liquidity pools`);
      return;
    }

    return response;
  },
});

const [createLPTradingVolumeStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    let pools = JSON.parse(args[1] as string);
    let specificNode = args[2] ? (args[2] as string) : null;

    let response;
    try {
      response = await fetchLPTradingVolume(chain, pools, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch LP trading volume`);
      return;
    }

    return response;
  },
});

export {
  createEveryLiquidityPoolStore,
  fetchLiquidityPools,
  createLPTradingVolumeStore,
  fetchLPTradingVolume,
};
