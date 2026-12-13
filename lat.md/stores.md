# Stores

Client-side state for the app: nanostores atoms and maps, most persisted to `localStorage` with `@nanostores/persistent`, shared by React components via `useStore`.

Stores hold everything that is not chain data: preferences, caches, drafts and per-account bookkeeping. Live chain reads live in [[data-layer]] instead.

## Node and connection stores

[[src/stores/node.ts]] tracks the selected node, the configured node list, and derived url/chain atoms.

[[src/stores/connection.ts]] exposes `$connectionStatus`, fed by the Apis status callback and browser online/offline events; it drives reconnection guards and ChainStore invalidation ([[bts-chain#Chain store readiness]]).

## User session

[[src/stores/users.ts]] keeps the current user map (`$currentUser`), the persisted user list (`$userStorage`) and the last-account cache restored at startup by [[data-layer#System and network]]'s `Init` effect.

## Theme stores

The theming system has two stores: [[src/stores/theme.ts]] for the light/dark/system mode (with legacy-value migration) and [[src/stores/customTheme.ts]] for the full accent/theme model - presets, drafts, per-page overrides, import/export and CSS compilation. The theme model is consumed by [[lib#Theming and color]].

The custom theme store is split under [[src/stores/customTheme]] into types, built-in presets, accent resolvers and the persistent store with its actions, re-exported from the entry file.

## Visual preferences

[[src/stores/visuals.ts]] persists visual-effect settings (waves, aurora, particles, blur, IPFS gateway) and [[src/stores/homeSectionOrder.ts]] persists the draggable home-page section order.

## Favourites and history

Per-chain quick-access lists: [[src/stores/favourites.ts]] (favourite assets, users and trading pairs), [[src/stores/assetHistory.ts]] (recently used assets) and [[src/stores/searchHistory.ts]] (recent account searches). Each is capped and chain-keyed.

## Forum state

[[src/stores/forum.ts]] tracks hidden, viewed and watched forum topics per chain with pruning caps, backing the forum UI's moderation and read-state features.

## Blocklist

[[src/stores/blocklist.ts]] holds the user's blocked-account list (`$blockList`) plus the per-chain cached chain blocklist (`$userBlockList`) used to hide blocked users everywhere.

## Blind accounts

[[src/stores/blindAccounts.ts]] stores blind (stealth) account entries - label, chain, public key, encrypted WIF - with encrypted keys handled by [[app-shell#Electron main process#IPC surface]]'s main-process crypto.

## Invoices

[[src/stores/invoices.ts]] persists generated and received invoices together with their metadata (status, notes) for the invoice inventory pages.

## Inventory

[[src/stores/inventory.ts]] stores invoice line items and categories with barcode lookup helpers, used by the invoice creator.

## Pool tracker

[[src/stores/poolTracker.ts]] keeps the user's saved liquidity-pool tracking configurations per chain.
