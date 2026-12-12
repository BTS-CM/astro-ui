import fs from "fs";
import { getObjects } from "@/nanoeffects/src/common.ts";
import { getMaxObjectIDs } from "@/nanoeffects/MaxObjectID.ts";
import type { Asset, Int64 } from "@/types/chain";

const chains = ["bitshares", "bitshares_testnet"];

/** Compacted asset record persisted to `allAssets.json`. */
interface AssetSnapshot {
  id: string;
  symbol: string;
  precision: number;
  issuer: string;
  market_fee_percent: number;
  max_market_fee: Int64;
  max_supply: Int64;
  options: {
    flags: number;
    issuer_permissions: number;
  };
  bitasset_data_id?: string;
}

/** Entry of `minAssets.json` (field names shortened to keep the file small). */
interface MinAssetInfo {
  id: string;
  s: string;
  p: number;
  i: string;
  mfp: number;
  mmf: Int64;
  ms: Int64;
  bdi?: string;
}

// @lat: [[data-pipeline#Asset snapshots]]
const getAllAssetData = async (chain: string) => {
  const allData: AssetSnapshot[] = [];

  let maxObjectID: number;
  try {
    maxObjectID = await getMaxObjectIDs(chain, 1, 3);
  } catch (error) {
    console.log({ error });
    return;
  }

  let objectIds = Array.from({ length: maxObjectID + 1 }, (_, i) => `1.3.${i}`);

  let existingAssetFile: AssetSnapshot[] | undefined;
  try {
    existingAssetFile = JSON.parse(
      fs.readFileSync(`./src/data/${chain}/allAssets.json`, "utf8")
    ) as AssetSnapshot[];
  } catch (error) {
    console.log(`Error reading file: ${(error as Error).message}`);
  }

  if (existingAssetFile) {
    // avoid trying to fetch the same assets again
    const existingAssets = existingAssetFile.map((asset) => asset.id);
    objectIds = objectIds.filter((id) => !existingAssets.includes(id));
    objectIds = objectIds.filter((id) => {
      // Filtering out dead assets
      const idValue = id.split(".")[2]!;
      return parseInt(idValue) > 200;
    });
    console.log(`Found ${existingAssetFile.length} existing assets`);

    allData.push(...existingAssetFile);
  }

  if (!objectIds.length) {
    console.log(`No new assets to fetch for ${chain}`);
    return allData;
  }

  console.log(`Fetching ${chain} asset data for ${objectIds.length} remaining assets`);

  let assetData: Asset[];
  try {
    assetData = await getObjects<Asset>(chain, objectIds);
  } catch (error) {
    console.log(error);
    console.log(`Check you're not fetching ${chain} assets which don't exist.`);
    return;
  }

  allData.push(
    ...assetData.map((asset) => {
      const mappedResponse: AssetSnapshot = {
        id: asset.id,
        symbol: asset.symbol,
        precision: asset.precision,
        issuer: asset.issuer,
        market_fee_percent: asset.options.market_fee_percent,
        max_market_fee: asset.options.max_market_fee,
        max_supply: asset.options.max_supply,
        options: {
          flags: asset.options.flags,
          issuer_permissions: asset.options.issuer_permissions,
        },
      };

      if (asset.bitasset_data_id) {
        mappedResponse.bitasset_data_id = asset.bitasset_data_id;
      }

      return mappedResponse;
    })
  );

  return allData;
};

// @lat: [[data-pipeline#Asset snapshots]]
function writeToFile(data: unknown, chain: string, fileName: string, prettyPrint = true) {
  console.log(`Writing to ./src/data/${chain}/${fileName}.json`);
  fs.writeFileSync(
    `./src/data/${chain}/${fileName}.json`,
    prettyPrint ? JSON.stringify(data, undefined, 4) : JSON.stringify(data)
  );
}

// @lat: [[data-pipeline#Asset snapshots]]
const main = async () => {
  for (const chain of chains) {
    const allData = await getAllAssetData(chain);
    if (allData) {
      writeToFile(allData, chain, "allAssets");
      const minimumAssetInfo = allData.map((asset) => {
        const _data: MinAssetInfo = {
          id: asset.id.replace("1.3.", ""),
          s: asset.symbol,
          p: asset.precision,
          i: asset.issuer.replace("1.2.", ""),
          mfp: asset.market_fee_percent,
          mmf: asset.max_market_fee,
          ms: asset.max_supply
        };
        if (asset.bitasset_data_id) {
          _data.bdi = asset.bitasset_data_id.replace("2.4.", "");
        }
        return _data;
      });
      writeToFile(minimumAssetInfo, chain, "minAssets", false);
    }
  }

  process.exit(0);
};

main();
