import fs from "fs";
import { getObjects } from "@/nanoeffects/src/common.ts";
import { getMaxObjectIDs } from "@/nanoeffects/MaxObjectID.ts";
import type { SettleOrder } from "@/types/chain";

const chains = ["bitshares", "bitshares_testnet"];

// @lat: [[data-pipeline#Credit and settlement snapshots]]
const getLatestSettlementOrder = async (chain: string) => {
  let maxObjectID: number;
  try {
    maxObjectID = await getMaxObjectIDs(chain, 1, 4);
  } catch (error) {
    console.log({ error });
    return;
  }

  let settlementOrder: SettleOrder[];
  try {
    settlementOrder = await getObjects<SettleOrder>(chain, [`1.4.${maxObjectID}`]);
  } catch (error) {
    console.log(error);
    return;
  }

  return settlementOrder;
};

// @lat: [[data-pipeline#Credit and settlement snapshots]]
function writeToFile(data: unknown, chain: string, fileName: string) {
  console.log(`Writing to ./src/data/${chain}/${fileName}.json`);
  fs.writeFileSync(
    `./src/data/${chain}/${fileName}.json`,
    JSON.stringify(data, undefined, 4)
  );
}

// @lat: [[data-pipeline#Credit and settlement snapshots]]
const main = async () => {
  let allData: SettleOrder[] | undefined = [];
  for (const chain of chains) {
    allData = await getLatestSettlementOrder(chain);
    if (allData) {
      writeToFile(allData, chain, "latestSettlementOrder");
    }
  }
  process.exit(0);
};

main();
