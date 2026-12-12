import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import type { BtsApi } from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainKey } from "@/config/chains";
import type { AssetAmount, ObjectId } from "@/types/chain";

/**
 * `get_account_balances` row. The node serializes 64-bit `share_type`
 * amounts as decimal strings over JSON-RPC, so `amount` is narrowed to
 * `string` here; the shared [[src/types/chain.ts#AssetAmount]] keeps the
 * wider `Int64` for callers that tolerate numbers too.
 */
export interface AccountBalanceAmount extends Omit<AssetAmount, "amount"> {
  amount: string;
}

/** One account's core-asset balance entry. */
export interface UserCoreBalance {
  id: ObjectId;
  balance: AccountBalanceAmount[];
}

// @lat: [[data-layer#Account and user data]]
//Fetch account balances
async function getAccountBalances(
  chain: string,
  accountID: string,
  specificNode?: string | null,
  existingAPI?: BtsApi | null,
  specificAssets?: string[] | null
): Promise<AccountBalanceAmount[]> {
  return new Promise<AccountBalanceAmount[]>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : chains[chain as ChainKey].nodeList[0]!.url;

    let currentAPI: BtsApi | undefined;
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

    let balances: AccountBalanceAmount[] | undefined;
    try {
      balances = await currentAPI
        .db_api()
        .exec<AccountBalanceAmount[]>("get_account_balances", [
          accountID,
          specificAssets ? specificAssets : [],
        ])
        .then((results: AccountBalanceAmount[]) => {
          if (results && results.length) {
            return results;
          }
        });
    } catch (error) {
      console.log({ error });
      if (!existingAPI) {
        currentAPI!.close();
      }
      reject(error);
    }

    if (!existingAPI) {
      currentAPI!.close();
    }

    if (!balances) {
      return resolve([]);
    }

    return resolve(balances);
  });
}

// Create fetcher store for user balances
const [createUserBalancesStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const accountID = args[1] as string;
    const specificNode = args[2] ? (args[2] as string) : null;

    let response: AccountBalanceAmount[] | undefined;
    try {
      response = await getAccountBalances(chain, accountID, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch user balances`);
      return;
    }

    return response;
  },
});

const [createUsersCoreBalanceStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const accountIDs = JSON.parse(args[1] as string) as string[];
    const specificNode = args[2] ? (args[2] as string) : null;

    let node = specificNode
      ? specificNode
      : chains[chain as ChainKey].nodeList[0]!.url;

    let currentAPI: BtsApi | undefined;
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
      return;
    }

    let userBalances: UserCoreBalance[] = [];
    for (let i = 0; i < accountIDs.length; i++) {
      const accountID = accountIDs[i]!;
      let response: AccountBalanceAmount[] | undefined;
      try {
        response = await getAccountBalances(
          chain,
          accountID,
          specificNode,
          currentAPI,
          ["1.3.0"]
        );
      } catch (error) {
        console.log({ error });
        return;
      }

      if (!response) {
        console.log(`Failed to fetch user balances`);
        continue;
      }

      userBalances.push({ id: accountID, balance: response });
    }

    return userBalances;
  },
});

export {
  createUserBalancesStore,
  getAccountBalances,
  createUsersCoreBalanceStore,
};
