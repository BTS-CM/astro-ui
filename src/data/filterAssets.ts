import fs from 'fs';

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
      const pools: any[] = JSON.parse(fs.readFileSync(`./src/data/${chain}/pools.json`, "utf8"));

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