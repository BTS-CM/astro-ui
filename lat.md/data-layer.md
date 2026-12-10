# Data Layer

How the UI reads live blockchain data: nanoquery stores that wrap one chain RPC each, shared live subscriptions that push updates, and the React hooks that bind them to components.

Most modules live in `src/nanoeffects/` and follow the same shape: a plain async fetcher function, a store factory created by `nanoquery({ fetcher })`, and sometimes a "live" variant that keeps a node subscription open.

## Shared query helpers

Two helpers underpin every fetcher:

- [[src/nanoeffects/src/common.ts]] - `getObjects`, the batched `get_objects` wrapper used everywhere.
- [[src/nanoeffects/src/esquery.ts]] - `esSearch`, raw Elasticsearch queries against the public `es.bitshares.dev` proxy used for rankings and history.

## Market and DEX data

Order books, candles, trades, tickers and market rankings.

One-shot fetchers (`MarketOrderBook`, `MarketLimitOrders`, `MarketTradeHistory`, `MarketCandleHistory`) power the market page, while leaderboard-style effects (`TopMarkets`, `TopActiveMarkets`, `TopLimitOrderCreators`, `TopLimitOrderFillers`) rank activity through Elasticsearch.

## Account and user data

Account-centric reads for the wallet and account pages.

They include `FullAccountDetails`, `UserBalances`, `AccountHistory`, `AccountActivity`, `AccountLimitOrders`, `AccountReferences`, `AccountProposedTransactions`, `UserCustomAuthorities`, `UserSearch`, `UserTickets`, `VestingBalances`, the withdraw-permission pair (`WithdrawPermissionPayer`/`Reciever`), `BlockedAccounts`, `TopLifetimeMembers` and `AccountCount`.

## Governance data

`WorkerProposals` loads non-expired worker proposals for the governance screens.

## DeFi data

Credit, margin, settlement and same-T fund reads.

This domain covers `CreditOffers`, `CreditOffersByOwner`, `OfferDeals`, `AccountDeals`, `BorrowerDeals`, `LenderDeals`, `CollateralBids`, `SettlementFunds`, `AssetCallOrders`, `CallOrderHolders`, `UserCallOrders`, `FullSmartcoin`, `Smartcoins`, `SameTFunds` and its by-asset/by-owner variants, and `HTLC` for hash-time-locked contracts.

## Liquidity pool data

`LiquidityPools` loads every pool plus LP trading volume, and `TopPoolSwaps` ranks pools by swap count.

## Asset data

`Assets` (asset by symbol, pool asset details), `AssetExists`, `IssuedAssets` and `TopAssetHolders`.

## Social data

The forum and trollbox effects are the heaviest.

[[src/nanoeffects/Forum.ts]] handles topic/reply reads, name resolution and thread-catalog verification over the `custom_operations` plugin, and [[src/nanoeffects/Trollbox.ts]] owns channel/language catalogs, message decoding and sanitization, plugin probing and the channel stores.

## Explorer and ledger

Block and object lookups for the explorer and live blocks: `Explorer` (account/asset/object/block/transaction fetch plus stores), `Objects` (generic object stores), `MaxObjectID`, `BlockSignature`, `TopOperations` and `CurrentBlock`.

## System and network

Chain-wide data: `GlobalProperties`, `ChainParameters`, `Fees`, `Init` (restores the last user at startup) and `TopDonators`.

## Live subscriptions

Three modules keep a socket subscription open instead of fetching once:

- [[src/nanoeffects/DexLiveOrderBook.ts]] - order book, ticker, trades and balances for a market, batched at 500 ms; exported as `subscribeMarketOrderBook`.
- [[src/nanoeffects/DexAccountOrdersLive.ts]] - the current account's limit orders via ChainStore subscriptions.
- [[src/nanoeffects/BlocksLive.ts]] - recent blocks from `set_block_applied_callback` with lookback burst and gap healing; testnet falls back to main-process polling ([[app-shell#Electron main process#IPC surface]]).

They fan out through the ref-counted helper in [[lib#Live data fan-out]] and return unsubscribe functions.

## React hooks

`src/hooks` binds the data layer to React:

- [[src/hooks/useDexLiveSubscriptions.ts]] - `useDexOrderBookLive`, `useDexAccountOrdersLive`.
- [[src/hooks/useChainObjectsLive.ts]] - `useChainObjectsLive`, `useAccountBalancesLive` against ChainStore.
- [[src/hooks/useRecentBlocksLive.ts]] - capped, de-duplicated recent blocks.
- [[src/hooks/useMarketCandles.ts]] - OHLCV candles for a market.
- [[src/hooks/useSubscriptionGuard.ts]] - shared connection/visibility/staleness guard used by all subscription hooks.
- [[src/hooks/use-mobile.tsx]] - viewport breakpoint hook, and [[src/hooks/use-toast.ts]] - the toast store.
