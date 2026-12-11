import fs from 'fs';
import { getObjects } from "@/nanoeffects/src/common.ts";
import type { AssetDynamicData } from "@/types/chain";

/** Entry of `allAssets.json` (only the id is used here). */
interface AssetFileEntry {
  id: string;
}

// @lat: [[data-pipeline#Asset snapshots]]
function writeToFile(data: unknown, chain: string, fileName: string) {
    console.log(`Writing to ./src/data/${chain}/${fileName}.json`);
    fs.writeFileSync(
      `./src/data/${chain}/${fileName}.json`,
      JSON.stringify(data, undefined, 4)
    );
  };

// @lat: [[data-pipeline#Asset snapshots]]
const main = async () => { 
    for (const chain of ["bitshares", "bitshares_testnet"]) {
      const allData = JSON.parse(fs.readFileSync(`./src/data/${chain}/allAssets.json`, "utf8")) as AssetFileEntry[];
      const objectIds = allData.map(asset => asset.id.replace(/^1\.3\./, '2.3.'));

      let assetData: AssetDynamicData[];
      try {
        assetData = await getObjects<AssetDynamicData>(chain, objectIds);
      } catch (error) {
        console.log(error);
        return;
      }

      writeToFile(assetData, chain, "dynamicData");
    }
    process.exit(0);
  };
  
  main();
