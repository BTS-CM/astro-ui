import fs from 'fs';

/** Entry of `allAssets.json` (only the id is used here). */
interface AssetFileEntry {
  id: string;
}

/** Entry of `pools.json`. */
interface PoolFileEntry {
  asset_a_id: string;
  asset_b_id: string;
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
      const pools = JSON.parse(fs.readFileSync(`./src/data/${chain}/pools.json`, "utf8")) as PoolFileEntry[];

      const objectIds = [...new Set(pools.flatMap((pool) => {
        return [pool.asset_a_id, pool.asset_b_id]
      }))];

      writeToFile(
        allData.filter(asset => objectIds.includes(asset.id)), // only keep assets that are in the pools
        chain,
        "poolAssets"
      );
    }
    process.exit(0);
  };
  
  main();
