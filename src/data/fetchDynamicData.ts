import fs from 'fs';
import { getObjects } from "@/nanoeffects/src/common.ts";

// @lat: [[data-pipeline#Asset snapshots]]
function writeToFile(data: any, chain: string, fileName: string) {
    console.log(`Writing to ./src/data/${chain}/${fileName}.json`);
    fs.writeFileSync(
      `./src/data/${chain}/${fileName}.json`,
      JSON.stringify(data, undefined, 4)
    );
  };

// @lat: [[data-pipeline#Asset snapshots]]
const main = async () => { 
    for (const chain of ["bitshares", "bitshares_testnet"]) {
      const allData: any[] = JSON.parse(fs.readFileSync(`./src/data/${chain}/allAssets.json`, "utf8"));
      const objectIds = allData.map(asset => asset.id.replace(/^1\.3\./, '2.3.'));

      let assetData;
      try {
        assetData = await getObjects(chain, objectIds);
      } catch (error) {
        console.log(error);
        return;
      }

      writeToFile(assetData, chain, "dynamicData");
    }
    process.exit(0);
  };
  
  main();