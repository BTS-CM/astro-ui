import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { Account, CreditOffer } from "@/types/chain";
import { getObjects } from "./src/common";
import type { ChainApi, ChainConfigMap } from "./src/common";

// @lat: [[data-layer#DeFi data]]
// Retrieve all active credit offers from the blockchain
function getCreditOffers(
  chain: string,
  specificNode?: string | null
): Promise<(CreditOffer & { owner_name: string })[]> {
  return new Promise<(CreditOffer & { owner_name: string })[]>(async (resolve, reject) => {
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

    let latestObjectID;
    try {
      latestObjectID = await currentAPI
        .db_api()
        .exec<string>("get_next_object_id", [1, 21, false]);
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
      return;
    }

    const latestObjectIDNumber = parseInt(latestObjectID.split(".")[2]!, 10);

    const objectIds = Array.from(
      { length: latestObjectIDNumber },
      (_, i) => `1.21.${i}`
    );

    let allOffers: CreditOffer[];
    try {
      allOffers = (await getObjects<CreditOffer>(
        chain,
        objectIds,
        node,
        currentAPI
      ));
    } catch (error) {
      console.log(error);
      currentAPI.close();
      reject(error);
      return;
    }

    if (!allOffers || !allOffers.length) {
      currentAPI.close();
      resolve([]);
      return;
    }

    let fetchedAccounts: Account[];
    try {
      fetchedAccounts = (await getObjects<Account>(
        chain,
        [...new Set(allOffers.map((x) => x.owner_account))],
        node,
        currentAPI
      ));
    } catch (error) {
      console.log(error);
      currentAPI.close();
      reject(error);
      return;
    }

    const data = allOffers.map((offer) => {
      const account = fetchedAccounts.find(
        (account) => account.id === offer.owner_account
      );

      return {
        ...offer,
        owner_name: account ? account.name : "Unknown",
      };
    });

    currentAPI.close();
    resolve(data);
  });
}

const [createCreditOfferStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    let specificNode = args[1] ? (args[1] as string) : null;

    let response;
    try {
      response = await getCreditOffers(chain, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch max object id`);
      return;
    }

    return response;
  },
});

export { createCreditOfferStore, getCreditOffers };
