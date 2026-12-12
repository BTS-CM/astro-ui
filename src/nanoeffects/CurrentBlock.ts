import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import type { BtsApi } from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainKey } from "@/config/chains";
import type {
  DynamicGlobalProperties,
  ObjectId,
  Timestamp,
} from "@/types/chain";

/** `signed_block` as returned by `get_block`. */
export interface SignedBlock {
  previous: string;
  timestamp: Timestamp;
  witness: ObjectId;
  transaction_merkle_root: string;
  extensions: unknown[];
  witness_signature: string;
  transactions: unknown[];
  block_id?: string;
  [key: string]: unknown;
}

/** Head block plus its number, as exposed to the UI. */
export interface CurrentBlockResult {
  block: SignedBlock;
  blockNumber: number;
}

// @lat: [[data-layer#Explorer and ledger]]
// Get the latest ID for an object in the blockchain
async function getCurrentBlock(
  chain: string,
  specificNode?: string | null
): Promise<CurrentBlockResult> {
  return new Promise<CurrentBlockResult>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : chains[chain as ChainKey].nodeList[0]!.url;

    let currentAPI: BtsApi;
    try {
      currentAPI = await Apis.instance(
        node,
        true,
        4000,
        { enableDatabase: true },
        (error: Error) => console.log({ error })
      );
    } catch (error) {
      console.log({ error, node });
      console.log("Trying another node");
      return resolve(
        getCurrentBlock(
          chain,
          chains[chain as ChainKey].nodeList
            .map((x) => x.url)
            .filter((x: string) => x !== node)[0]
        )
      );
    }

    let dynamicGlobalProperties: DynamicGlobalProperties | undefined;
    try {
      dynamicGlobalProperties = await currentAPI
        .db_api()
        .exec<DynamicGlobalProperties>("get_dynamic_global_properties", []);
    } catch (error) {
      console.log({ error });
    }

    if (!dynamicGlobalProperties) {
      console.log(`Failed to fetch current block`);
      reject();
      return;
    }

    let currentBlock: SignedBlock | null | undefined;
    try {
      currentBlock = await currentAPI
        .db_api()
        .exec<SignedBlock | null>("get_block", [dynamicGlobalProperties.head_block_number]);
    } catch (error) {
      console.log({ error });
    }

    currentAPI.close();

    if (!currentBlock) {
      console.log(`Failed to fetch current block`);
      reject();
      return;
    }

    resolve({
      block: currentBlock,
      blockNumber: dynamicGlobalProperties.head_block_number,
    });
  });
}

const [createCurrentBlockStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const specificNode = args[1] ? (args[1] as string) : null;

    let response: CurrentBlockResult | undefined;
    try {
      response = await getCurrentBlock(chain, specificNode);
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch the current block`);
      return;
    }

    return response;
  },
});

export { createCurrentBlockStore, getCurrentBlock };
