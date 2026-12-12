import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import type { BtsApi } from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainKey } from "@/config/chains";
import type { CreditDeal } from "@/types/chain";

const MAXIMUM_DEALS = 1000;
const BTS_LIMIT = 50;
const TEST_LIMIT = 10;

const MAX_BTS_ITERATIONS = MAXIMUM_DEALS / BTS_LIMIT;
const MAX_TEST_ITERATIONS = MAXIMUM_DEALS / TEST_LIMIT;

// @lat: [[data-layer#DeFi data]]
function fetchLenderDeals(
  chain: string,
  account_name_or_id: string,
  specificNode?: string | null,
  existingAPI?: BtsApi | null
): Promise<CreditDeal[]> {
  return new Promise<CreditDeal[]>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : chains[chain as ChainKey]!.nodeList[0]!.url;

    let currentAPI: BtsApi;
    try {
      currentAPI = existingAPI
        ? existingAPI
        : await Apis.instance(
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

    const iterations =
      chain === "bitshares" ? MAX_BTS_ITERATIONS : MAX_TEST_ITERATIONS;
    const limit = chain === "bitshares" ? BTS_LIMIT : TEST_LIMIT;

    let lenderDeals: CreditDeal[] = [];
    try {
      lenderDeals = await currentAPI
        .db_api()
        .exec<CreditDeal[]>("get_credit_deals_by_offer_owner", [account_name_or_id, limit]);
    } catch (error) {
      console.log({ error });
      if (!existingAPI) {
        currentAPI.close();
      }
      reject(error);
      return;
    }

    if (!lenderDeals || !lenderDeals.length) {
      currentAPI.close();
      return resolve([]);
    }

    if (lenderDeals.length === limit) {
      for (let i = 1; i < iterations; i++) {
        let nextPage: CreditDeal[] | undefined;
        try {
          // The DB API treats the start id as inclusive, so start one higher
          // than the last fetched id to avoid duplicating the boundary row.
          let startId = lenderDeals[lenderDeals.length - 1]!.id;
          try {
            const parts = startId.split(".");
            const lastNum = parseInt(parts[parts.length - 1]!, 10);
            if (!isNaN(lastNum)) {
              parts[parts.length - 1] = String(lastNum + 1);
              startId = parts.join(".");
            }
          } catch (e) {
            // fall back to the original id (existing behavior)
          }

          nextPage = await currentAPI
            .db_api()
            .exec<CreditDeal[]>("get_credit_deals_by_offer_owner", [
              account_name_or_id,
              limit,
              startId,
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
          lenderDeals = [...lenderDeals, ...nextPage];
          if (nextPage.length < limit) {
            break;
          }
        } else {
          break;
        }
      }
    }

    // Defense in depth: drop any duplicate ids from inclusive-cursor overlap.
    lenderDeals = [
      ...new Map(lenderDeals.map((deal): [string, CreditDeal] => [deal.id, deal])).values(),
    ];

    if (!existingAPI) {
      currentAPI.close();
    }

    return resolve(lenderDeals);
  });
}

/**
 * Fetches the lender's credit deals (lendings)
 */
const [createLenderDealsStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const account_id = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;

    let response: CreditDeal[] | undefined;
    try {
      response = await fetchLenderDeals(chain, account_id, specificNode);
    } catch (error) {
      console.log({ error });
      return [];
    }

    if (!response) {
      console.log(`Failed to fetch lending account's credit deals`);
      return [];
    }

    return response;
  },
});

export { createLenderDealsStore, fetchLenderDeals };
