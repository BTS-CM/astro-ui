import fs from 'fs';
import { getObjects } from "@/nanoeffects/src/common.ts";
import type { Account } from "@/types/chain";

/** Entry of `allAssets.json` (only the issuer is used here). */
interface AssetFileEntry {
    id: string;
    issuer: string;
}

/** Entry of `assetIssuers.json`. */
interface AssetIssuerInfo {
    id: string;
    ltm: boolean;
    name: string;
}

// @lat: [[data-pipeline#Asset snapshots]]
function writeToFile(data: unknown, chain: string, fileName: string) {
    console.log(`Writing to ./${chain}/${fileName}.json`);
    fs.writeFileSync(
      `./src/data/${chain}/${fileName}.json`,
      JSON.stringify(data, undefined, 4)
    );
  };

// @lat: [[data-pipeline#Asset snapshots]]
const main = async () => { 
    for (const chain of ["bitshares", "bitshares_testnet"]) {
      const allData = JSON.parse(fs.readFileSync(`./src/data/${chain}/allAssets.json`, "utf8")) as AssetFileEntry[];
      const objectIds = [...new Set(allData.map(asset => asset.issuer))];
      
      let assetIssuers: Account[];
      try {
        assetIssuers = await getObjects<Account>(chain, objectIds);
      } catch (error) {
        console.log(error);
        return;
      }
    
      const parsedIssuerResponse: AssetIssuerInfo[] = assetIssuers.map(issuer => {
        return {
          id: issuer.id,
          ltm: issuer.lifetime_referrer === issuer.id,
          name: issuer.name,
        }
      }); 

      writeToFile(parsedIssuerResponse, chain, "assetIssuers");
    }
    process.exit(0);
  };
  
  main();
