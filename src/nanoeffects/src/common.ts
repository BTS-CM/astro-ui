import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainObject, Timestamp } from "@/types/chain";

/**
 * Shared low-level helpers for fetching objects from the BitShares chain.
 *
 * Used by the majority of nanoeffects that need to read on-chain objects
 * via the `get_objects` database API.
 *
 * @module common
 */

/** Open API connection returned by `Apis.instance()`. */
export type ChainApi = ReturnType<typeof Apis.instance>;

/**
 * One entry of the `chains` config. The testnet entry adds `testnet: true`,
 * so it is optional on the shared shape.
 */
export type ChainConfig = (typeof chains)[keyof typeof chains] & {
  testnet?: boolean;
};

/** `chains` keyed by chain name, for indexing with a runtime string. */
export type ChainConfigMap = Record<string, ChainConfig>;

/** A node entry from a chain config (`{ url }`; legacy configs used strings). */
export type ChainNode = { url: string } | string;

/**
 * `get_ticker` result for a market. Mirrors core's `market_ticker`
 * (`api_objects.hpp`): price-like fields are decimal strings of
 * `base/quote`, not amounts.
 */
export interface Ticker {
  time?: Timestamp;
  base: string;
  quote: string;
  latest: string;
  lowest_ask: string;
  lowest_ask_base_size?: string;
  lowest_ask_quote_size?: string;
  highest_bid: string;
  highest_bid_base_size?: string;
  highest_bid_quote_size?: string;
  percent_change: string;
  base_volume?: string;
  quote_volume?: string;
  mto_id?: string;
}

/** One row of a `get_order_book` result (core's `order`). */
export interface OrderBookRow {
  price: string;
  quote: string;
  base: string;
  id?: string;
  owner_id?: string;
  owner_name?: string;
  expiration?: Timestamp;
}

/** `get_order_book` result (core's `order_book`). */
export interface OrderBook {
  base: string;
  quote: string;
  bids: OrderBookRow[];
  asks: OrderBookRow[];
}

// @lat: [[data-layer#Shared query helpers]]
/**
 * Split an array into chunks of the given size.
 *
 * Used internally to batch `get_objects` calls so that no single request
 * exceeds the node's per-call object limit.
 *
 * @param arr   Input array to split.
 * @param size  Maximum chunk size (> 0).
 * @returns Array of chunks.
 * @private
 */
function _sliceIntoChunks<T>(arr: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    const chunk = arr.slice(i, i + size);
    chunks.push(chunk);
  }
  return chunks;
}

// @lat: [[data-layer#Shared query helpers]]
/**
 * Fetch an array of on-chain objects by their ids.
 *
 * Connects to a BitShares WebSocket node and retrieves objects via the
 * `get_objects` database API.  Objects are fetched in batches of 50
 * (mainnet) or 10 (testnet) to avoid exceeding per-call limits.
 *
 * Null objects (deleted or non-existent) are silently filtered out.
 *
 * The generic parameter describes the returned object shape:
 * `getObjects<Asset>(chain, ids)` yields `Asset[]`. It defaults to `any`
 * because this is the raw JSON-RPC boundary and most legacy callers rely on
 * dynamic field access; new callers should pass the precise object type.
 *
 * @param chain         Chain identifier (`"bitshares"` or
 *   `"bitshares_testnet"`).
 * @param object_ids    Array of object ids to fetch
 *   (e.g. `["2.0.0", "1.3.0"]`).
 * @param specificNode  Optional WebSocket node URL.
 *   Falls back to the first node in the chain's configured node list.
 * @param existingAPI   Optional pre-opened API connection.
 *   When provided the connection is reused and **not** closed afterwards.
 *   When omitted a fresh connection is opened and closed after the fetch.
 * @typeParam T  Object shape; defaults to `any` at the raw RPC boundary.
 * @returns Array of retrieved (non-null) objects.
 * @rejects If the WebSocket connection fails.
 */
async function getObjects<T extends ChainObject = any>(
  chain: string,
  object_ids: string[],
  specificNode?: string | null,
  existingAPI?: ChainApi
): Promise<T[]> {
  return new Promise<T[]>(async (resolve, reject) => {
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
            (error: Error) => {
              if (error) {
                console.log({ error });
              }
            }
          );
    } catch (error) {
      console.log({ error, node });
      return reject(error);
    }

    if (!object_ids || !object_ids.length) {
      if (!existingAPI) {
        try {
          currentAPI.close();
        } catch {
          // ignore close errors for empty fetches
        }
      }
      resolve([]);
      return;
    }

    const chunksOfInputs = _sliceIntoChunks(
      object_ids,
      chain === "bitshares" ? 50 : 10
    );

    let retrievedObjects: T[] = [];
    let chunkErrors: unknown[] = [];
    for (let i = 0; i < chunksOfInputs.length; i++) {
      const currentChunk = chunksOfInputs[i];
      let got_objects: (T | null)[] | null | undefined;
      try {
        got_objects = await currentAPI
          .db_api()
          .exec<(T | null)[]>("get_objects", [currentChunk, false]);
      } catch (error) {
        console.log({ error });
        chunkErrors.push(error);
        continue;
      }

      if (got_objects && got_objects.length) {
        retrievedObjects = retrievedObjects.concat(
          got_objects.filter((x): x is T => x !== null)
        );
      }
    }

    if (!existingAPI) {
      try {
        currentAPI.close();
      } catch {
        // ignore close errors
      }
    }

    // Every chunk failed: surface an error so callers can show a warning
    // instead of treating it as a successful empty result.
    // A `[null]` response (unknown/deleted object) still resolves to `[]`.
    if (!retrievedObjects.length && chunkErrors.length === chunksOfInputs.length && chunksOfInputs.length > 0) {
      reject(chunkErrors[chunkErrors.length - 1]);
      return;
    }

    resolve(retrievedObjects);
  });
}

export { getObjects };
