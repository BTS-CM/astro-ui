import { nanoquery } from "@nanostores/query";
import type { AccountHistoryQuery } from "@/types/electron";

// @lat: [[data-layer#Account and user data]]
/**
 * Fetch account history from external elasticsearch server
 * @param chain
 * @param accountID
 * @param from (optional) from which index to fetch
 * @param size (optional) how many items to fetch
 * @param from_date (optional) from which date to fetch
 * @param to_date (optional) to which date to fetch
 * @param sort_by (optional) sort by which field
 * @param type (optional) type of data to fetch
 * @param agg_field (optional) aggregate field
 *
 * @returns Resposne containing account history
 */
async function getAccountHistory(
  chain: string,
  accountID: string,
  from?: number,
  size?: number,
  from_date?: string,
  to_date?: string,
  sort_by?: string,
  type?: string,
  agg_field?: string
): Promise<unknown> {
  return new Promise<unknown>(async (resolve, reject) => {
    if (!window.electron) {
      console.log("No electron window found");
      reject(new Error("No electron window found"));
      return;
    }

    let historyJSON: unknown;
    try {
      historyJSON = await window.electron.fetchAccountHistory({
        chain,
        accountID,
        from,
        size,
        from_date,
        to_date,
        sort_by,
        type,
        agg_field,
      } as AccountHistoryQuery);
    } catch (error) {
      console.log({ error });
    }

    if (!historyJSON) {
      reject(new Error("Account history not found"));
      return;
    }

    resolve(historyJSON);
  });
}

const [createAccountHistoryStore] = nanoquery({
  fetcher: async (...args: unknown[]) => {
    const chain = args[0] as string;
    const accountID = args[1] as string;

    let response: unknown;
    try {
      response = await getAccountHistory(chain, accountID);
    } catch (error) {
      console.log({ error });
    }

    return response ?? null;
  },
});

export { createAccountHistoryStore, getAccountHistory };
