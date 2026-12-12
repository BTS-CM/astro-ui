import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { Worker } from "@/types/chain";
import type { ChainApi, ChainConfigMap } from "./src/common";

// @lat: [[data-layer#Governance data]]
function getWorkerProposals(
  chain: string,
  specificNode?: string | null
): Promise<Worker[]> {
  return new Promise<Worker[]>(async (resolve, reject) => {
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

    let object: Worker[] | undefined;
    try {
      object = await currentAPI.db_api().exec<Worker[]>("get_all_workers", [false]); // false = non-expired wp only
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
    }

    currentAPI.close();

    if (!object) {
      reject(new Error("Unable to retrieve worker propsosals"));
      return;
    }

    resolve(object);
  });
}

const [createWorkerProposalStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;

    let specificNode = args[1] ? (args[1] as string) : null;

    let response: Worker[] | undefined;
    try {
      response = await getWorkerProposals(chain, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch worker proposals`);
      return;
    }

    return response;
  },
});

export { createWorkerProposalStore, getWorkerProposals };
