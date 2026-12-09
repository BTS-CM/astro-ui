# Data Pipeline

Build-time data: Node scripts that snapshot chain state into JSON under `src/data/<chain>/`, the Astro content collections that expose it to pages, and the npm scripts that run them.

The UI needs asset, pool and fee data before any wallet connects, so it is fetched ahead of time and shipped with the app. Live reads happen at runtime through [[data-layer]] instead.

## Asset snapshots

These scripts build and enrich the asset cache:

- [[src/data/fetchAssets.js]] - walks `1.3.x` objects up to the max id and writes `allAssets.json` plus a compact `minAssets.json`.
- [[src/data/fetchBitassetData.js]] - fetches every `2.4.x` bitasset object, rewrites the asset files with bitasset back-references and writes `minBitassetData.json`.
- [[src/data/fetchDynamicData.js]] - fetches `2.3.x` dynamic data for every asset into `dynamicData.json`.
- [[src/data/fetchAssetIssuers.js]] - resolves unique issuers into `assetIssuers.json` with an LTM flag.
- [[src/data/filterAssets.js]] - extracts only assets referenced by pools into `poolAssets.json`.

## Pool snapshots

[[src/data/fetchPools.js]] loads every liquidity pool through [[data-layer#Liquidity pool data]], resolves the involved asset symbols and writes `allPools.json`, `pools.json` and a compact `minPools.json`.

## Fee snapshot

[[src/data/fetchFees.js]] reads the global parameters object `2.0.0` and writes the current fee schedule (`fees.json`) as `[opId, feeParams]` tuples.

## Credit and settlement snapshots

[[src/data/fetchCreditOffers.js]] (all `1.21.x` offers annotated with owner names), [[src/data/fetchCreditDeals.js]] (all `1.22.x` deals) and [[src/data/fetchLatestSettlementOrder.js]] (highest `1.4.x` settlement order) snapshot the DeFi data used by build-time pages.

## Content collections

[[src/content.config.ts]] declares one Astro collection per JSON file and chain (`btsAllAssets`, `testAllAssets`, `btsFees`, ...) via `file()` loaders.

Inline parsers reshape fees and filter disabled offers. It also mounts the Starlight `docs` collection. Pages consume them with `getCollection` and [[lib#Astro data cache]]'s typed getters.

## Running the pipeline

`npm run initData` runs the fetchers in dependency order (pools, fees, assets, dynamic data, issuers, bitasset data, offers); `refreshData` wipes `src/data/<chain>` first.

The `erase*` scripts remove individual caches. Because each script calls `main()` at import, they are meant to be executed with bun/node, not imported.
