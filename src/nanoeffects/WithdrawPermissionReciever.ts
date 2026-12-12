import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import type { BtsApi } from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainKey } from "@/config/chains";
import type {
  AssetAmount,
  ChainObject,
  Int64,
  ObjectId,
  Timestamp,
} from "@/types/chain";

/** `1.12.x` withdraw permission object. */
export interface WithdrawPermission extends ChainObject {
  withdraw_from_account: ObjectId;
  authorized_account: ObjectId;
  withdrawal_limit: AssetAmount;
  withdrawal_period_sec: number;
  period_start_time: Timestamp;
  expiration: Timestamp;
  claimed_this_period: Int64;
}

const MAXIMUM_DEALS = 1000;
const BTS_LIMIT = 50;
const TEST_LIMIT = 10;

const MAX_BTS_ITERATIONS = MAXIMUM_DEALS / BTS_LIMIT;
const MAX_TEST_ITERATIONS = MAXIMUM_DEALS / TEST_LIMIT;

// @lat: [[data-layer#Account and user data]]
function fetchReceiverWithdrawPermissions(
  chain: string,
  account_name_or_id: string,
  specificNode?: string | null,
  existingAPI?: BtsApi | null
): Promise<WithdrawPermission[]> {
  return new Promise<WithdrawPermission[]>(async (resolve, reject) => {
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

    let withdrawPermissions: WithdrawPermission[] = [];
    try {
      withdrawPermissions = await currentAPI
        .db_api()
        .exec<WithdrawPermission[]>("get_withdraw_permissions_by_recipient", [
          account_name_or_id,
          "1.12.0",
          limit,
        ]);
    } catch (error) {
      console.log({ error });
      if (!existingAPI) {
        currentAPI.close();
      }
      reject(error);
      return;
    }

    if (!withdrawPermissions || !withdrawPermissions.length) {
      resolve([]);
      return;
    }

    if (withdrawPermissions.length === limit) {
      for (let i = 1; i < iterations; i++) {
        let nextPage: WithdrawPermission[] | undefined;
        try {
          // The DB API treats the start id as inclusive, so start one higher
          // than the last fetched id to avoid duplicating the boundary row.
          let startId =
            withdrawPermissions[withdrawPermissions.length - 1]!.id;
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
            .exec<WithdrawPermission[]>("get_withdraw_permissions_by_recipient", [
              account_name_or_id,
              startId,
              limit,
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
          withdrawPermissions = [...withdrawPermissions, ...nextPage];
          if (nextPage.length < limit) {
            break;
          }
        } else {
          break;
        }
      }
    }

    // Defense in depth: drop any duplicate ids from inclusive-cursor overlap.
    withdrawPermissions = [
      ...new Map(withdrawPermissions.map((w): [string, WithdrawPermission] => [w.id, w])).values(),
    ];

    if (!existingAPI) {
      currentAPI.close();
    }

    return resolve(withdrawPermissions);
  });
}

/**
 * Fetches the receiving withdrawal permissions for a given account
 */
const [createReceiverWithdrawPermissionsStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const account_id = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;

    let response: WithdrawPermission[] | undefined;
    try {
      response = await fetchReceiverWithdrawPermissions(
        chain,
        account_id,
        specificNode
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!response) {
      console.log(`Failed to fetch receiver's withdrawal permissions`);
      return;
    }

    return response;
  },
});

export {
  createReceiverWithdrawPermissionsStore,
  fetchReceiverWithdrawPermissions,
};
