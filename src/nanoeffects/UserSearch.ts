import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { $nodes } from "@/stores/node";
import type { Account } from "@/types/chain";
import type { ChainApi } from "./src/common";

// @lat: [[data-layer#Account and user data]]
async function accountSearch(
  chain: string,
  search_string: string,
  specificNode?: string | null
): Promise<Account> {
  return new Promise<Account>(async (resolve, reject) => {
    // access latest $nodes

    let node: string;
    if (specificNode) {
      node = specificNode;
    } else {
      const nodes = $nodes.get();
      const relevantNodes = nodes[chain as keyof typeof nodes];

      node = relevantNodes[0]!.url;
    }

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

    let object: Account[] | undefined;
    try {
      object = await currentAPI
        .db_api()
        .exec<Account[]>("get_accounts", [[search_string]]);
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
    }

    if (!object || !object.length) {
      return reject(new Error("Couldn't retrieve account"));
    }

    currentAPI.close();
    resolve(object[0]!);
  });
}

const [createUserSearchStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const searchText = args[1] as string;
    const specificNode = args[2] ? (args[2] as string) : null;

    let response: Account | undefined;
    try {
      response = await accountSearch(chain, searchText, specificNode);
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

export { createUserSearchStore, accountSearch };
