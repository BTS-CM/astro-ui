import fs from "fs";
import { getObjects } from "@/nanoeffects/src/common.ts";
import { getMaxObjectIDs } from "@/nanoeffects/MaxObjectID.ts";

const chains = ["bitshares", "bitshares_testnet"];

// @lat: [[data-pipeline#Credit and settlement snapshots]]
const getAllCreditDealData = async (chain: string) => {
  let maxObjectID;
  try {
    maxObjectID = await getMaxObjectIDs(chain, 1, 22);
  } catch (error) {
    console.log({ error });
    return;
  }

  // getMaxObjectIDs returns the maximum existing id (next id minus one),
  // so the range 0..max inclusive needs length max + 1.
  let objectIds = Array.from(
    { length: maxObjectID + 1 },
    (_, i) => `1.22.${i}`
  );

  console.log(
    `Fetching ${chain} credit deal data for ${objectIds.length} deals!`
  );

  let data;
  try {
    data = await getObjects(chain, objectIds);
  } catch (error) {
    console.log(error);
    return;
  }

  return data;
};

// @lat: [[data-pipeline#Credit and settlement snapshots]]
function writeToFile(data: any, chain: string, fileName: string) {
  console.log(`Writing to ./src/data/${chain}/${fileName}.json`);
  fs.writeFileSync(
    `./src/data/${chain}/${fileName}.json`,
    JSON.stringify(data, undefined, 4)
  );
}

// @lat: [[data-pipeline#Credit and settlement snapshots]]
const main = async () => {
  let allData: any = [];
  for (const chain of chains) {
    allData = await getAllCreditDealData(chain);
    if (allData) {
      writeToFile(allData, chain, "allCreditDeals");
    }
  }
  process.exit(0);
};

main();
