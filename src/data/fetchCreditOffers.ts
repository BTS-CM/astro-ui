import fs from "fs";
import { getObjects } from "@/nanoeffects/src/common.ts";
import { getMaxObjectIDs } from "@/nanoeffects/MaxObjectID.ts";
import type { Account, CreditOffer } from "@/types/chain";

const chains = ["bitshares", "bitshares_testnet"];

/** Offer with the owner account name attached by this script. */
type OfferWithOwnerName = CreditOffer & { owner_name: string };

// @lat: [[data-pipeline#Credit and settlement snapshots]]
const getAllOfferData = async (chain: string) => {
  let maxObjectID: number;
  try {
    maxObjectID = await getMaxObjectIDs(chain, 1, 21);
  } catch (error) {
    console.log({ error });
    return;
  }

  // getMaxObjectIDs returns the maximum existing id (next id minus one),
  // so the range 0..max inclusive needs length max + 1.
  let objectIds = Array.from(
    { length: maxObjectID + 1 },
    (_, i) => `1.21.${i}`
  );

  console.log(`Fetching ${chain} offer data for ${objectIds.length} offers!`);

  let data: OfferWithOwnerName[];
  try {
    data = await getObjects<OfferWithOwnerName>(chain, objectIds);
  } catch (error) {
    console.log(error);
    return;
  }

  let fetchedAccounts: Account[];
  try {
    fetchedAccounts = await getObjects<Account>(chain, [
      ...new Set(data.map((x) => x.owner_account)),
    ]);
  } catch (error) {
    console.log(error);
    return;
  }

  data = data.map((offer) => {
    const account = fetchedAccounts.find(
      (account) => account.id === offer.owner_account
    );

    return {
      ...offer,
      owner_name: account!.name,
    };
  });

  return data;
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
  let allData: OfferWithOwnerName[] | undefined = [];
  for (const chain of chains) {
    allData = await getAllOfferData(chain);
    if (allData) {
      writeToFile(allData, chain, "allOffers");
    }
  }
  process.exit(0);
};

main();
