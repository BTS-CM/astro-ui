import fs from "fs";
import { getObjects } from "@/nanoeffects/src/common.ts";
import type {
  Asset,
  AssetBitassetData,
  ObjectId,
  PriceFeed,
} from "@/types/chain";

/** `2.4.x` bitasset object as returned by `get_objects`, plus the owning asset id. */
interface BitassetData extends AssetBitassetData {
  asset_id: ObjectId;
  median_feed: PriceFeed & { initial_collateral_ratio?: number };
}

/** Entry of `allAssets.json` (the fields this script reads). */
interface AssetFileEntry {
  id: string;
  issuer: string;
  bitasset_data_id?: string;
}

/** Entry of `assetIssuers.json`. */
interface AssetIssuerInfo {
  id: string;
  ltm: boolean;
  name: string;
}

/** Entry of `minBitassetData.json`. */
interface MinBitassetInfo {
  id: string;
  assetID: string;
  issuer: AssetIssuerInfo | undefined;
  feeds: ObjectId[];
  collateral: ObjectId;
  mcr: number;
  mssr: number;
  icr: number | undefined;
}

// @lat: [[data-pipeline#Asset snapshots]]
function writeToFile(data: unknown, chain: string, fileName: string, prettyPrint = true) {
  console.log(`Writing to ./${chain}/${fileName}.json`);
  fs.writeFileSync(
    `./src/data/${chain}/${fileName}.json`,
    prettyPrint ? JSON.stringify(data, undefined, 4) : JSON.stringify(data)
  );
}

// @lat: [[data-pipeline#Asset snapshots]]
const main = async () => {
  for (const chain of ["bitshares", "bitshares_testnet"]) {
    const allData = JSON.parse(
      fs.readFileSync(`./src/data/${chain}/allAssets.json`, "utf8")
    ) as AssetFileEntry[];
    const minAssets = JSON.parse(
      fs.readFileSync(`./src/data/${chain}/minAssets.json`, "utf8")
    ) as unknown[];

    const filteredAssets = allData.filter((asset) => asset.bitasset_data_id);
    const objectIds = filteredAssets.map((asset) => asset.bitasset_data_id);

    let finalBitassetData: BitassetData[];
    try {
      finalBitassetData = await getObjects<BitassetData>(chain, objectIds as string[]);
    } catch (error) {
      console.log(error);
      return;
    }

    writeToFile(finalBitassetData, chain, "bitassetData");

    writeToFile(allData, chain, "allAssets");
    writeToFile(minAssets, chain, "minAssets");

    const assetIssuers = JSON.parse(
      fs.readFileSync(`./src/data/${chain}/assetIssuers.json`, "utf8")
    ) as AssetIssuerInfo[];

    const minimumBitassetInfo: MinBitassetInfo[] = finalBitassetData.map((info) => {
      const foundAsset = filteredAssets.find((x) => x.id === info.asset_id);
      return {
        id: info.id,
        assetID: info.asset_id,
        issuer: assetIssuers.find((issuer) => issuer.id === foundAsset!.issuer),
        feeds: info.feeds.map((feed) => feed[0]),
        collateral: info.options.short_backing_asset,
        mcr: info.median_feed.maintenance_collateral_ratio,
        mssr: info.median_feed.maximum_short_squeeze_ratio,
        icr: info.median_feed.initial_collateral_ratio,
      };
    });
    writeToFile(minimumBitassetInfo, chain, "minBitassetData", false);
  }
  process.exit(0);
};

main();
