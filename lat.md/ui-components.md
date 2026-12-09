# UI Components

The React island layer: page shell, shared widgets, feature components grouped by domain, and the shadcn-style primitives they compose.

All components run client-side only (`client:only="react"` from Astro pages) and read state through nanostores. Props for chain data usually arrive from the Astro page's build-time collections.

## Conventions

Every component follows the same patterns:

- Data comes from `useStore(atom)` over [[stores]] or store factories from [[data-layer]].
- The current account is `$currentUser`; the active node is `$currentNode`/`$currentNodeUrl`.
- Translations use `i18n.t(key, { lng: locale.get() })` ([[i18n#Using translations]]).
- Forms commonly build operation JSON and hand it to [[ui-components#Shared widgets]]' `DeepLinkDialog` for Beet signing.
- Rows inside virtualized lists are memoized and receive stabilized props.

## Pages and layout

Routing is Astro file-based: each `src/pages/*.astro` file loads collections in its frontmatter and mounts exactly one main React component between `<PageHeader>` and `<PageFooter>`. The shell itself is [[src/layouts/Layout.astro]], documented in [[architecture#Rendering model]].

- The page-to-component pairing covers every feature area (e.g. `dex.astro` to `MarketOverlay`, `transfer.astro` to `Transfer`, `index.astro` to `Home`); the directory [[src/pages]] is the source of truth.
- Starlight docs are served from `src/content/docs` through the same build.

## Shared widgets

Cross-cutting components in `src/components/common` and the app chrome:

- Page chrome: [[src/components/PageHeader.jsx]] (nav sections, account menu), [[src/components/PageFooter.jsx]], [[src/components/AppSidebar.jsx]] (section navigation with per-section accents) and [[src/components/SidebarRoot.jsx]] (sidebar provider + mobile backdrop).
- Dialogs and rows: `DeepLinkDialog` (sign/broadcast via Beet, QR or TOTP), `ForceSettleDialog`, `TipDialog`, `ObjectJsonDialog`, `CardRow`, `CardRowPlaceholder`, `EmptyRow`, `StepIndicator`, `ExternalLink`, `HoverInfo`, `AssetFlag`, `AssetPermission`, `CurrentUser`.
- Providers: [[src/components/ThemeProvider.jsx]] (next-themes synced with the theme store) and [[src/components/CustomThemeStyle.jsx]] (injects compiled theme CSS).
- [[src/components/Avatar.tsx]] - the animated account avatar with a shared mouse/idle tracker.

## Account and wallet components

Components around the signed-in user: account pickers, portfolio views, transfers, vesting, HTLC, invoices and favourites.

Concretely: `CurrentUser`, `AccountSelect`, `AccountSearch`, `AccountLists`, `PortfolioBalances`, `PortfolioOpenOrders`, `PortfolioRecentActivity`, `Transfer`, `TimedTransfer`, `Vesting`, `CreateVestingBalance`, `WithdrawPermissions`, `WithdrawDialog`, `HTLC`, `HtlcCreateDialog`, `BlindAccounts`, `BlindTransfers`, `ChangePassword`, `CreateAccount`, `LTM`, `Favourites`, `MonthlyReferrer`, `Inventory`, `InvoiceCreator`, `InvoiceStorage`, `PayInvoice`.

## Trading and market components

The trading surface: market page, order forms, pair pickers, instant trade, barter and issuer tools.

Specifically [[src/components/Market.jsx]] (market page wiring), [[src/components/MarketOrder.jsx]] (limit-order form), [[src/components/MarketOverlay.jsx]] (asset pair picker), [[src/components/InstantTrade.jsx]], [[src/components/Barter.jsx]], [[src/components/Featured.jsx]], `MarketPlaceholder`, `DexLiveFooterCard`, `DexSubscriptionErrorDialog`, `IssuedAssets`, `AssetIssuerActions`, `PublishFeed` and `CreateUIA`.

## Market detail components

`src/components/Market` holds the composable market page pieces:

- `Market/AssetDropDownCard.jsx` and `Market/CollateralDropDownCard.jsx` - searchable asset pickers.
- `Market/LimitOrderCard.jsx` (order form with expiry and OSO options), `Market/LimitOrderWizard.jsx` (buy into existing orders), `Market/MarketAssetCard.jsx`, `Market/MarketOrderCard.jsx` (order book with depth shading), `Market/MarketSummaryTabs.jsx` and `Market/Sparkline.jsx`.
- `Market/Contents/*` and `Market/Summary/*` - trade history, my trades, my open orders and their table renderers.
- `Market/PoolDialogs.jsx` - pools involving the pair.

## Instant trade and charts

`src/components/InstantTrade` adds charting on top of the swap form: `InstantTrade/CandleChart.jsx` (candles with indicators and drawing tools) and `InstantTrade/DepthChart.jsx` (order-book depth). Both use `@pairlens/fast-financial-charts`.

## DeFi components

Credit, pools, settlement and smartcoins:

- Credit: `CreditBorrow`, `CreditDeals`, `CreditOffer`, `CreditOfferEditor`, `CreditOffers`, `EditCreditDeal`.
- Pools: `CreatePool`, `PoolList`, `PoolStake`, `CustomPoolOverview`, `CustomPoolTracker`, `SimpleSwap`, `SameTFunds`, `TFundUser`.
- Settlement and margin: `Settlement`, `SettlementBids`, `CallOrders`, `Smartcoins`, `CreateSmartcoin`.

## Smartcoin detail components

`src/components/Smartcoin` breaks the smartcoin page into smaller cards.

The set: `CDPForm` (borrow/repay with locked fields and ratio slider), `DataCards` (order book, call orders, settlements, price feeds), `SmartcoinRows` (virtualized rows), `UsrMarginPositionCard`, `SettlementFundCard`, `RisksCard`, `AboutAssetCard`, `SmartcoinOptionsSection` and `PlaceholderForm`. [[src/components/Smartcoin.jsx]] composes them.

## Governance components

The governance screens for voting, witnesses, committee, worker proposals, proposals, custom authorities and tickets.

They are `Voting`, `Witnesses`, `CommitteeMembers`, `CommitteeParams` (editable chain parameters), `WitnessCommittee` (witness/committee create/update), `WorkerProposal` (worker creation), `Proposals`, `CustomAuthorities`, `CustomAuthorityRestrictions`, `CreateTicket` and `TicketLeaderboard`.

## Social components

Forum and chat: `Forum`, `ForumThread`, `ForumEditor`, `ForumMarkdown`, `Trollbox`, `TrollboxFooter`, `TrollboxAttachDialog` and `TrollboxRisks`. Storage goes through [[bts-serializer#Custom plugin operations]] and reads through [[data-layer#Social data]].

## Settings and theming components

`Nodes`, `BlockedUsers`, `LanguageSelector`, `ConfigureVisuals`, `ThemeCustomizer`, `PageThemes` and `WaveBackground`, backed by [[stores#Theme stores]] and [[lib#Theming and color]].

## Asset creation forms

`src/components/asset-form` is the reusable form kit for UIA/smartcoin creation and editing.

It contains `AuthorityListsSection`, `AuthorityRow`, `ExtensionsSection`, `MarketFilteringSection`, `MarketsRow`, `MediaRow`, `NFTSection`, `PermissionsFlagsPanel`, `SectionHeader`, `SummaryRow` and the hooks `useDebouncedFormInputs`, `useDescriptionSerializer`, `usePermissionFlagCascade`, all re-exported from `asset-form/index.js`.

## Airdrop components

`airdrop/AirdropCalculate` (the airdrop planner backed by [[lib#Airdrop engine]]), `airdrop/AirdropRecipientInput`, `airdrop/AlgoGeometryView` (3-D geometry of drawn tickets) and `airdrop/AlgoMathExplanation`/`airdrop/WinnerDetailDialog` (per-winner math breakdown).

## Home components

`Home.jsx` renders the sortable dashboard of sections, and `home/Hero.jsx` is the branded hero header.

## Blockchain overview components

`Explorer` (account/asset/object/block/transaction lookup), `LiveBlocks` (recent blocks feed), `NetworkFees`, `BlockchainTopMarkets`, `BlockchainTopOperations` and `BlockchainTopPools`.

## UI primitives

`src/components/ui` is the shadcn-style primitive set; each file exports a family of styled parts (e.g. `dialog.jsx` exports `Dialog`, `DialogContent`, `DialogHeader`, ...).

It is built mostly on the unified `radix-ui` package, `@base-ui/react`, `cmdk`, `vaul`, `sonner`, `recharts`, `embla-carousel-react` and `react-resizable-panels`. Project-specific tweaks exist in a few primitives:

- `slider.jsx` - theme-role color variants.
- `dialog.jsx` - translucent blurred glass with accent gradients.
- `hover-card.jsx` - maximal z-index for canvas overlays.
- `chart.jsx` - sanitized color injection.
- `toast.jsx` / `toaster.jsx` / `use-toast.js` and `sonner.jsx` - the two toast systems.
- `theme-selector.jsx` and `theme-toggle.jsx` - app widgets for the theme stores.
