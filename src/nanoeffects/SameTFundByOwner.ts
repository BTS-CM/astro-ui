import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { SameTFund } from "./SameTFunds";

const MAXIMUM_CREDIT_OFFERS = 1000;
const BTS_LIMIT = 50;
const TEST_LIMIT = 10;

const MAX_BTS_ITERATIONS = MAXIMUM_CREDIT_OFFERS / BTS_LIMIT;
const MAX_TEST_ITERATIONS = MAXIMUM_CREDIT_OFFERS / TEST_LIMIT;

// @lat: [[data-layer#DeFi data]]
// Retrieve sametfunds by their owner from the blockchain
function getSameTFundsByOwner(
  chain: string,
  account_name_or_id: string,
  specificNode?: string | null
) {
  return new Promise<SameTFund[]>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : chains[chain as keyof typeof chains].nodeList[0]!.url;

    let currentAPI;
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

    let limit = chain === "bitshares" ? BTS_LIMIT : TEST_LIMIT;
    const maxIterations =
      chain === "bitshares" ? MAX_BTS_ITERATIONS : MAX_TEST_ITERATIONS;
    let allSameTFunds: SameTFund[] = [];

    let firstPageOffers: SameTFund[];
    try {
      firstPageOffers = await currentAPI
        .db_api()
        .exec<SameTFund[]>("get_samet_funds_by_owner", [account_name_or_id, limit]);
    } catch (error) {
      console.log({ error });
      reject(error);
      return;
    }

    if (firstPageOffers && firstPageOffers.length) {
      allSameTFunds.push(...firstPageOffers);

      if (firstPageOffers.length === limit) {
        // The DB API treats the start id as inclusive, so start one higher
        // than the last fetched id to avoid duplicating the boundary row.
        const bumpId = (id: string) => {
          try {
            const parts = id.split(".");
            const lastNum = parseInt(parts[parts.length - 1]!, 10);
            if (!isNaN(lastNum)) {
              parts[parts.length - 1] = String(lastNum + 1);
              return parts.join(".");
            }
          } catch (e) {
            // fall through to the original id
          }
          return id;
        };

        let start_id = bumpId(
          firstPageOffers[firstPageOffers.length - 1]!.id
        );

        for (let i = 1; i < maxIterations; i++) {
          let options = [account_name_or_id, limit, start_id];
          let pageOffers: SameTFund[];
          try {
            pageOffers = await currentAPI
              .db_api()
              .exec<SameTFund[]>("get_samet_funds_by_owner", options);
          } catch (error) {
            console.log({ error });
            reject(error);
            return;
          }
          if (!pageOffers || !pageOffers.length) {
            break;
          }
          allSameTFunds.push(...pageOffers);
          if (pageOffers.length < limit) {
            break;
          }
          start_id = bumpId(pageOffers[pageOffers.length - 1]!.id);
        }
      }
    }

    // Defense in depth: drop any duplicate ids from inclusive-cursor overlap.
    allSameTFunds = [
      ...new Map(
        allSameTFunds.map((fund): [string, SameTFund] => [fund.id, fund])
      ).values(),
    ];

    currentAPI.close();
    resolve(allSameTFunds);
  });
}

const [createSameTFundByOwnerStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const account_name_or_id = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;

    let response: SameTFund[] | undefined;
    try {
      response = await getSameTFundsByOwner(
        chain,
        account_name_or_id,
        specificNode
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch account's sametfunds...`);
      return;
    }

    return response;
  },
});

export { createSameTFundByOwnerStore, getSameTFundsByOwner };
