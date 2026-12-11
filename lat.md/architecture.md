# Architecture

System design of the Bitshares Astro UI: an Astro-built static site with React islands, shipped both as a web app and as an Electron desktop app, reading and writing the BitShares blockchain over Graphene RPC.

## Product overview

A multi-page decentralized exchange front end for BitShares, covering trading, pools, smartcoins, credit, governance, invoicing, social features and account settings.

The app talks directly to public BitShares nodes, signing transactions through the in-app transaction builder or a Beet wallet deep link.

## Runtime topology

Two processes in the desktop app: an Electron main process with Node privileges, and a sandboxed renderer running the Astro/React UI.

- The main process ([[src/background.ts]]) creates the window, serves `astroDist` through a privileged `file:` protocol handler, owns the tray, and answers IPC requests.
- The renderer is a normal web page; it only reaches Node through the `window.electron` bridge exposed by [[src/preload.ts]].
- The exact IPC surface and main-process responsibilities are documented in [[app-shell#Electron main process#IPC surface]].
- In web mode (`astro dev` / plain browser) the Electron bridge is absent, and features guarded by `window.electron` degrade gracefully.

## Rendering model

Astro generates static HTML; every interactive widget is a React island mounted with `client:only="react"`, so no React runs during SSG.

- [[src/layouts/Layout.astro]] is the page shell: it loads global styles, bootstraps the persisted theme from `localStorage` before first paint, mounts `ThemeProvider`, `CustomThemeStyle` and `SidebarRoot`, and enables Astro view transitions via `ClientRouter`.
- Each page in `src/pages` is a thin `.astro` file: frontmatter loads build-time collections with `getCollection`, then the template mounts one main React component plus `<PageHeader>` and `<PageFooter>`.
- React components read live state through nanostores (`useStore`) and talk to the chain through the modules in [[data-layer]].
- Shared UI conventions and the page-to-component map live in [[ui-components#Pages and layout]].

## Routing

File-based Astro routing: `src/pages/<name>.astro` becomes `/<name>.html` (`index.astro` becomes the app root) because `build.format` is `file`.

The Electron window loads `file://index.html` and in-app navigation happens through the view-transition router. Starlight serves the user documentation under `/docs/**` from `src/content/docs`.

## Data flow

Three layers feed the UI: live chain data, build-time snapshots and local persistent state.

1. **Live chain data** - nanoquery stores in [[data-layer]] call `Apis.instance(...)` ([[bts-ws#ApiInstances]]), shape results, and expose them as subscribable atoms; live variants keep WebSocket subscriptions open.
2. **Build-time snapshots** - asset, pool, fee and issuer JSON is fetched by scripts ([[data-pipeline]]) into `src/data/<chain>/`, declared as Astro collections in [[src/content.config.ts]], and passed into pages as props.
3. **Local state** - persistent nanostores in [[stores]] keep user preferences, favourites, invoices, themes and caches in `localStorage`.

Transaction construction flows the other way: components build operation JSON, then [[bts-chain#TransactionBuilder]] (or a Beet deep link from [[lib#Deep links]]) serializes, fees and signs it before broadcast.

## Chain domain types

[[src/types/chain.ts]] is the shared vocabulary for BitShares JSON objects passed between the chain layer, data layer and UI.

It models objects as an id plus open fields (`ChainObject`), with `Int64` for 64-bit values that arrive as decimal strings over JSON-RPC, and declares the commonly used shapes: accounts and authorities, assets with their dynamic and bitasset data, limit/call/settle orders, liquidity pools, proposals, HTLCs, vesting balances, workers, witnesses, committee members, credit offers/deals, global properties and transaction envelopes. Field names mirror the C++ core structs in `bitshares-core-develop`. Component- or feature-specific shapes stay local to their file and extend these base types.

## Chains and node selection

Two networks are supported, `bitshares` (mainnet) and `bitshares_testnet`, both defined in [[src/config/chains.ts]].

Each has a node list; the user can override the node on the Nodes page, persisted in [[stores#Node and connection stores]]. Chain-specific constants are keyed by these chain names throughout the app, and the ECC address prefix is switched per chain by [[bts-ws#ChainConfig]].

## Build and packaging

`astro build` emits the web app to `astroDist`, webpack bundles the Electron main and preload scripts into `app/`, and electron-builder packages installers.

- Astro config: [[astro.config.mjs]] (React + Starlight integrations, `publicDir` points at `src/data`, Tailwind via Vite).
- Electron bundling and dev start scripts are covered in [[app-shell#Build and dev scripts]].
- `app/` contains generated webpack output; it is build output, not a source of truth, so it is not annotated.

## Security model

The renderer is sandboxed with context isolation, no Node integration, denied popups and an external-URL allowlist.

Crypto operations that need Node's `Buffer` (blind accounts, password keys) run in the main process behind IPC.
