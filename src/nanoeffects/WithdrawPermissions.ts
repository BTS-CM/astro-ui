import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";

import { fetchReceiverWithdrawPermissions } from "./WithdrawPermissionReciever";
import { fetchPayerWithdrawPermissions } from "./WithdrawPermissionPayer";
import type { WithdrawPermission } from "./WithdrawPermissionReciever";
import type { ChainApi, ChainConfigMap } from "./src/common";

/** Both withdraw-permission directions for one account. */
export interface WithdrawPermissionsResult {
  /** Permissions where the account is the recipient (note: legacy `recieving` spelling). */
  recieving: WithdrawPermission[];
  /** Permissions where the account is the payer. */
  paying: WithdrawPermission[];
}

/**
 * Fetches all withdrawal permissions for a given account
 */
// @lat: [[data-layer#Account and user data]]
const [createWithdrawPermissionsStore] = nanoquery({
  fetcher: async (
    ...args: unknown[]
  ): Promise<WithdrawPermissionsResult | undefined> => {
    const chain = args[0] as string;
    const account_id = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;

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
      return;
    }

    let receiverWithdrawalPermissions: WithdrawPermission[] | undefined;
    try {
      receiverWithdrawalPermissions = await fetchReceiverWithdrawPermissions(
        chain,
        account_id,
        specificNode,
        currentAPI
      );
    } catch (error) {
      console.log({ error, msg: "Error fetching receiver permissions" });
    }

    let payerWithdrawalPermissions: WithdrawPermission[] | undefined;
    try {
      payerWithdrawalPermissions = await fetchPayerWithdrawPermissions(
        chain,
        account_id,
        specificNode,
        currentAPI
      );
    } catch (error) {
      console.log({ error, msg: "Error fetching payer permissions" });
    }

    currentAPI.close();

    return {
      recieving: receiverWithdrawalPermissions ?? [],
      paying: payerWithdrawalPermissions ?? [],
    };
  },
});

export { createWithdrawPermissionsStore };
