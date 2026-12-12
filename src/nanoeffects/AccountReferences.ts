import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ObjectId } from "@/types/chain";
import type { ChainApi, ChainConfigMap } from "./src/common";

// @lat: [[data-layer#Account and user data]]
function getAccountReferences(
  chain: string,
  accountID: string,
  specificNode?: string | null
): Promise<ObjectId[]> {
  return new Promise<ObjectId[]>(async (resolve, reject) => {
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

    let accountReferences: ObjectId[] | undefined;
    try {
      accountReferences = await currentAPI
        .db_api()
        .exec<ObjectId[]>("get_account_references", [accountID]);
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
    }

    currentAPI.close();

    if (!accountReferences) {
      reject(new Error("Account references not found..."));
      return;
    }

    resolve(accountReferences);
  });
}

const [createAccountReferenceStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const account_id = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;

    let response: ObjectId[] | undefined;
    try {
      response = await getAccountReferences(chain, account_id, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch account references...`);
      return;
    }

    return response;
  },
});

export { createAccountReferenceStore, getAccountReferences };
