import fs from "fs";
import { getObjects } from "@/nanoeffects/src/common.ts";
import type { GlobalProperties } from "@/types/chain";

// @lat: [[data-pipeline#Fee snapshot]]
function writeToFile(data: unknown, chain: string, fileName: string) {
  console.log(`Writing to ./src/data/${chain}/${fileName}.json`);
  fs.writeFileSync(
    `./src/data/${chain}/${fileName}.json`,
    JSON.stringify(data, undefined, 4)
  );
}

// @lat: [[data-pipeline#Fee snapshot]]
const main = async () => {
  for (const chain of ["bitshares", "bitshares_testnet"]) {
    let data: GlobalProperties[];
    try {
      data = await getObjects<GlobalProperties>(chain, ["2.0.0"]);
    } catch (error) {
      console.log(error);
      return;
    }

    if (!data) {
      console.log("No data returned");
      return;
    }

    const fees = data[0]!.parameters.current_fees.parameters;

    writeToFile(fees, chain, "fees");
  }
  process.exit(0);
};

main();
