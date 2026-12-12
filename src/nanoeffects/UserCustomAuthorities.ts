import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import type { BtsApi } from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import type { ChainKey } from "@/config/chains";
import type {
  Authority,
  ChainObject,
  ObjectId,
  Timestamp,
} from "@/types/chain";

/** `1.17.x` custom authority object as returned by `get_custom_authorities`. */
export interface CustomAuthority extends ChainObject {
  account: ObjectId;
  enabled: boolean;
  valid_from: Timestamp;
  valid_to: Timestamp;
  operation_type: number;
  auth: Authority;
  restrictions: unknown;
  restriction_counter: number;
}

/** Normalized custom authority exposed to the UI. */
export interface UserCustomAuthority {
  id: ObjectId;
  account: ObjectId;
  enabled: boolean;
  valid_from: Timestamp;
  valid_to: Timestamp;
  operation_type: number;
  auth: Authority;
  restrictions: unknown;
  restriction_counter: number;
}

// @lat: [[data-layer#Account and user data]]
async function getUserCustomAuthorities(
  chain: string,
  accountID: string,
  specificNode?: string | null,
  existingAPI?: BtsApi | null
): Promise<UserCustomAuthority[]> {
  return new Promise<UserCustomAuthority[]>(async (resolve, reject) => {
    const node = specificNode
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
      return;
    }

    let customAuthorities: CustomAuthority[];
    try {
      customAuthorities = await currentAPI
        .db_api()
        .exec<CustomAuthority[]>("get_custom_authorities", [accountID]);
    } catch (error) {
      console.log({ error });
      if (!existingAPI) {
        currentAPI.close();
      }
      return reject(error);
    }

    if (!existingAPI) {
      currentAPI.close();
    }

    if (!customAuthorities || !customAuthorities.length) {
      return resolve([]);
    }

    console.log({ customAuthorities });

    const authorities = customAuthorities
      .filter((o) => o && o.id)
      .map((o) => ({
        id: o.id,
        account: o.account,
        enabled: !!o.enabled,
        valid_from: o.valid_from,
        valid_to: o.valid_to,
        operation_type:
          o.operation_type !== undefined ? Number(o.operation_type) : 0,
        auth: o.auth,
        restrictions: o.restrictions || [],
        restriction_counter: o.restriction_counter
          ? Number(o.restriction_counter)
          : 0,
      }));

    return resolve(authorities);
  });
}

const [createUserCustomAuthoritiesStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const accountID = args[1] as string;
    const specificNode = args[2] ? (args[2] as string) : null;

    let response: UserCustomAuthority[] | undefined;
    try {
      response = await getUserCustomAuthorities(chain, accountID, specificNode);
    } catch (error) {
      console.log({ error });
      return [];
    }

    if (!response) {
      console.log(`Failed to fetch user custom authorities`);
      return [];
    }

    return response;
  },
});

export { createUserCustomAuthoritiesStore, getUserCustomAuthorities };
