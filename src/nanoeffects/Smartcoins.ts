import { nanoquery } from "@nanostores/query";
import Apis from "@/bts/ws/ApiInstances";
import { chains } from "@/config/chains";
import { getObjects } from "./src/common";
import { getAccountBalances } from "@/nanoeffects/UserBalances.ts";
import type { AccountBalanceAmount } from "@/nanoeffects/UserBalances.ts";
import type { Account, Asset, AssetBitassetData, ObjectId } from "@/types/chain";

/**
 * `2.4.x` bitasset data as returned here: the shared type plus the owning
 * asset id (present in core's `asset_bitasset_data_object` but not in the
 * shared interface).
 */
interface SmartcoinData extends AssetBitassetData {
  asset_id: ObjectId;
}

// @lat: [[data-layer#DeFi data]]
const [createSmartcoinsStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const accountID = args[1] as string;
    let specificNode = args[2] ? (args[2] as string) : null;
    let node = specificNode
      ? specificNode
      : chains[chain as keyof typeof chains].nodeList[0]!.url;

    let currentAPI;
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

    let accountBalances: AccountBalanceAmount[] | undefined;
    try {
      accountBalances = await getAccountBalances(
        chain,
        accountID,
        node,
        currentAPI
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    let nextObjectId: string;
    try {
      nextObjectId = await currentAPI
        .db_api()
        .exec<string>("get_next_object_id", [2, 4, false]);
    } catch (error) {
      console.log({ error });
      return;
    }

    const maxObjectID = parseInt(nextObjectId.split(".")[2]!) - 1;
    // maxObjectID is the maximum existing id, so 0..max inclusive needs
    // length max + 1, otherwise the newest bitasset object is never fetched.
    let smartcoinIDs: string[] = Array.from(
      { length: maxObjectID + 1 },
      (_, i) => `2.4.${i}`
    );

    let allSmartcoinData: SmartcoinData[];
    try {
      allSmartcoinData = await getObjects<SmartcoinData>(
        chain,
        smartcoinIDs,
        specificNode,
        currentAPI
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    if (!allSmartcoinData) {
      console.log(`Failed to fetch every object`);
      return [];
    }

    const assetIDs: string[] = [
      ...new Set([
        ...allSmartcoinData.map((x) => x.asset_id), // Bitasset asset_id
        ...allSmartcoinData.map((x) => x.options.short_backing_asset), // Collateral asset_id
      ]),
    ];

    let allAssetData: Asset[];
    try {
      allAssetData = await getObjects<Asset>(
        chain,
        assetIDs,
        specificNode,
        currentAPI
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    const issuerIDs: ObjectId[] = [...new Set(allAssetData.map((x) => x.issuer))];

    let allIssuerData: Account[];
    try {
      allIssuerData = await getObjects<Account>(
        chain,
        issuerIDs,
        specificNode,
        currentAPI
      );
    } catch (error) {
      console.log({ error });
      return;
    }

    return {
      _smartcoins: allSmartcoinData,
      _assets: allAssetData,
      _issuers: allIssuerData,
      _balances: accountBalances,
    };
  },
});

export { createSmartcoinsStore };
