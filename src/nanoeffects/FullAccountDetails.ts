import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type {
  Account,
  AccountBalance,
  CallOrder,
  ChainObject,
  Htlc,
  LimitOrder,
  ObjectId,
  Proposal,
  SettleOrder,
  VestingBalance,
} from "@/types/chain";
import type { ChainApi, ChainConfigMap } from "./src/common";

/**
 * `full_account` payload of `get_full_accounts` (core's `api_objects.hpp`),
 * limited to the fields this app consumes.
 */
export interface FullAccount {
  account: Account;
  statistics?: ChainObject;
  registrar_name?: string;
  referrer_name?: string;
  lifetime_referrer_name?: string;
  votes?: unknown[];
  cashback_balance?: ChainObject;
  balances?: AccountBalance[];
  vesting_balances?: VestingBalance[];
  limit_orders?: LimitOrder[];
  call_orders?: CallOrder[];
  settle_orders?: SettleOrder[];
  proposals?: Proposal[];
  assets?: ObjectId[];
  withdraws_from?: ChainObject[];
  withdraws_to?: ChainObject[];
  htlcs_from?: Htlc[];
  htlcs_to?: Htlc[];
  more_data_available?: unknown;
  [key: string]: unknown;
}

/**
 * One entry of the `get_full_accounts` result: `[name_or_id, full_account]`.
 * The bare-account alternative tolerates nodes and callers that unwrap the
 * pair to the account object alone.
 */
export type FullAccountEntry = [string, FullAccount] | FullAccount;

// @lat: [[data-layer#Account and user data]]
function getFullAccountDetails(
  chain: string,
  accountID: string,
  specificNode?: string | null
): Promise<FullAccountEntry[]> {
  return new Promise<FullAccountEntry[]>(async (resolve, reject) => {
    let node = specificNode
      ? specificNode
      : (chains as ChainConfigMap)[chain]!.nodeList[0]!.url;

    let currentAPI!: ChainApi;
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

    let object: FullAccountEntry[] | undefined;
    try {
      object = await currentAPI
        .db_api()
        .exec<FullAccountEntry[]>("get_full_accounts", [[accountID], false])
        .then((results: FullAccountEntry[]) => {
          if (results && results.length) {
            return results;
          }
        });
    } catch (error) {
      console.log({ error });
      currentAPI.close();
      reject(error);
    }

    currentAPI.close();

    if (!object) {
      reject(new Error("Full account details not found"));
      return;
    }

    resolve(object);
  });
}

const [createFullAccountStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const account_id = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;

    let response: FullAccountEntry[] | undefined;
    try {
      response = await getFullAccountDetails(chain, account_id, specificNode);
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

export { createFullAccountStore, getFullAccountDetails };
