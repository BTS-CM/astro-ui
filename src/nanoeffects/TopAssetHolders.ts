import { nanoquery } from "@nanostores/query";
import { esSearch } from "@/nanoeffects/src/esquery.ts";
import type { Int64 } from "@/types/chain";

/** One Elasticsearch hit from the balances index. */
interface BalanceHit {
  _source?: {
    owner_?: string;
    balance?: Int64;
  };
}

/** Subset of the Elasticsearch response used here. */
interface EsBalanceResponse {
  hits?: {
    hits?: BalanceHit[];
  };
}

/** One ranked holder of an asset. */
export interface TopAssetHolder {
  id: string;
  balance: number;
}

/**
 * Top holders of a given asset, ranked by on-chain balance.
 *
 * Mirrors the explorer's `getAssetHolders` pattern: queries the
 * `objects-balance` Elasticsearch index, filters by `asset_type`, and
 * sorts by `balance` descending.  The results are suitable for seeding
 * an airdrop candidate pool weighted by asset holdings.
 *
 * @module TopAssetHolders
 */

const ES_BALANCES_INDEX = "objects-balance";

// @lat: [[data-layer#Asset data]]
/**
 * Fetch the top holders of a specific asset from the Elasticsearch
 * balances index.
 *
 * @param {string}  assetId  The asset id to query (e.g. `"1.3.0"` for the
 *   core asset).
 * @param {number}  [limit=20]  Maximum number of holders to return.
 * @returns {Promise<Array<{id: string, balance: number}>>}
 *   Array of `{ id, balance }` objects sorted by balance descending.
 *   Empty array on error or if `assetId` is falsy.
 */
async function getTopAssetHolders(
  assetId: string,
  limit: number = 20
): Promise<TopAssetHolder[]> {
  if (!assetId) return [];
  const body = {
    query: {
      bool: { must: [{ match: { asset_type: { query: assetId } } }] },
    },
    track_total_hits: false,
    size: limit,
    sort: [{ balance: { order: "desc" } }],
  };
  const json: EsBalanceResponse = await esSearch(ES_BALANCES_INDEX, body);
  const hits = json?.hits?.hits;
  if (!Array.isArray(hits)) return [];
  return hits
    .map((h) => ({
      id: h._source?.owner_ ?? "",
      balance: Number(h._source?.balance ?? 0),
    }))
    .filter((x) => x.id);
}

/**
 * Nanoquery store that fetches top asset holders.
 *
 * Wraps {@link getTopAssetHolders} for use with `@nanostores/query`.
 * The store keys are `[assetId, limit?]`.
 *
 * @example
 * ```ts
 * const store = createTopAssetHoldersStore("1.3.0", 50);
 * // store.value = [{ id: "1.2.3", balance: 1000000 }, ...]
 * ```
 */
const [createTopAssetHoldersStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const assetId = args[0] as string;
    const limit = (args[1] as number) ?? 20;
    try {
      return await getTopAssetHolders(assetId, limit);
    } catch (error) {
      console.log({ error });
      return [];
    }
  },
});

export { createTopAssetHoldersStore, getTopAssetHolders };
