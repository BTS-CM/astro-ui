import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { Asset } from "@/types/chain";
import type { BtsApi } from "@/bts/ws/ApiInstances";
import type { ChainKey } from "@/config/chains";

const MAXIMUM_ISSUED_ASSETS = 1000; // Arbitrary number..
const BTS_LIMIT = 50;
const TEST_LIMIT = 10;

const MAX_BTS_ITERATIONS = MAXIMUM_ISSUED_ASSETS / BTS_LIMIT;
const MAX_TEST_ITERATIONS = MAXIMUM_ISSUED_ASSETS / TEST_LIMIT;

// @lat: [[data-layer#Asset data]]
async function fetchingIssuedAssets(
  chain: string,
  accountID: string,
  specificNode?: string | null,
  existingAPI?: BtsApi | null
): Promise<Asset[]> {
  return new Promise<Asset[]>(async (resolve, reject) => {
    const node = specificNode
      ? specificNode
      : chains[chain as ChainKey].nodeList[0]!.url;
    const maximumQuerySize = chain === "bitshares" ? BTS_LIMIT : TEST_LIMIT;
    const maximumIterations =
      chain === "bitshares" ? MAX_BTS_ITERATIONS : MAX_TEST_ITERATIONS;

    let currentAPI: BtsApi;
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
      console.log({ error });
      return;
    }

    let issuedAssets: Asset[] = [];
    try {
      issuedAssets = await currentAPI
        .db_api()
        .exec<Asset[]>("get_assets_by_issuer", [accountID, "1.3.0", maximumQuerySize]);
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      return;
    }

    if (!issuedAssets) {
      console.log(`Failed to fetch issued assets`);
      currentAPI.close();
      return [];
    }

    if (issuedAssets.length === maximumQuerySize) {
      for (let i = 1; i < maximumIterations; i++) {
        let nextPage: Asset[] | undefined;
        try {
          // Compute a start id one higher than the last fetched id's numeric suffix.
          // The DB API treats the start id as inclusive, so passing the last id
          // would return it again and duplicate a row at every page boundary.
          let startId = issuedAssets[issuedAssets.length - 1]!.id;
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
            .exec<Asset[]>("get_assets_by_issuer", [
              accountID,
              startId,
              maximumQuerySize,
            ]);
        } catch (error) {
          console.log({ error });
          if (!existingAPI) {
            currentAPI.close();
          }
          reject(error);
          return;
        }

        if (nextPage && nextPage.length) {
          issuedAssets = [...issuedAssets, ...nextPage];
          if (nextPage.length < maximumQuerySize) {
            break;
          }
        } else {
          break;
        }
      }
    }

    // Defense in depth: drop any duplicate ids (e.g. from inclusive-cursor
    // overlap) so the UI never renders the same asset twice.
    issuedAssets = [
      ...new Map(issuedAssets.map((asset): [string, Asset] => [asset.id, asset])).values(),
    ];

    if (!existingAPI) {
      currentAPI.close();
    }

    return resolve(issuedAssets);
  });
}

const [createIssuedAssetsStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const userID = args[1] as string;
    const specificNode = args[2] ? (args[2] as string) : null;

    let response: Asset[] | undefined;
    try {
      response = await fetchingIssuedAssets(chain, userID, specificNode);
    } catch (error) {
      console.log({ error });
      return [];
    }

    return response;
  },
});

export { createIssuedAssetsStore };
