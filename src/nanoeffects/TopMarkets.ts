import { nanoquery } from "@nanostores/query";

/** One row of the `/openexplorer/top_markets` response used by the UI. */
export interface TopMarket {
  pair: string;
  nb_operations: number;
  [key: string]: unknown;
}

// @lat: [[data-layer#Market and DEX data]]
const [createTopMarketsStore] = nanoquery({
  fetcher: async (chain) => {
    if (!window.electron) {
      console.log("No electron window found");
      return;
    }

    let topMarkets: TopMarket[] | null | undefined;
    try {
      topMarkets = await window.electron.fetchTopMarkets({ chain } as { chain: string });
    } catch (error) {
      console.log({ error });
    }

    return topMarkets ?? null;
  },
});

export { createTopMarketsStore };
