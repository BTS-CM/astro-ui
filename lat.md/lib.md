# Lib

Shared helper modules in `src/lib`: formatting and chain math, market price math, the airdrop engine, forum/trollbox content plumbing, theming, deep links, QR payloads and small generic utilities.

These modules are deliberately UI-agnostic where possible so both React components and nanoeffects can use them. i18n lives in [[i18n]] instead.

## Formatting and chain helpers

[[src/lib/common.ts]] is the most widely imported helper set.

It covers satoshi conversion (`humanReadableFloat`, `blockchainFloat`), price trimming, relative time, clipboard, debouncing, array chunking, market orientation and the Graphene permission/flag bitmask helpers (`getFlagBooleans`, `getFlags`, `getPermissions`, `permission_flags`). [[src/lib/constants.ts]] adds percentage constants, chain symbols and the fee-percentage formatter.

## Operation metadata

Operation ids are described by three aligned modules.

[[src/lib/opTypes.ts]] maps id to name, source field and a "virtual" marker; [[src/lib/opDescriptions.ts]] holds short tooltip text; [[src/lib/beautify.ts]] turns a raw operation into localized display rows, dispatching by operation id to the family formatters (transfer, trading, assets, accounts, governance, pools, credit, HTLC, social, misc) under [[src/lib/beautify]]. [[src/lib/BitShares.ts]] extracts the account and asset ids an operation references so they can be prefetched. The id tables must stay aligned with [[bts-chain#Object model helpers]].

## Market math

[[src/lib/market.ts]] contains trading-pair helpers: precision truncation, satoshi rounding and `evaluateTradingPair`, which converts a real price into a reduced base/quote fraction at the pair's precision (using bignumber.js).

## Airdrop engine

[[src/lib/airdrop.ts]] builds weighted recipient leaderboards (by asset, tickets or call-order collateral), parses recipient lists, computes per-recipient amounts and estimates transfer batches and fees offline. It is driven by the algorithms in [[lib#Airdrop algorithms]] and rendered by [[ui-components#Airdrop components]].

## Airdrop algorithms

[[src/lib/airdropAlgos.ts]] implements the deterministic, signature-seeded lotteries that draw ticket numbers on a Morton cube and map them back to leaderboard holders.

The algorithms are forward/reverse/pi/cubed arithmetic walks, a hash PRNG, a golden-ratio lattice and geometric walks. `CUBE_TICKETS` must stay in sync with airdrop.ts.

## Forum content

Forum payload handling is split in two: validation and thread identity in forumPost.ts, rendering safety in forumMarkdown.ts.

[[src/lib/forumPost.ts]] validates topic/reply shapes and derives thread catalogs from `(author, thread key)` hashes, while [[src/lib/forumMarkdown.ts]] defines the sanitized markdown pipeline (rehype-sanitize schema and attribute stripping) used to render posts.

## Trollbox attachments

[[src/lib/trollboxAttach.ts]] validates trollbox attachment payloads (asset, pair, pool, offer, barter) against trusted lists and resolves their display metadata. [[src/lib/customRemove.ts]] builds the custom-operation transaction that deletes a stored trollbox/forum key.

## Theming and color

Three layers translate theme colors into the UI: palette math, semantic CSS variables and inline React styles.

[[src/lib/tailwindPalette.ts]] does hex/HSL math, contrast and shadcn variable derivation; [[src/lib/accentVars.ts]] emits semantic accent CSS variables with WCAG-checked foregrounds; [[src/lib/accentStyles.ts]] builds inline React style objects for nav, cards, brand and status accents. The theme model itself lives in [[stores#Theme stores]].

## Reward and donation config

[[src/config/donations.ts]] holds the constants for the monthly-referrer donation reward: target account, fallback referrers per chain, donation asset and lookback window. It is consumed by the Monthly Referrer page and the faucet referrer override.

## Deep links

[[src/lib/deeplink.ts]] builds Beet wallet requests for unsigned transactions (`generateDeepLink`) and the TOTP-encrypted Beet vault variant (`generateTotpDeepLink`, `encryptForBeetVault`), used by [[ui-components#Shared widgets]]' `DeepLinkDialog` and [[app-shell#Electron main process#IPC surface]].

## QR codes

[[src/lib/qr.ts]] builds an unsigned transaction object (`generateQRContents`) suitable for QR encoding, parallel to deep links but without Beet-specific wrapping.

## Blind account client

[[src/lib/blindAccounts.ts]] wraps the main-process blind-account crypto over IPC (`suggestBrainKey`, `accountFromBrainKey`, `accountFromWif`, `encrypt`, `decrypt`) and adds a pure password-strength estimator. The Electron side is [[app-shell#Electron main process#IPC surface]]; storage is [[stores#Blind accounts]].

## Live data fan-out

[[src/lib/liveShare.ts]] ref-counts one live push subscription (`subscribeSharedTopic`) across many subscribers, replays the latest value to late joiners, and exposes a hidden-tab guard (`shouldSkipBackgroundWork`). Used by [[data-layer#Live subscriptions]] and the hooks built on them.

## Astro data cache

[[src/lib/cache.ts]] provides typed getters over the build-time content collections (`getAsset`, `getPool`, `getAllAssets`, `getFeeSchedule`, ...) for both chains. Only valid during SSG; the collections themselves are defined in [[data-pipeline#Content collections]].

## External store snapshots

[[src/lib/externalStore.ts]] provides `getServerSnapshot<T>()`, the single shared server snapshot used by `useSyncExternalStore` call sites.

The app is client-only, so the value is never observed during SSG; it returns the historical runtime value `true` behind one documented cast instead of repeating `true as unknown as T` in dozens of components.

## Stability helpers

[[src/lib/stableData.ts]] supplies referential-stability comparators (`listEqual`, `recordEqual`, `stableArray`, `stableMergeTail`, `stableRecord`) so polled lists keep their previous identity when nothing changed and React skips re-rendering.

## Utilities

Small shared helpers grouped by purpose.

[[src/lib/utilities.ts]] holds `hashCode`, `getContrast` and a seeded `RNG`; [[src/lib/validation.ts]] account name/password checks and border styling; [[src/lib/pages.ts]] the canonical themable page list; [[src/lib/dexHash.ts]] `filterNodeDomain` for node URL display; [[src/lib/donorBadge.ts]] donor badge ranks and class names; and [[src/lib/utils.ts]] is the `cn` re-export shim.

## Window chrome

[[src/lib/windowTitle.ts]] resolves the localized page title from the route and pushes window title, tray tooltip, notification title and menu labels to Electron. It is driven by [[i18n#Window and OS chrome]].
