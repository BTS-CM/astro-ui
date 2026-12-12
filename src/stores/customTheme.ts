import { persistentMap } from "@nanostores/persistent";
import { atom } from "nanostores";
import { buildThemeCss, hexToHsl } from "@/lib/tailwindPalette.ts";

// localStorage key holding the compiled CSS of the active theme. Read by the
// blocking inline <head> script so themes apply before first paint (no FOUC),
// exactly like the light/dark class toggle. NOTE: this must NOT start with the
// persistentMap prefix ("customTheme:"), otherwise the map would ingest it as a
// phantom store key.
export const ACTIVE_CSS_KEY = "btsThemeActiveCss";

// The authoritative current page slug, published by PageHeader (not guessed
// from the URL). Used to resolve per-page theme overrides.
export const $currentPage = atom<string>("index");
// @lat: [[stores#Theme stores]]
export function setCurrentPage(slug: string) {
  if (slug) $currentPage.set(slug);
}

// Canonical nav section ids (shared by PageHeader & AppSidebar). AppSidebar
// maps its local keys onto these.
export const NAV_SECTIONS = [
  "exchanging",
  "transfer",
  "debt",
  "assetCreation",
  "account",
  "blockchain",
  "governance",
  "invoicing",
  "liquidityPools",
  "community",
  "settings",
] as const;

export type NavSection = (typeof NAV_SECTIONS)[number];

export type PaletteRef = { hex: string };

// A two-color accent used by gradients (bars, hero, section backgrounds).
// Values are hex color strings (e.g. "#06b6d4").
export type AccentPair = { primary: string; secondary: string };

// A three-color accent used by page components (primary/secondary/tertiary).
export type AccentTriple = { primary: string; secondary: string; tertiary: string };

// Status roles used by data components (buy/sell, success/danger, etc.).
export const STATUS_ROLES = ["success", "danger", "warning", "info"] as const;
export type StatusRole = (typeof STATUS_ROLES)[number];

export const THEME_NAME_MAX_LENGTH = 24;
const THEME_NAME_RE = /^[a-zA-Z0-9 ]*$/;

// @lat: [[stores#Theme stores]]
export function isValidThemeName(name: string): boolean {
  return name.trim().length > 0 && name.length <= THEME_NAME_MAX_LENGTH && THEME_NAME_RE.test(name);
}

export type CustomTheme = {
  id: string;
  name: string;
  baseMode: "light" | "dark";
  seed: PaletteRef;
  tokenOverrides: Record<string, PaletteRef>;
  // Brand pair drives the hero panel + page-header backdrop.
  brand?: AccentPair | undefined;
  // Sparse per-section overrides; when unset a section (and its item cards) use
  // their built-in defaults, so an untouched theme looks identical to before.
  sectionAccents?: Partial<Record<NavSection, AccentPair>>;
  // Status role -> palette color name.
  statusAccents?: Partial<Record<StatusRole, string>>;
  // Per-page accent-role overrides (page components: primary/secondary/tertiary).
  pageAccents?: Record<string, AccentTriple> | undefined;
  // Optional single accent applied to all pages that lack a per-page override.
  globalAccent?: AccentTriple | undefined;
  // Optional dark-mode variants (SYS-03): when set, the dark-mode accent roles
  // use these instead of the light triples. Absence means "same in both modes"
  // (current behaviour for all presets) — never a fallback to defaults.
  darkPageAccents?: Record<string, AccentTriple> | undefined;
  darkStatusAccents?: Partial<Record<StatusRole, string>> | undefined;
  // True while the theme is a draft — not yet persisted to storage.
  draft?: boolean;
};

// Brand pair (hero + header backdrop) — matches the original indigo→fuchsia.
export const DEFAULT_BRAND: AccentPair = { primary: "#6366f1", secondary: "#d946ef" };

// Analogous colour neighbours (hex values) used to derive a pleasant
// secondary/tertiary from a single seed colour.
const SECONDARY_HEX: Record<string, string> = {
  "#64748b": "#6b7280", "#6b7280": "#71717a", "#71717a": "#64748b",
  "#ef4444": "#f97316", "#f97316": "#f59e0b", "#f59e0b": "#f97316",
  "#eab308": "#f59e0b", "#84cc16": "#22c55e", "#22c55e": "#10b981",
  "#10b981": "#14b8a6", "#14b8a6": "#06b6d4", "#06b6d4": "#0ea5e9",
  "#0ea5e9": "#3b82f6", "#3b82f6": "#6366f1", "#6366f1": "#8b5cf6",
  "#8b5cf6": "#d946ef", "#a855f7": "#8b5cf6", "#d946ef": "#ec4899",
  "#ec4899": "#f43f5e", "#f43f5e": "#ef4444",
};
const TERTIARY_HEX: Record<string, string> = {
  "#64748b": "#71717a", "#6b7280": "#64748b", "#71717a": "#6b7280",
  "#ef4444": "#f59e0b", "#f97316": "#eab308", "#f59e0b": "#eab308",
  "#eab308": "#84cc16", "#84cc16": "#10b981", "#22c55e": "#14b8a6",
  "#10b981": "#06b6d4", "#14b8a6": "#0ea5e9", "#06b6d4": "#3b82f6",
  "#0ea5e9": "#6366f1", "#3b82f6": "#8b5cf6", "#6366f1": "#d946ef",
  "#8b5cf6": "#a855f7", "#a855f7": "#d946ef", "#d946ef": "#f43f5e",
  "#ec4899": "#ef4444", "#f43f5e": "#f97316",
};

// Per-section accent pairs mirror the original Home SECTION_STYLES gradients.
export const DEFAULT_SECTION_ACCENTS: Record<NavSection, AccentPair> = {
  exchanging: { primary: "#06b6d4", secondary: "#3b82f6" },
  transfer: { primary: "#0ea5e9", secondary: "#3b82f6" },
  debt: { primary: "#10b981", secondary: "#14b8a6" },
  assetCreation: { primary: "#8b5cf6", secondary: "#d946ef" },
  account: { primary: "#10b981", secondary: "#0ea5e9" },
  blockchain: { primary: "#64748b", secondary: "#6b7280" },
  governance: { primary: "#6366f1", secondary: "#8b5cf6" },
  invoicing: { primary: "#f59e0b", secondary: "#f97316" },
  liquidityPools: { primary: "#06b6d4", secondary: "#14b8a6" },
  community: { primary: "#ec4899", secondary: "#8b5cf6" },
  settings: { primary: "#8b5cf6", secondary: "#f43f5e" },
};

// Status defaults (conventional colors).
export const DEFAULT_STATUS: Record<StatusRole, string> = {
  success: "#10b981",
  danger: "#ef4444",
  warning: "#f59e0b",
  info: "#0ea5e9",
};

// Per-page default accent triples (primary/secondary/tertiary), captured from
// each page's original hardcoded palette so the default look is preserved once
// a page is migrated to the accent-var system. Entries are added as each page
// is migrated; unlisted pages fall back to the brand pair.
export const PAGE_ACCENTS: Record<string, AccentTriple> = {
  instant_trade: { primary: "#f59e0b", secondary: "#3b82f6", tertiary: "#f97316" },
  pool: { primary: "#06b6d4", secondary: "#3b82f6", tertiary: "#6366f1" },
  stake: { primary: "#a855f7", secondary: "#8b5cf6", tertiary: "#6366f1" },
  invoice_inventory: { primary: "#10b981", secondary: "#f43f5e", tertiary: "#14b8a6" },
  tfund_user: { primary: "#8b5cf6", secondary: "#3b82f6", tertiary: "#f59e0b" },
  offereditor: { primary: "#8b5cf6", secondary: "#6366f1", tertiary: "#14b8a6" },
  stored_invoices: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#3b82f6" },
  smartcoins: { primary: "#6366f1", secondary: "#06b6d4", tertiary: "#8b5cf6" },
  create_invoice: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  tfunds: { primary: "#f43f5e", secondary: "#14b8a6", tertiary: "#3b82f6" },
  proposals: { primary: "#6366f1", secondary: "#06b6d4", tertiary: "#f59e0b" },
  pay_invoice: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  create_vesting: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  borrow: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  htlc: { primary: "#f43f5e", secondary: "#10b981", tertiary: "#14b8a6" },
  create_pool: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
  withdraw_permissions: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#14b8a6" },
  vote: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  witnesses: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  committee: { primary: "#8b5cf6", secondary: "#6366f1", tertiary: "#a855f7" },
  committee_parameters: { primary: "#7c3aed", secondary: "#8b5cf6", tertiary: "#6366f1" },
  governance: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  create_ticket: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  deals: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  offers: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  smartcoin: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
  dex: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
  order: { primary: "#f59e0b", secondary: "#0ea5e9", tertiary: "#6366f1" },
  offer: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
  settlement: { primary: "#0e7490", secondary: "#06b6d4", tertiary: "#0ea5e9" },
  settlement_bids: { primary: "#0e7490", secondary: "#06b6d4", tertiary: "#0ea5e9" },
  "portfolio-open-orders": { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
  "portfolio-recent-activity": { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#6366f1" },
  "portfolio-balances": { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  featured: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
  barter: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  vesting: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  AccountLists: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  ltm: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  create_worker: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  uia: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  create_account: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  issuedAssets: { primary: "#f43f5e", secondary: "#0ea5e9", tertiary: "#f59e0b" },
  "blocked-users": { primary: "#f43f5e", secondary: "#0ea5e9", tertiary: "#f59e0b" },
  favourites: { primary: "#f59e0b", secondary: "#0ea5e9", tertiary: "#6366f1" },
  ticket_leaderboard: { primary: "#f59e0b", secondary: "#0ea5e9", tertiary: "#6366f1" },
  transfer: { primary: "#8b5cf6", secondary: "#6366f1", tertiary: "#d946ef" },
  timed_transfer: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
  create_smartcoin: { primary: "#8b5cf6", secondary: "#6366f1", tertiary: "#d946ef" },
  custom_pool_tracker: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#d946ef" },
  custom_pool_overview: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#d946ef" },
  blocks: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#d946ef" },
  pools: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#d946ef" },
  configure_visuals: { primary: "#8b5cf6", secondary: "#6366f1", tertiary: "#d946ef" },
  airdrop_calculate: { primary: "#8b5cf6", secondary: "#d946ef", tertiary: "#6366f1" },
  "top-operations": { primary: "#10b981", secondary: "#0ea5e9", tertiary: "#8b5cf6" },
  // Phase 3 (PG-020): previously uncatalogued slugs. Triples are derived from
  // each page's nav-section identity (same families as DEFAULT_SECTION_ACCENTS)
  // instead of the slate brandTriple fallback they rendered before, so these
  // pages carry deliberate colour on the default theme. Catalogue entries only
  // affect the pristine "default" theme (see resolvePageAccent).
  "call-orders": { primary: "#10b981", secondary: "#0ea5e9", tertiary: "#14b8a6" },
  change_password: { primary: "#8b5cf6", secondary: "#f43f5e", tertiary: "#a855f7" },
  explorer: { primary: "#64748b", secondary: "#6b7280", tertiary: "#94a3b8" },
  forum: { primary: "#8b5cf6", secondary: "#ec4899", tertiary: "#a855f7" },
  index: { primary: "#6366f1", secondary: "#d946ef", tertiary: "#8b5cf6" },
  monthly_referrer: { primary: "#0ea5e9", secondary: "#3b82f6", tertiary: "#06b6d4" },
  network_fees: { primary: "#38bdf8", secondary: "#0ea5e9", tertiary: "#64748b" },
  page_themes: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#8b5cf6" },
  publish_feed: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  "top-markets": { primary: "#06b6d4", secondary: "#3b82f6", tertiary: "#0ea5e9" },
  "top-pools": { primary: "#06b6d4", secondary: "#14b8a6", tertiary: "#0ea5e9" },
  trollbox: { primary: "#ec4899", secondary: "#8b5cf6", tertiary: "#d946ef" },
  blind_transfers: { primary: "#0ea5e9", secondary: "#3b82f6", tertiary: "#06b6d4" },
  custom_authorities: { primary: "#10b981", secondary: "#0ea5e9", tertiary: "#14b8a6" },
  nodes: { primary: "#64748b", secondary: "#6b7280", tertiary: "#94a3b8" },
  theme_customizer: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
};

// Canonical nav section per Astro page slug. Sidebar item slugs that differ
// from page slugs are normalized here (e.g. swap→pool, lend→offereditor).
// Used to give every page section-appropriate hues on non-default themes.
export const PAGE_SECTIONS: Record<string, NavSection> = {
  dex: "exchanging",
  instant_trade: "exchanging",
  barter: "exchanging",
  tfund_user: "exchanging",
  "top-markets": "exchanging",
  order: "exchanging",
  pool: "liquidityPools",
  stake: "liquidityPools",
  pools: "liquidityPools",
  custom_pool_tracker: "liquidityPools",
  custom_pool_overview: "liquidityPools",
  "top-pools": "liquidityPools",
  create_pool: "liquidityPools",
  transfer: "transfer",
  timed_transfer: "transfer",
  withdraw_permissions: "transfer",
  htlc: "transfer",
  create_vesting: "transfer",
  blind_transfers: "transfer",
  airdrop_calculate: "transfer",
  monthly_referrer: "transfer",
  borrow: "debt",
  offereditor: "debt",
  smartcoins: "debt",
  smartcoin: "debt",
  settlement_bids: "debt",
  tfunds: "debt",
  publish_feed: "debt",
  settlement: "debt",
  offer: "debt",
  "call-orders": "debt",
  offers: "debt",
  deals: "debt",
  uia: "assetCreation",
  create_smartcoin: "assetCreation",
  issuedAssets: "assetCreation",
  "portfolio-balances": "account",
  "portfolio-open-orders": "exchanging",
  "portfolio-recent-activity": "account",
  proposals: "account",
  favourites: "account",
  vesting: "account",
  custom_authorities: "account",
  AccountLists: "account",
  explorer: "blockchain",
  blocks: "blockchain",
  "top-operations": "blockchain",
  network_fees: "blockchain",
  trollbox: "community",
  forum: "community",
  vote: "governance",
  witnesses: "governance",
  committee: "governance",
  committee_parameters: "governance",
  governance: "governance",
  create_worker: "governance",
  create_ticket: "governance",
  ticket_leaderboard: "governance",
  invoice_inventory: "invoicing",
  create_invoice: "invoicing",
  pay_invoice: "invoicing",
  stored_invoices: "invoicing",
  create_account: "settings",
  ltm: "settings",
  change_password: "settings",
  nodes: "settings",
  "blocked-users": "settings",
  configure_visuals: "settings",
  theme_customizer: "settings",
  page_themes: "settings",
  index: "settings",
  featured: "exchanging",
};

// @lat: [[stores#Theme stores]]
// Section-derived triple: the theme's pair for the page's nav section plus a
// tertiary from the neighbor table. Gives every mapped page distinct,
// section-appropriate hues on every theme without per-preset data entry.
function resolveSectionTriple(theme: CustomTheme, section: NavSection): AccentTriple {
  const pair = resolveSectionAccent(theme, section);
  return {
    primary: pair.primary,
    secondary: pair.secondary,
    tertiary: TERTIARY_HEX[pair.primary] || pair.secondary,
  };
}

// @lat: [[stores#Theme stores]]
// Fallback triple derived from the brand pair for pages not yet catalogued.
function brandTriple(theme: CustomTheme): AccentTriple {
  if (theme?.brand) {
    return {
      primary: theme.brand.primary,
      secondary: theme.brand.secondary,
      tertiary: TERTIARY_HEX[theme.brand.primary] || theme.brand.secondary,
    };
  }
  const seedHex = theme?.seed?.hex || DEFAULT_BRAND.primary;
  return {
    primary: seedHex,
    secondary: SECONDARY_HEX[seedHex] || seedHex,
    tertiary: TERTIARY_HEX[seedHex] || SECONDARY_HEX[seedHex] || seedHex,
  };
}

// Per-item accent pairs, migrated verbatim from the original Home ITEM_ACCENTS,
// so each card keeps its exact default color unless its section is customized.
export const DEFAULT_ITEM_ACCENTS: Record<string, AccentPair> = {
  dex: { primary: "#6366f1", secondary: "#06b6d4" },
  instant_trade: { primary: "#f59e0b", secondary: "#f97316" },
  swap: { primary: "#3b82f6", secondary: "#6366f1" },
  stake: { primary: "#06b6d4", secondary: "#0ea5e9" },
  barter: { primary: "#0ea5e9", secondary: "#3b82f6" },
  tfund_user: { primary: "#10b981", secondary: "#14b8a6" },
  transfer: { primary: "#0ea5e9", secondary: "#3b82f6" },
  timed_transfer: { primary: "#06b6d4", secondary: "#0ea5e9" },
  withdraw_permissions: { primary: "#3b82f6", secondary: "#6366f1" },
  htlc: { primary: "#8b5cf6", secondary: "#a855f7" },
  create_vesting: { primary: "#d946ef", secondary: "#ec4899" },
  borrow: { primary: "#10b981", secondary: "#14b8a6" },
  lend: { primary: "#f59e0b", secondary: "#f97316" },
  smartcoins: { primary: "#6366f1", secondary: "#06b6d4" },
  settlement_bids: { primary: "#f43f5e", secondary: "#f59e0b" },
  tfunds: { primary: "#f43f5e", secondary: "#ef4444" },
  portfolio_balances: { primary: "#10b981", secondary: "#14b8a6" },
  portfolio_open_orders: { primary: "#06b6d4", secondary: "#0ea5e9" },
  favourites: { primary: "#f59e0b", secondary: "#eab308" },
  issued_assets: { primary: "#8b5cf6", secondary: "#a855f7" },
  offers: { primary: "#0ea5e9", secondary: "#3b82f6" },
  deals: { primary: "#3b82f6", secondary: "#6366f1" },
  vesting: { primary: "#d946ef", secondary: "#ec4899" },
  proposals: { primary: "#f43f5e", secondary: "#ef4444" },
  blocks: { primary: "#64748b", secondary: "#6b7280" },
  custom_pool_tracker: { primary: "#14b8a6", secondary: "#06b6d4" },
  pools: { primary: "#06b6d4", secondary: "#0ea5e9" },
  vote: { primary: "#6366f1", secondary: "#8b5cf6" },
  witnesses: { primary: "#f59e0b", secondary: "#f97316" },
  committee: { primary: "#10b981", secondary: "#14b8a6" },
  committee_parameters: { primary: "#8b5cf6", secondary: "#a855f7" },
  governance: { primary: "#8b5cf6", secondary: "#a855f7" },
  create_worker: { primary: "#0ea5e9", secondary: "#3b82f6" },
  create_ticket: { primary: "#d946ef", secondary: "#ec4899" },
  ticket_leaderboard: { primary: "#f43f5e", secondary: "#ef4444" },
  invoice_inventory: { primary: "#f59e0b", secondary: "#f97316" },
  create_invoice: { primary: "#06b6d4", secondary: "#0ea5e9" },
  pay_invoice: { primary: "#10b981", secondary: "#14b8a6" },
  stored_invoices: { primary: "#0ea5e9", secondary: "#3b82f6" },
  accountLists: { primary: "#64748b", secondary: "#6b7280" },
  ltm: { primary: "#f59e0b", secondary: "#eab308" },
  nodes: { primary: "#14b8a6", secondary: "#06b6d4" },
  create_account: { primary: "#10b981", secondary: "#22c55e" },
  change_password: { primary: "#8b5cf6", secondary: "#f43f5e" },
  call_orders: { primary: "#10b981", secondary: "#0ea5e9" },
  network_fees: { primary: "#38bdf8", secondary: "#0ea5e9" },
  page_themes: { primary: "#a855f7", secondary: "#ec4899" },
  explorer: { primary: "#64748b", secondary: "#6b7280" },
  monthly_referrer: { primary: "#0ea5e9", secondary: "#3b82f6" },
  blind_transfers: { primary: "#0ea5e9", secondary: "#3b82f6" },
  custom_authorities: { primary: "#10b981", secondary: "#0ea5e9" },
  blocked_users: { primary: "#f43f5e", secondary: "#ef4444" },
  configure_visuals: { primary: "#8b5cf6", secondary: "#d946ef" },
  theme_customizer: { primary: "#8b5cf6", secondary: "#d946ef" },
  about: { primary: "#3b82f6", secondary: "#6366f1" },
  create_uia: { primary: "#8b5cf6", secondary: "#d946ef" },
  create_smartcoin: { primary: "#8b5cf6", secondary: "#a855f7" },
  create_liquidity_pool: { primary: "#d946ef", secondary: "#ec4899" },
};

type MakeThemeOpts = {
  brand?: AccentPair;
  sectionAccents?: Partial<Record<NavSection, AccentPair>>;
  statusAccents?: Partial<Record<StatusRole, string>>;
  tokenOverrides?: Record<string, PaletteRef>;
  pageAccents?: Record<string, AccentTriple>;
  globalAccent?: AccentTriple;
  darkPageAccents?: Record<string, AccentTriple>;
  darkStatusAccents?: Partial<Record<StatusRole, string>>;
};

// @lat: [[stores#Theme stores]]
function makeTheme(
  id: string,
  name: string,
  baseMode: "light" | "dark",
  seed: PaletteRef,
  opts: MakeThemeOpts = {}
): CustomTheme {
  return {
    id,
    name,
    baseMode,
    seed,
    tokenOverrides: opts.tokenOverrides || {},
    brand: opts.brand,
    sectionAccents: opts.sectionAccents || {},
    statusAccents: opts.statusAccents || {},
    pageAccents: opts.pageAccents,
    globalAccent: opts.globalAccent,
    darkPageAccents: opts.darkPageAccents,
    darkStatusAccents: opts.darkStatusAccents,
  };
}

// Built-in presets users can start from. Each theme fully defines token
// overrides, section accents, status colors, per-page accents and a global
// accent triple so every part of the UI is themed.
export const PRESET_THEMES: Record<string, CustomTheme> = {
  // ── Default ──────────────────────────────────────────────────────────
  // Minimal: the pristine default applies no overrides so the app looks
  // exactly like the shipped globals.css.
  default: makeTheme("default", "Default", "light", { hex: "#334155" }),

  // ── Ocean ────────────────────────────────────────────────────────────
  ocean: makeTheme("ocean", "Ocean", "dark", { hex: "#0891b2" }, {
    brand: { primary: "#06b6d4", secondary: "#22d3ee" },
    tokenOverrides: {
      primary: { hex: "#06b6d4" },
      secondary: { hex: "#2563eb" },
      accent: { hex: "#38bdf8" },
      ring: { hex: "#22d3ee" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#155e75" },
    },
    sectionAccents: {
      exchanging: { primary: "#06b6d4", secondary: "#0ea5e9" },
      transfer: { primary: "#0ea5e9", secondary: "#3b82f6" },
      debt: { primary: "#14b8a6", secondary: "#0ea5e9" },
      assetCreation: { primary: "#6366f1", secondary: "#8b5cf6" },
      account: { primary: "#06b6d4", secondary: "#14b8a6" },
      blockchain: { primary: "#3b82f6", secondary: "#6366f1" },
      governance: { primary: "#6366f1", secondary: "#8b5cf6" },
      invoicing: { primary: "#0ea5e9", secondary: "#06b6d4" },
      settings: { primary: "#14b8a6", secondary: "#3b82f6" },
      liquidityPools: { primary: "#06b6d4", secondary: "#14b8a6" },
      community: { primary: "#6366f1", secondary: "#8b5cf6" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#06b6d4" },
    pageAccents: {
      instant_trade: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#3b82f6" },
      pool: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#0ea5e9" },
      stake: { primary: "#6366f1", secondary: "#3b82f6", tertiary: "#8b5cf6" },
      transfer: { primary: "#0ea5e9", secondary: "#3b82f6", tertiary: "#06b6d4" },
      dex: { primary: "#06b6d4", secondary: "#6366f1", tertiary: "#3b82f6" },
      proposals: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#3b82f6" },
      vote: { primary: "#3b82f6", secondary: "#6366f1", tertiary: "#06b6d4" },
      account: { primary: "#06b6d4", secondary: "#14b8a6", tertiary: "#0ea5e9" },
      settings: { primary: "#64748b", secondary: "#3b82f6", tertiary: "#06b6d4" },
      featured: { primary: "#06b6d4", secondary: "#0ea5e9", tertiary: "#6366f1" },
    },
  }),

  // ── Sunset ───────────────────────────────────────────────────────────
  sunset: makeTheme("sunset", "Sunset", "light", { hex: "#ea580c" }, {
    brand: { primary: "#f97316", secondary: "#f43f5e" },
    tokenOverrides: {
      primary: { hex: "#f97316" },
      secondary: { hex: "#fb7185" },
      accent: { hex: "#fbbf24" },
      ring: { hex: "#fb923c" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#ea580c" },
    },
    sectionAccents: {
      exchanging: { primary: "#f59e0b", secondary: "#f97316" },
      transfer: { primary: "#f43f5e", secondary: "#fb7185" },
      debt: { primary: "#f43f5e", secondary: "#ef4444" },
      assetCreation: { primary: "#ec4899", secondary: "#f43f5e" },
      account: { primary: "#f97316", secondary: "#f59e0b" },
      blockchain: { primary: "#fb923c", secondary: "#f97316" },
      governance: { primary: "#f43f5e", secondary: "#ef4444" },
      invoicing: { primary: "#eab308", secondary: "#f59e0b" },
      settings: { primary: "#f59e0b", secondary: "#fbbf24" },
      liquidityPools: { primary: "#f97316", secondary: "#f59e0b" },
      community: { primary: "#ec4899", secondary: "#f43f5e" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#f43f5e" },
      pool: { primary: "#f97316", secondary: "#f43f5e", tertiary: "#f59e0b" },
      stake: { primary: "#f43f5e", secondary: "#ec4899", tertiary: "#f97316" },
      transfer: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#f43f5e" },
      dex: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#eab308" },
      proposals: { primary: "#f43f5e", secondary: "#ef4444", tertiary: "#f97316" },
      vote: { primary: "#f97316", secondary: "#f43f5e", tertiary: "#8b5cf6" },
      account: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#f97316", tertiary: "#f43f5e" },
      featured: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#f43f5e" },
    },
  }),

  // ── Emerald ──────────────────────────────────────────────────────────
  emerald: makeTheme("emerald", "Emerald", "light", { hex: "#059669" }, {
    brand: { primary: "#10b981", secondary: "#14b8a6" },
    tokenOverrides: {
      primary: { hex: "#059669" },
      secondary: { hex: "#14b8a6" },
      accent: { hex: "#2dd4bf" },
      ring: { hex: "#34d399" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#047857" },
    },
    sectionAccents: {
      exchanging: { primary: "#10b981", secondary: "#14b8a6" },
      transfer: { primary: "#14b8a6", secondary: "#06b6d4" },
      debt: { primary: "#22c55e", secondary: "#4ade80" },
      assetCreation: { primary: "#0d9488", secondary: "#2dd4bf" },
      account: { primary: "#14b8a6", secondary: "#06b6d4" },
      blockchain: { primary: "#059669", secondary: "#10b981" },
      governance: { primary: "#059669", secondary: "#34d399" },
      invoicing: { primary: "#34d399", secondary: "#10b981" },
      settings: { primary: "#22c55e", secondary: "#34d399" },
      liquidityPools: { primary: "#14b8a6", secondary: "#06b6d4" },
      community: { primary: "#34d399", secondary: "#10b981" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#14b8a6" },
    pageAccents: {
      instant_trade: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#f59e0b" },
      pool: { primary: "#14b8a6", secondary: "#06b6d4", tertiary: "#10b981" },
      stake: { primary: "#10b981", secondary: "#22c55e", tertiary: "#14b8a6" },
      transfer: { primary: "#14b8a6", secondary: "#10b981", tertiary: "#06b6d4" },
      dex: { primary: "#06b6d4", secondary: "#14b8a6", tertiary: "#3b82f6" },
      proposals: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#64748b" },
      vote: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#8b5cf6" },
      account: { primary: "#14b8a6", secondary: "#06b6d4", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#10b981", tertiary: "#14b8a6" },
      featured: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#06b6d4" },
    },
  }),

  // ── High Contrast ────────────────────────────────────────────────────
  contrast: makeTheme("contrast", "High Contrast", "dark", { hex: "#eab308" }, {
    brand: { primary: "#eab308", secondary: "#f97316" },
    tokenOverrides: {
      primary: { hex: "#facc15" },
      secondary: { hex: "#f59e0b" },
      accent: { hex: "#fde047" },
      ring: { hex: "#facc15" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#854d0e" },
    },
    sectionAccents: {
      exchanging: { primary: "#eab308", secondary: "#f59e0b" },
      transfer: { primary: "#eab308", secondary: "#f59e0b" },
      debt: { primary: "#f59e0b", secondary: "#f97316" },
      assetCreation: { primary: "#eab308", secondary: "#84cc16" },
      account: { primary: "#f59e0b", secondary: "#eab308" },
      blockchain: { primary: "#84cc16", secondary: "#22c55e" },
      governance: { primary: "#eab308", secondary: "#f59e0b" },
      invoicing: { primary: "#f59e0b", secondary: "#f97316" },
      // Achromatic anchor (warm paper white): deliberately near-white, which
      // the unthemed-gray guard exempts — mid-grays would be voided instead.
      settings: { primary: "#f3efe7", secondary: "#ddd6c7" },
      liquidityPools: { primary: "#eab308", secondary: "#84cc16" },
      community: { primary: "#f59e0b", secondary: "#eab308" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#06b6d4" },
    pageAccents: {
      instant_trade: { primary: "#eab308", secondary: "#f59e0b", tertiary: "#f97316" },
      pool: { primary: "#f59e0b", secondary: "#eab308", tertiary: "#84cc16" },
      stake: { primary: "#eab308", secondary: "#f59e0b", tertiary: "#22c55e" },
      transfer: { primary: "#f59e0b", secondary: "#eab308", tertiary: "#f97316" },
      dex: { primary: "#eab308", secondary: "#84cc16", tertiary: "#f59e0b" },
      proposals: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#eab308" },
      vote: { primary: "#eab308", secondary: "#f59e0b", tertiary: "#8b5cf6" },
      account: { primary: "#f59e0b", secondary: "#eab308", tertiary: "#10b981" },
      settings: { primary: "#eab308", secondary: "#f59e0b", tertiary: "#64748b" },
      featured: { primary: "#eab308", secondary: "#f59e0b", tertiary: "#f97316" },
    },
  }),

  // ── Terracotta & Teal ────────────────────────────────────────────────
  // Palette: ["#264653", "#2A9D8F", "#E9C46A", "#F4A261", "#E76F51"]
  terracottaTeal: makeTheme("terracottaTeal", "Terracotta & Teal", "dark", { hex: "#0d9488" }, {
    brand: { primary: "#14b8a6", secondary: "#e76f51" },
    tokenOverrides: {
      primary: { hex: "#14b8a6" },
      secondary: { hex: "#fb923c" },
      accent: { hex: "#fbbf24" },
      ring: { hex: "#2dd4bf" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#115e59" },
    },
    sectionAccents: {
      exchanging: { primary: "#14b8a6", secondary: "#06b6d4" },
      transfer: { primary: "#e76f51", secondary: "#f97316" },
      debt: { primary: "#10b981", secondary: "#14b8a6" },
      assetCreation: { primary: "#f97316", secondary: "#f59e0b" },
      account: { primary: "#14b8a6", secondary: "#06b6d4" },
      blockchain: { primary: "#06b6d4", secondary: "#0ea5e9" },
      governance: { primary: "#f97316", secondary: "#f59e0b" },
      invoicing: { primary: "#e76f51", secondary: "#f4a261" },
      settings: { primary: "#f97316", secondary: "#fb923c" },
      liquidityPools: { primary: "#14b8a6", secondary: "#06b6d4" },
      community: { primary: "#e76f51", secondary: "#f97316" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#06b6d4" },
    pageAccents: {
      instant_trade: { primary: "#14b8a6", secondary: "#f59e0b", tertiary: "#f97316" },
      pool: { primary: "#06b6d4", secondary: "#14b8a6", tertiary: "#3b82f6" },
      stake: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#06b6d4" },
      transfer: { primary: "#14b8a6", secondary: "#f97316", tertiary: "#f59e0b" },
      dex: { primary: "#14b8a6", secondary: "#3b82f6", tertiary: "#06b6d4" },
      proposals: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#14b8a6" },
      vote: { primary: "#14b8a6", secondary: "#f97316", tertiary: "#8b5cf6" },
      account: { primary: "#14b8a6", secondary: "#06b6d4", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#14b8a6", tertiary: "#f97316" },
      featured: { primary: "#14b8a6", secondary: "#f97316", tertiary: "#f59e0b" },
    },
  }),

  // ── Warm Earthy ──────────────────────────────────────────────────────
  // Palette: ["#F4F1DE", "#E07A5F", "#3D405B", "#F2CC8F", "#81B29A"]
  warmEarthy: makeTheme("warmEarthy", "Warm Earthy", "light", { hex: "#f97316" }, {
    brand: { primary: "#f97316", secondary: "#10b981" },
    tokenOverrides: {
      primary: { hex: "#f97316" },
      secondary: { hex: "#34d399" },
      accent: { hex: "#fcd34d" },
      ring: { hex: "#fb923c" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#ea580c" },
    },
    sectionAccents: {
      exchanging: { primary: "#f97316", secondary: "#f59e0b" },
      transfer: { primary: "#ea580c", secondary: "#f43f5e" },
      debt: { primary: "#10b981", secondary: "#14b8a6" },
      assetCreation: { primary: "#f59e0b", secondary: "#f97316" },
      account: { primary: "#10b981", secondary: "#14b8a6" },
      blockchain: { primary: "#fb923c", secondary: "#f97316" },
      governance: { primary: "#f97316", secondary: "#ef4444" },
      invoicing: { primary: "#ca8a04", secondary: "#a16207" },
      settings: { primary: "#10b981", secondary: "#34d399" },
      liquidityPools: { primary: "#10b981", secondary: "#14b8a6" },
      community: { primary: "#f97316", secondary: "#f59e0b" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#14b8a6" },
    pageAccents: {
      instant_trade: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#10b981" },
      pool: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#06b6d4" },
      stake: { primary: "#10b981", secondary: "#22c55e", tertiary: "#14b8a6" },
      transfer: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#f43f5e" },
      dex: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#eab308" },
      proposals: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#f97316" },
      vote: { primary: "#f97316", secondary: "#10b981", tertiary: "#8b5cf6" },
      account: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#06b6d4" },
      settings: { primary: "#78716c", secondary: "#f97316", tertiary: "#10b981" },
      featured: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#10b981" },
    },
  }),

  // ── Vintage Americana ────────────────────────────────────────────────
  // Palette: ["#E63946", "#F1FAEE", "#A8DADC", "#457B9D", "#1D3557"]
  vintageAmericana: makeTheme("vintageAmericana", "Vintage Americana", "dark", { hex: "#1e40af" }, {
    brand: { primary: "#ef4444", secondary: "#3b82f6" },
    tokenOverrides: {
      primary: { hex: "#ef4444" },
      secondary: { hex: "#2563eb" },
      accent: { hex: "#67e8f9" },
      ring: { hex: "#f87171" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#1d4ed8" },
    },
    sectionAccents: {
      exchanging: { primary: "#ef4444", secondary: "#f97316" },
      transfer: { primary: "#3b82f6", secondary: "#6366f1" },
      debt: { primary: "#06b6d4", secondary: "#3b82f6" },
      assetCreation: { primary: "#ef4444", secondary: "#f43f5e" },
      account: { primary: "#3b82f6", secondary: "#06b6d4" },
      blockchain: { primary: "#0ea5e9", secondary: "#3b82f6" },
      governance: { primary: "#3b82f6", secondary: "#06b6d4" },
      invoicing: { primary: "#ef4444", secondary: "#f97316" },
      settings: { primary: "#6366f1", secondary: "#8b5cf6" },
      liquidityPools: { primary: "#3b82f6", secondary: "#06b6d4" },
      community: { primary: "#ef4444", secondary: "#f97316" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#06b6d4" },
    pageAccents: {
      instant_trade: { primary: "#ef4444", secondary: "#3b82f6", tertiary: "#06b6d4" },
      pool: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#6366f1" },
      stake: { primary: "#3b82f6", secondary: "#6366f1", tertiary: "#8b5cf6" },
      transfer: { primary: "#3b82f6", secondary: "#ef4444", tertiary: "#06b6d4" },
      dex: { primary: "#06b6d4", secondary: "#3b82f6", tertiary: "#6366f1" },
      proposals: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#ef4444" },
      vote: { primary: "#ef4444", secondary: "#3b82f6", tertiary: "#8b5cf6" },
      account: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#3b82f6", tertiary: "#ef4444" },
      featured: { primary: "#ef4444", secondary: "#3b82f6", tertiary: "#06b6d4" },
    },
  }),

  // ── Nordic Crimson ───────────────────────────────────────────────────
  // Palette: ["#2B2D42", "#8D99AE", "#EDF2F4", "#EF233C", "#D90429"]
  nordicCrimson: makeTheme("nordicCrimson", "Nordic Crimson", "dark", { hex: "#251f28" }, {
    brand: { primary: "#ef4444", secondary: "#94a3b8" },
    tokenOverrides: {
      primary: { hex: "#ef4444" },
      secondary: { hex: "#94a3b8" },
      accent: { hex: "#f87171" },
      ring: { hex: "#f87171" },
      destructive: { hex: "#dc2626" },
      sidebarAccent: { hex: "#334155" },
    },
    sectionAccents: {
      exchanging: { primary: "#ef4444", secondary: "#f43f5e" },
      transfer: { primary: "#ef4444", secondary: "#f97316" },
      debt: { primary: "#3b82f6", secondary: "#06b6d4" },
      assetCreation: { primary: "#f43f5e", secondary: "#ec4899" },
      account: { primary: "#6366f1", secondary: "#3b82f6" },
      blockchain: { primary: "#ef4444", secondary: "#f97316" },
      governance: { primary: "#ef4444", secondary: "#f97316" },
      invoicing: { primary: "#ef4444", secondary: "#f59e0b" },
      settings: { primary: "#f43f5e", secondary: "#ef4444" },
      liquidityPools: { primary: "#3b82f6", secondary: "#06b6d4" },
      community: { primary: "#f43f5e", secondary: "#ec4899" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#64748b" },
    pageAccents: {
      instant_trade: { primary: "#ef4444", secondary: "#64748b", tertiary: "#f43f5e" },
      pool: { primary: "#f43f5e", secondary: "#ef4444", tertiary: "#64748b" },
      stake: { primary: "#ef4444", secondary: "#f43f5e", tertiary: "#64748b" },
      transfer: { primary: "#ef4444", secondary: "#f97316", tertiary: "#64748b" },
      dex: { primary: "#ef4444", secondary: "#64748b", tertiary: "#f43f5e" },
      proposals: { primary: "#ef4444", secondary: "#64748b", tertiary: "#f43f5e" },
      vote: { primary: "#ef4444", secondary: "#8b5cf6", tertiary: "#64748b" },
      account: { primary: "#b91c1c", secondary: "#64748b", tertiary: "#ef4444" },
      settings: { primary: "#64748b", secondary: "#71717a", tertiary: "#ef4444" },
      featured: { primary: "#ef4444", secondary: "#64748b", tertiary: "#f43f5e" },
    },
  }),

  // ── Retro Sunburst ──────────────────────────────────────────────────
  // Palette: ["#003049", "#D62828", "#F77F00", "#FCBF49", "#EAE2B7"]
  retroSunburst: makeTheme("retroSunburst", "Retro Sunburst", "dark", { hex: "#1e3a8a" }, {
    brand: { primary: "#f97316", secondary: "#3b82f6" },
    tokenOverrides: {
      primary: { hex: "#f97316" },
      secondary: { hex: "#dc2626" },
      accent: { hex: "#fcd34d" },
      ring: { hex: "#fb923c" },
      destructive: { hex: "#dc2626" },
      sidebarAccent: { hex: "#1e40af" },
    },
    sectionAccents: {
      exchanging: { primary: "#f59e0b", secondary: "#f97316" },
      transfer: { primary: "#f97316", secondary: "#ef4444" },
      debt: { primary: "#ef4444", secondary: "#f43f5e" },
      assetCreation: { primary: "#f97316", secondary: "#eab308" },
      account: { primary: "#3b82f6", secondary: "#06b6d4" },
      blockchain: { primary: "#0ea5e9", secondary: "#3b82f6" },
      governance: { primary: "#ef4444", secondary: "#f97316" },
      invoicing: { primary: "#f97316", secondary: "#f59e0b" },
      settings: { primary: "#fbbf24", secondary: "#f97316" },
      liquidityPools: { primary: "#3b82f6", secondary: "#06b6d4" },
      community: { primary: "#f59e0b", secondary: "#f97316" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#3b82f6" },
    pageAccents: {
      instant_trade: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#ef4444" },
      pool: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#eab308" },
      stake: { primary: "#ef4444", secondary: "#f97316", tertiary: "#f59e0b" },
      transfer: { primary: "#f97316", secondary: "#ef4444", tertiary: "#f59e0b" },
      dex: { primary: "#f59e0b", secondary: "#eab308", tertiary: "#f97316" },
      proposals: { primary: "#ef4444", secondary: "#f97316", tertiary: "#f59e0b" },
      vote: { primary: "#f97316", secondary: "#ef4444", tertiary: "#8b5cf6" },
      account: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#f97316", tertiary: "#ef4444" },
      featured: { primary: "#f97316", secondary: "#f59e0b", tertiary: "#ef4444" },
    },
  }),

  // ── Sage & Moss ──────────────────────────────────────────────────────
  // Palette: ["#6B705C", "#A5A58D", "#B7B7A4", "#FFE8D6", "#DDBEA9"]
  sageMoss: makeTheme("sageMoss", "Sage & Moss", "light", { hex: "#6B705C" }, {
    brand: { primary: "#6B705C", secondary: "#d97706" },
    tokenOverrides: {
      primary: { hex: "#57534e" },
      secondary: { hex: "#a8a29e" },
      accent: { hex: "#fcd34d" },
      ring: { hex: "#a8a29e" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#57534e" },
    },
    sectionAccents: {
      exchanging: { primary: "#fcd34d", secondary: "#f59e0b" },
      transfer: { primary: "#f59e0b", secondary: "#f97316" },
      debt: { primary: "#10b981", secondary: "#14b8a6" },
      assetCreation: { primary: "#f59e0b", secondary: "#f97316" },
      account: { primary: "#10b981", secondary: "#14b8a6" },
      blockchain: { primary: "#34d399", secondary: "#10b981" },
      governance: { primary: "#f97316", secondary: "#fb923c" },
      invoicing: { primary: "#f59e0b", secondary: "#f97316" },
      settings: { primary: "#fb923c", secondary: "#f59e0b" },
      liquidityPools: { primary: "#10b981", secondary: "#14b8a6" },
      community: { primary: "#f59e0b", secondary: "#f97316" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#14b8a6" },
    pageAccents: {
      instant_trade: { primary: "#78716c", secondary: "#f59e0b", tertiary: "#10b981" },
      pool: { primary: "#f59e0b", secondary: "#78716c", tertiary: "#f97316" },
      stake: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#78716c" },
      transfer: { primary: "#78716c", secondary: "#f59e0b", tertiary: "#64748b" },
      dex: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#78716c" },
      proposals: { primary: "#78716c", secondary: "#64748b", tertiary: "#f59e0b" },
      vote: { primary: "#78716c", secondary: "#10b981", tertiary: "#f59e0b" },
      account: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#78716c" },
      settings: { primary: "#78716c", secondary: "#64748b", tertiary: "#f59e0b" },
      featured: { primary: "#78716c", secondary: "#f59e0b", tertiary: "#10b981" },
    },
  }),

  // ── Deep Ocean ───────────────────────────────────────────────────────
  // Palette: ["#03045E", "#023E8A", "#0077B6", "#0096C7", "#00B4D8"]
  deepOcean: makeTheme("deepOcean", "Deep Ocean", "dark", { hex: "#1d4ed8" }, {
    brand: { primary: "#2563eb", secondary: "#0891b2" },
    tokenOverrides: {
      primary: { hex: "#3b82f6" },
      secondary: { hex: "#06b6d4" },
      accent: { hex: "#38bdf8" },
      ring: { hex: "#60a5fa" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#1d4ed8" },
    },
    sectionAccents: {
      exchanging: { primary: "#06b6d4", secondary: "#0ea5e9" },
      transfer: { primary: "#3b82f6", secondary: "#6366f1" },
      debt: { primary: "#06b6d4", secondary: "#3b82f6" },
      assetCreation: { primary: "#0ea5e9", secondary: "#3b82f6" },
      account: { primary: "#06b6d4", secondary: "#7dd3fc" },
      blockchain: { primary: "#0c4a6e", secondary: "#082f49" },
      governance: { primary: "#3b82f6", secondary: "#06b6d4" },
      invoicing: { primary: "#0ea5e9", secondary: "#7dd3fc" },
      settings: { primary: "#0ea5e9", secondary: "#6366f1" },
      liquidityPools: { primary: "#06b6d4", secondary: "#0ea5e9" },
      community: { primary: "#3b82f6", secondary: "#6366f1" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#06b6d4" },
    pageAccents: {
      instant_trade: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#0ea5e9" },
      pool: { primary: "#06b6d4", secondary: "#3b82f6", tertiary: "#6366f1" },
      stake: { primary: "#6366f1", secondary: "#3b82f6", tertiary: "#8b5cf6" },
      transfer: { primary: "#3b82f6", secondary: "#0ea5e9", tertiary: "#06b6d4" },
      dex: { primary: "#06b6d4", secondary: "#6366f1", tertiary: "#3b82f6" },
      proposals: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#3b82f6" },
      vote: { primary: "#3b82f6", secondary: "#6366f1", tertiary: "#06b6d4" },
      account: { primary: "#06b6d4", secondary: "#14b8a6", tertiary: "#3b82f6" },
      settings: { primary: "#64748b", secondary: "#3b82f6", tertiary: "#06b6d4" },
      featured: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#6366f1" },
    },
  }),

  // ── Cotton Candy ─────────────────────────────────────────────────────
  // Palette: ["#CDB4DB", "#FFC8DD", "#FFAFCC", "#BDE0FE", "#A2D2FF"]
  cottonCandy: makeTheme("cottonCandy", "Cotton Candy", "light", { hex: "#f9a8d4" }, {
    brand: { primary: "#ec4899", secondary: "#0ea5e9" },
    tokenOverrides: {
      primary: { hex: "#f472b6" },
      secondary: { hex: "#7dd3fc" },
      accent: { hex: "#7dd3fc" },
      ring: { hex: "#f472b6" },
      sidebarAccent: { hex: "#ec4899" },
    },
    sectionAccents: {
      exchanging: { primary: "#ec4899", secondary: "#f43f5e" },
      transfer: { primary: "#0ea5e9", secondary: "#3b82f6" },
      debt: { primary: "#a855f7", secondary: "#ec4899" },
      assetCreation: { primary: "#ec4899", secondary: "#d946ef" },
      account: { primary: "#0ea5e9", secondary: "#06b6d4" },
      blockchain: { primary: "#a855f7", secondary: "#6366f1" },
      governance: { primary: "#ec4899", secondary: "#a855f7" },
      invoicing: { primary: "#0ea5e9", secondary: "#ec4899" },
      settings: { primary: "#a855f7", secondary: "#ec4899" },
      liquidityPools: { primary: "#0ea5e9", secondary: "#06b6d4" },
      community: { primary: "#ec4899", secondary: "#f43f5e" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#ec4899", secondary: "#0ea5e9", tertiary: "#a855f7" },
      pool: { primary: "#0ea5e9", secondary: "#ec4899", tertiary: "#3b82f6" },
      stake: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#d946ef" },
      transfer: { primary: "#f472b6", secondary: "#fb7185", tertiary: "#0ea5e9" },
      dex: { primary: "#0ea5e9", secondary: "#3b82f6", tertiary: "#ec4899" },
      proposals: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#8b5cf6" },
      vote: { primary: "#ec4899", secondary: "#a855f7", tertiary: "#d946ef" },
      account: { primary: "#0ea5e9", secondary: "#06b6d4", tertiary: "#ec4899" },
      settings: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#0ea5e9" },
      featured: { primary: "#ec4899", secondary: "#0ea5e9", tertiary: "#a855f7" },
    },
  }),

  // ── Dusty Rose ───────────────────────────────────────────────────────
  // Palette: ["#FFCDB2", "#FFB4A2", "#E5989B", "#B5828C", "#6D6875"]
  dustyRose: makeTheme("dustyRose", "Dusty Rose", "light", { hex: "#fb7185" }, {
    brand: { primary: "#f43f5e", secondary: "#c084fc" },
    tokenOverrides: {
      primary: { hex: "#fb7185" },
      secondary: { hex: "#a855f7" },
      accent: { hex: "#d8b4fe" },
      ring: { hex: "#fb7185" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#f43f5e" },
    },
    sectionAccents: {
      exchanging: { primary: "#f43f5e", secondary: "#ec4899" },
      transfer: { primary: "#f43f5e", secondary: "#ec4899" },
      debt: { primary: "#a855f7", secondary: "#f43f5e" },
      assetCreation: { primary: "#ec4899", secondary: "#f43f5e" },
      account: { primary: "#f43f5e", secondary: "#ec4899" },
      blockchain: { primary: "#8b5cf6", secondary: "#a855f7" },
      governance: { primary: "#f43f5e", secondary: "#a855f7" },
      invoicing: { primary: "#ec4899", secondary: "#f43f5e" },
      settings: { primary: "#d946ef", secondary: "#a855f7" },
      liquidityPools: { primary: "#8b5cf6", secondary: "#a855f7" },
      community: { primary: "#f43f5e", secondary: "#ec4899" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#a855f7" },
    pageAccents: {
      instant_trade: { primary: "#f43f5e", secondary: "#a855f7", tertiary: "#ec4899" },
      pool: { primary: "#a855f7", secondary: "#f43f5e", tertiary: "#8b5cf6" },
      stake: { primary: "#f43f5e", secondary: "#ec4899", tertiary: "#a855f7" },
      transfer: { primary: "#f43f5e", secondary: "#f97316", tertiary: "#a855f7" },
      dex: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#f43f5e" },
      proposals: { primary: "#f43f5e", secondary: "#ef4444", tertiary: "#a855f7" },
      vote: { primary: "#a855f7", secondary: "#f43f5e", tertiary: "#8b5cf6" },
      account: { primary: "#f43f5e", secondary: "#ec4899", tertiary: "#10b981" },
      settings: { primary: "#a855f7", secondary: "#f43f5e", tertiary: "#64748b" },
      featured: { primary: "#f43f5e", secondary: "#a855f7", tertiary: "#ec4899" },
    },
  }),

  // ── Twilight Gray ────────────────────────────────────────────────────
  // Palette: ["#22223B", "#4A4E69", "#9A8C98", "#C9ADA7", "#F2E9E4"]
  twilightGray: makeTheme("twilightGray", "Twilight Gray", "dark", { hex: "#312e81" }, {
    brand: { primary: "#6366f1", secondary: "#f43f5e" },
    tokenOverrides: {
      primary: { hex: "#4f46e5" },
      secondary: { hex: "#fda4af" },
      accent: { hex: "#c084fc" },
      ring: { hex: "#818cf8" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#4338ca" },
    },
    sectionAccents: {
      exchanging: { primary: "#6366f1", secondary: "#8b5cf6" },
      transfer: { primary: "#f43f5e", secondary: "#fb7185" },
      debt: { primary: "#8b5cf6", secondary: "#6366f1" },
      assetCreation: { primary: "#a855f7", secondary: "#8b5cf6" },
      account: { primary: "#6366f1", secondary: "#8b5cf6" },
      blockchain: { primary: "#64748b", secondary: "#94a3b8" },
      governance: { primary: "#a855f7", secondary: "#6366f1" },
      invoicing: { primary: "#a855f7", secondary: "#8b5cf6" },
      settings: { primary: "#8b5cf6", secondary: "#f43f5e" },
      liquidityPools: { primary: "#6366f1", secondary: "#3b82f6" },
      community: { primary: "#f43f5e", secondary: "#a855f7" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#6366f1", secondary: "#f43f5e", tertiary: "#a855f7" },
      pool: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#8b5cf6" },
      stake: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#a855f7" },
      transfer: { primary: "#6366f1", secondary: "#3b82f6", tertiary: "#f43f5e" },
      dex: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#3b82f6" },
      proposals: { primary: "#a855f7", secondary: "#8b5cf6", tertiary: "#6366f1" },
      vote: { primary: "#6366f1", secondary: "#a855f7", tertiary: "#f43f5e" },
      account: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#10b981" },
      settings: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#64748b" },
      featured: { primary: "#6366f1", secondary: "#f43f5e", tertiary: "#a855f7" },
    },
  }),

  // ── Retro Sunset ─────────────────────────────────────────────────────
  // Palette: ["#355C7D", "#6C5B7B", "#C06C84", "#F67280", "#F8B195"]
  retroSunset: makeTheme("retroSunset", "Retro Sunset", "dark", { hex: "#1e40af" }, {
    brand: { primary: "#f43f5e", secondary: "#d946ef" },
    tokenOverrides: {
      primary: { hex: "#fb7185" },
      secondary: { hex: "#a855f7" },
      accent: { hex: "#f9a8d4" },
      ring: { hex: "#fb7185" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#7e22ce" },
    },
    sectionAccents: {
      exchanging: { primary: "#f43f5e", secondary: "#ec4899" },
      transfer: { primary: "#a855f7", secondary: "#8b5cf6" },
      debt: { primary: "#f43f5e", secondary: "#f97316" },
      assetCreation: { primary: "#ec4899", secondary: "#f43f5e" },
      account: { primary: "#a855f7", secondary: "#f43f5e" },
      blockchain: { primary: "#8b5cf6", secondary: "#a855f7" },
      governance: { primary: "#f43f5e", secondary: "#ef4444" },
      invoicing: { primary: "#f97316", secondary: "#f43f5e" },
      settings: { primary: "#d946ef", secondary: "#f43f5e" },
      liquidityPools: { primary: "#a855f7", secondary: "#8b5cf6" },
      community: { primary: "#f43f5e", secondary: "#ec4899" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#a855f7" },
    pageAccents: {
      instant_trade: { primary: "#f43f5e", secondary: "#ec4899", tertiary: "#f97316" },
      pool: { primary: "#a855f7", secondary: "#f43f5e", tertiary: "#8b5cf6" },
      stake: { primary: "#f43f5e", secondary: "#8b5cf6", tertiary: "#a855f7" },
      transfer: { primary: "#f43f5e", secondary: "#f97316", tertiary: "#ec4899" },
      dex: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#f43f5e" },
      proposals: { primary: "#f43f5e", secondary: "#ef4444", tertiary: "#a855f7" },
      vote: { primary: "#a855f7", secondary: "#f43f5e", tertiary: "#8b5cf6" },
      account: { primary: "#a855f7", secondary: "#f43f5e", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#a855f7", tertiary: "#f43f5e" },
      featured: { primary: "#f43f5e", secondary: "#a855f7", tertiary: "#ec4899" },
    },
  }),

  // ── Teal & Gold ──────────────────────────────────────────────────────
  // Palette: ["#005F73", "#0A9396", "#94D2BD", "#E9D8A6", "#EE9B00"]
  tealGold: makeTheme("tealGold", "Teal & Gold", "dark", { hex: "#0f766e" }, {
    brand: { primary: "#14b8a6", secondary: "#f59e0b" },
    tokenOverrides: {
      primary: { hex: "#14b8a6" },
      secondary: { hex: "#fbbf24" },
      accent: { hex: "#6ee7b7" },
      ring: { hex: "#2dd4bf" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#0f766e" },
    },
    sectionAccents: {
      exchanging: { primary: "#f59e0b", secondary: "#f97316" },
      transfer: { primary: "#fcd34d", secondary: "#f59e0b" },
      debt: { primary: "#10b981", secondary: "#14b8a6" },
      assetCreation: { primary: "#f59e0b", secondary: "#f97316" },
      account: { primary: "#10b981", secondary: "#06b6d4" },
      blockchain: { primary: "#0ea5e9", secondary: "#38bdf8" },
      governance: { primary: "#14b8a6", secondary: "#10b981" },
      invoicing: { primary: "#f59e0b", secondary: "#f97316" },
      settings: { primary: "#f59e0b", secondary: "#14b8a6" },
      liquidityPools: { primary: "#10b981", secondary: "#06b6d4" },
      community: { primary: "#f59e0b", secondary: "#f97316" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#06b6d4" },
    pageAccents: {
      instant_trade: { primary: "#14b8a6", secondary: "#f59e0b", tertiary: "#10b981" },
      pool: { primary: "#06b6d4", secondary: "#14b8a6", tertiary: "#3b82f6" },
      stake: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#06b6d4" },
      transfer: { primary: "#14b8a6", secondary: "#10b981", tertiary: "#f59e0b" },
      dex: { primary: "#14b8a6", secondary: "#3b82f6", tertiary: "#06b6d4" },
      proposals: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#f59e0b" },
      vote: { primary: "#14b8a6", secondary: "#10b981", tertiary: "#8b5cf6" },
      account: { primary: "#10b981", secondary: "#06b6d4", tertiary: "#14b8a6" },
      settings: { primary: "#64748b", secondary: "#14b8a6", tertiary: "#f59e0b" },
      featured: { primary: "#14b8a6", secondary: "#f59e0b", tertiary: "#10b981" },
    },
  }),

  // ── Cyber Luxury ─────────────────────────────────────────────────────
  // Palette: ["#000814", "#001D3D", "#003566", "#FFC300", "#ffd60a"]
  cyberLuxury: makeTheme("cyberLuxury", "Cyber Luxury", "dark", { hex: "#1e3a8a" }, {
    brand: { primary: "#f59e0b", secondary: "#1e40af" },
    tokenOverrides: {
      primary: { hex: "#fbbf24" },
      secondary: { hex: "#2563eb" },
      accent: { hex: "#fde047" },
      ring: { hex: "#fbbf24" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#1e40af" },
    },
    sectionAccents: {
      exchanging: { primary: "#f59e0b", secondary: "#eab308" },
      transfer: { primary: "#f59e0b", secondary: "#f97316" },
      debt: { primary: "#1e40af", secondary: "#3b82f6" },
      assetCreation: { primary: "#eab308", secondary: "#f59e0b" },
      account: { primary: "#1e40af", secondary: "#06b6d4" },
      blockchain: { primary: "#06b6d4", secondary: "#3b82f6" },
      governance: { primary: "#f59e0b", secondary: "#3b82f6" },
      invoicing: { primary: "#eab308", secondary: "#f59e0b" },
      settings: { primary: "#6366f1", secondary: "#06b6d4" },
      liquidityPools: { primary: "#06b6d4", secondary: "#3b82f6" },
      community: { primary: "#f59e0b", secondary: "#eab308" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#3b82f6" },
    pageAccents: {
      instant_trade: { primary: "#f59e0b", secondary: "#eab308", tertiary: "#3b82f6" },
      pool: { primary: "#3b82f6", secondary: "#f59e0b", tertiary: "#06b6d4" },
      stake: { primary: "#3b82f6", secondary: "#6366f1", tertiary: "#f59e0b" },
      transfer: { primary: "#f59e0b", secondary: "#3b82f6", tertiary: "#eab308" },
      dex: { primary: "#f59e0b", secondary: "#06b6d4", tertiary: "#3b82f6" },
      proposals: { primary: "#3b82f6", secondary: "#f59e0b", tertiary: "#6366f1" },
      vote: { primary: "#f59e0b", secondary: "#3b82f6", tertiary: "#8b5cf6" },
      account: { primary: "#3b82f6", secondary: "#06b6d4", tertiary: "#10b981" },
      settings: { primary: "#64748b", secondary: "#3b82f6", tertiary: "#f59e0b" },
      featured: { primary: "#f59e0b", secondary: "#3b82f6", tertiary: "#eab308" },
    },
  }),

  // ── Corporate ────────────────────────────────────────────────────────
  // Palette: ["#14213D", "#FCA311", "#E5E5E5", "#FFFFFF", "#000000"]
  corporateContrast: makeTheme("corporateContrast", "Corporate", "dark", { hex: "#0f172a" }, {
    brand: { primary: "#f59e0b", secondary: "#64748b" },
    tokenOverrides: {
      primary: { hex: "#f59e0b" },
      secondary: { hex: "#94a3b8" },
      accent: { hex: "#d1d5db" },
      ring: { hex: "#fbbf24" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#1e293b" },
    },
    sectionAccents: {
      exchanging: { primary: "#f59e0b", secondary: "#f97316" },
      transfer: { primary: "#fbbf24", secondary: "#f59e0b" },
      debt: { primary: "#3b82f6", secondary: "#2563eb" },
      assetCreation: { primary: "#f59e0b", secondary: "#f97316" },
      account: { primary: "#2563eb", secondary: "#3b82f6" },
      blockchain: { primary: "#f97316", secondary: "#fb923c" },
      governance: { primary: "#f59e0b", secondary: "#fbbf24" },
      invoicing: { primary: "#fbbf24", secondary: "#f59e0b" },
      settings: { primary: "#fb923c", secondary: "#f59e0b" },
      liquidityPools: { primary: "#2563eb", secondary: "#3b82f6" },
      community: { primary: "#f59e0b", secondary: "#f97316" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#64748b" },
    pageAccents: {
      instant_trade: { primary: "#f59e0b", secondary: "#64748b", tertiary: "#f97316" },
      pool: { primary: "#f59e0b", secondary: "#64748b", tertiary: "#f97316" },
      stake: { primary: "#64748b", secondary: "#6b7280", tertiary: "#f59e0b" },
      transfer: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#64748b" },
      dex: { primary: "#f59e0b", secondary: "#eab308", tertiary: "#64748b" },
      proposals: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#64748b" },
      vote: { primary: "#f59e0b", secondary: "#64748b", tertiary: "#8b5cf6" },
      account: { primary: "#64748b", secondary: "#6b7280", tertiary: "#f59e0b" },
      settings: { primary: "#64748b", secondary: "#71717a", tertiary: "#f59e0b" },
      featured: { primary: "#f59e0b", secondary: "#64748b", tertiary: "#f97316" },
    },
  }),

  // ── Neon Pastel ──────────────────────────────────────────────────────
  // Palette: ["#70D6FF", "#FF70A6", "#FF9770", "#FFD670", "#E9FF70"]
  neonPastel: makeTheme("neonPastel", "Neon Pastel", "light", { hex: "#7dd3fc" }, {
    brand: { primary: "#ec4899", secondary: "#0ea5e9" },
    tokenOverrides: {
      primary: { hex: "#f472b6" },
      secondary: { hex: "#7dd3fc" },
      accent: { hex: "#fcd34d" },
      ring: { hex: "#f472b6" },
      sidebarAccent: { hex: "#ec4899" },
    },
    sectionAccents: {
      exchanging: { primary: "#ec4899", secondary: "#f43f5e" },
      transfer: { primary: "#0ea5e9", secondary: "#3b82f6" },
      debt: { primary: "#14b8a6", secondary: "#2dd4bf" },
      assetCreation: { primary: "#ec4899", secondary: "#d946ef" },
      account: { primary: "#0ea5e9", secondary: "#06b6d4" },
      blockchain: { primary: "#a855f7", secondary: "#6366f1" },
      governance: { primary: "#0ea5e9", secondary: "#22d3ee" },
      invoicing: { primary: "#f59e0b", secondary: "#f97316" },
      settings: { primary: "#a855f7", secondary: "#0ea5e9" },
      liquidityPools: { primary: "#0ea5e9", secondary: "#06b6d4" },
      community: { primary: "#ec4899", secondary: "#f43f5e" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#ec4899", secondary: "#0ea5e9", tertiary: "#f59e0b" },
      pool: { primary: "#0ea5e9", secondary: "#ec4899", tertiary: "#3b82f6" },
      stake: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#ec4899" },
      transfer: { primary: "#ec4899", secondary: "#f43f5e", tertiary: "#0ea5e9" },
      dex: { primary: "#0ea5e9", secondary: "#3b82f6", tertiary: "#ec4899" },
      proposals: { primary: "#f59e0b", secondary: "#f97316", tertiary: "#ec4899" },
      vote: { primary: "#ec4899", secondary: "#a855f7", tertiary: "#0ea5e9" },
      account: { primary: "#0ea5e9", secondary: "#06b6d4", tertiary: "#ec4899" },
      settings: { primary: "#0ea5e9", secondary: "#ec4899", tertiary: "#f59e0b" },
      featured: { primary: "#ec4899", secondary: "#0ea5e9", tertiary: "#f59e0b" },
    },
  }),

  // ── Ultraviolet Archive ────────────────────────────────────────────
  // Vivid-violet flagship (262°): analogous-vivid dyad + amber spark.
  // Dual-mode: same triple both modes; per-mode -fg marching keeps AA.
  ultraviolet: makeTheme("ultraviolet", "Ultraviolet Archive", "dark", { hex: "#5b21b6" }, {
    brand: { primary: "#7c3aed", secondary: "#db2777" },
    tokenOverrides: {
      primary: { hex: "#7c3aed" },
      secondary: { hex: "#e879f9" },
      accent: { hex: "#c084fc" },
      ring: { hex: "#8b5cf6" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#4c1d95" },
    },
    sectionAccents: {
      exchanging: { primary: "#7c3aed", secondary: "#a855f7" },
      transfer: { primary: "#db2777", secondary: "#f43f5e" },
      debt: { primary: "#10b981", secondary: "#34d399" },
      assetCreation: { primary: "#a855f7", secondary: "#d946ef" },
      account: { primary: "#6366f1", secondary: "#8b5cf6" },
      blockchain: { primary: "#4f46e5", secondary: "#6366f1" },
      governance: { primary: "#7c3aed", secondary: "#6d28d9" },
      invoicing: { primary: "#f59e0b", secondary: "#fbbf24" },
      settings: { primary: "#8b5cf6", secondary: "#6366f1" },
      liquidityPools: { primary: "#8b5cf6", secondary: "#d946ef" },
      community: { primary: "#ec4899", secondary: "#db2777" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#7c3aed", secondary: "#db2777", tertiary: "#f59e0b" },
      pool: { primary: "#8b5cf6", secondary: "#7c3aed", tertiary: "#6366f1" },
      stake: { primary: "#a855f7", secondary: "#7c3aed", tertiary: "#d946ef" },
      transfer: { primary: "#db2777", secondary: "#7c3aed", tertiary: "#f43f5e" },
      dex: { primary: "#7c3aed", secondary: "#6366f1", tertiary: "#0ea5e9" },
      proposals: { primary: "#7c3aed", secondary: "#6d28d9", tertiary: "#a855f7" },
      vote: { primary: "#7c3aed", secondary: "#a855f7", tertiary: "#db2777" },
      account: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#7c3aed" },
      settings: { primary: "#8b5cf6", secondary: "#6366f1", tertiary: "#a855f7" },
      featured: { primary: "#7c3aed", secondary: "#db2777", tertiary: "#a855f7" },
    },
  }),

  // ── Acid Grove ─────────────────────────────────────────────────────
  // Vivid-lime flagship (84°): square harmony lime/teal + amber cross.
  acidGrove: makeTheme("acidGrove", "Acid Grove", "dark", { hex: "#3f6212" }, {
    brand: { primary: "#84cc16", secondary: "#0f766e" },
    tokenOverrides: {
      primary: { hex: "#a3e635" },
      secondary: { hex: "#14b8a6" },
      accent: { hex: "#bef264" },
      ring: { hex: "#a3e635" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#365314" },
    },
    sectionAccents: {
      exchanging: { primary: "#84cc16", secondary: "#65a30d" },
      transfer: { primary: "#14b8a6", secondary: "#06b6d4" },
      debt: { primary: "#22c55e", secondary: "#4ade80" },
      assetCreation: { primary: "#a3e635", secondary: "#84cc16" },
      account: { primary: "#10b981", secondary: "#14b8a6" },
      blockchain: { primary: "#0ea5e9", secondary: "#06b6d4" },
      governance: { primary: "#65a30d", secondary: "#4d7c0f" },
      invoicing: { primary: "#f59e0b", secondary: "#fbbf24" },
      settings: { primary: "#4d7c0f", secondary: "#65a30d" },
      liquidityPools: { primary: "#14b8a6", secondary: "#22c55e" },
      community: { primary: "#84cc16", secondary: "#eab308" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#84cc16", secondary: "#14b8a6", tertiary: "#f59e0b" },
      pool: { primary: "#14b8a6", secondary: "#84cc16", tertiary: "#06b6d4" },
      stake: { primary: "#22c55e", secondary: "#84cc16", tertiary: "#14b8a6" },
      transfer: { primary: "#14b8a6", secondary: "#84cc16", tertiary: "#06b6d4" },
      dex: { primary: "#84cc16", secondary: "#22c55e", tertiary: "#14b8a6" },
      proposals: { primary: "#65a30d", secondary: "#84cc16", tertiary: "#14b8a6" },
      vote: { primary: "#84cc16", secondary: "#65a30d", tertiary: "#0ea5e9" },
      account: { primary: "#10b981", secondary: "#14b8a6", tertiary: "#84cc16" },
      settings: { primary: "#4d7c0f", secondary: "#65a30d", tertiary: "#14b8a6" },
      featured: { primary: "#84cc16", secondary: "#14b8a6", tertiary: "#eab308" },
    },
  }),

  // ── Fuchsia Protocol ───────────────────────────────────────────────
  // Magenta flagship (293°): hot analogous magenta/rose.
  fuchsiaProtocol: makeTheme("fuchsiaProtocol", "Fuchsia Protocol", "dark", { hex: "#86198f" }, {
    brand: { primary: "#c026d3", secondary: "#f43f5e" },
    tokenOverrides: {
      primary: { hex: "#e879f9" },
      secondary: { hex: "#f43f5e" },
      accent: { hex: "#f0abfc" },
      ring: { hex: "#e879f9" },
      destructive: { hex: "#dc2626" },
      sidebarAccent: { hex: "#701a75" },
    },
    sectionAccents: {
      exchanging: { primary: "#c026d3", secondary: "#e879f9" },
      transfer: { primary: "#f43f5e", secondary: "#fb7185" },
      debt: { primary: "#a855f7", secondary: "#c026d3" },
      assetCreation: { primary: "#d946ef", secondary: "#c026d3" },
      account: { primary: "#a855f7", secondary: "#ec4899" },
      blockchain: { primary: "#8b5cf6", secondary: "#a855f7" },
      governance: { primary: "#c026d3", secondary: "#a21caf" },
      invoicing: { primary: "#f59e0b", secondary: "#f97316" },
      settings: { primary: "#a855f7", secondary: "#6366f1" },
      liquidityPools: { primary: "#ec4899", secondary: "#d946ef" },
      community: { primary: "#f43f5e", secondary: "#ec4899" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#c026d3", secondary: "#f43f5e", tertiary: "#f59e0b" },
      pool: { primary: "#d946ef", secondary: "#c026d3", tertiary: "#a855f7" },
      stake: { primary: "#a855f7", secondary: "#c026d3", tertiary: "#d946ef" },
      transfer: { primary: "#f43f5e", secondary: "#c026d3", tertiary: "#ec4899" },
      dex: { primary: "#c026d3", secondary: "#a855f7", tertiary: "#0ea5e9" },
      proposals: { primary: "#c026d3", secondary: "#a21caf", tertiary: "#a855f7" },
      vote: { primary: "#c026d3", secondary: "#a855f7", tertiary: "#f43f5e" },
      account: { primary: "#a855f7", secondary: "#ec4899", tertiary: "#c026d3" },
      settings: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#c026d3" },
      featured: { primary: "#c026d3", secondary: "#f43f5e", tertiary: "#e879f9" },
    },
  }),

  // ── Azure Meridian ─────────────────────────────────────────────────
  // Azure/coral split-complement (200°/351°): depth-twin of ocean/deepOcean,
  // differentiated by coral landmarks + porcelain light surfaces.
  azureMeridian: makeTheme("azureMeridian", "Azure Meridian", "dark", { hex: "#0c4a6e" }, {
    brand: { primary: "#0284c7", secondary: "#fb7185" },
    tokenOverrides: {
      primary: { hex: "#38bdf8" },
      secondary: { hex: "#fb7185" },
      accent: { hex: "#7dd3fc" },
      ring: { hex: "#38bdf8" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#0c4a6e" },
    },
    sectionAccents: {
      exchanging: { primary: "#0284c7", secondary: "#38bdf8" },
      transfer: { primary: "#fb7185", secondary: "#f43f5e" },
      debt: { primary: "#0ea5e9", secondary: "#06b6d4" },
      assetCreation: { primary: "#38bdf8", secondary: "#6366f1" },
      account: { primary: "#0369a1", secondary: "#0ea5e9" },
      blockchain: { primary: "#0c4a6e", secondary: "#0369a1" },
      governance: { primary: "#6366f1", secondary: "#8b5cf6" },
      invoicing: { primary: "#f59e0b", secondary: "#fb7185" },
      settings: { primary: "#7dd3fc", secondary: "#38bdf8" },
      liquidityPools: { primary: "#06b6d4", secondary: "#0ea5e9" },
      community: { primary: "#f43f5e", secondary: "#fb7185" },
    },
    // Info moved to indigo so it stands 39° off the azure primary
    // (avoids the ocean-class info≡brand collision).
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#6366f1" },
    pageAccents: {
      instant_trade: { primary: "#0284c7", secondary: "#fb7185", tertiary: "#38bdf8" },
      pool: { primary: "#0ea5e9", secondary: "#0284c7", tertiary: "#6366f1" },
      stake: { primary: "#6366f1", secondary: "#0284c7", tertiary: "#8b5cf6" },
      transfer: { primary: "#fb7185", secondary: "#0284c7", tertiary: "#f43f5e" },
      dex: { primary: "#0284c7", secondary: "#6366f1", tertiary: "#0ea5e9" },
      proposals: { primary: "#6366f1", secondary: "#8b5cf6", tertiary: "#0284c7" },
      vote: { primary: "#0284c7", secondary: "#6366f1", tertiary: "#fb7185" },
      account: { primary: "#0369a1", secondary: "#0ea5e9", tertiary: "#0284c7" },
      settings: { primary: "#7dd3fc", secondary: "#38bdf8", tertiary: "#6366f1" },
      featured: { primary: "#0284c7", secondary: "#fb7185", tertiary: "#0ea5e9" },
    },
  }),

  // ── Redwood Triad ──────────────────────────────────────────────────
  // Forest/ember/indigo triadic (142°/0°/243°), forest-dominant.
  // Success reassigned to lime so it stands off the forest brand
  // (emerald-class camouflage fix); danger≡ember accepted with icon+text.
  redwoodTriad: makeTheme("redwoodTriad", "Redwood Triad", "light", { hex: "#15803d" }, {
    brand: { primary: "#15803d", secondary: "#b91c1c" },
    tokenOverrides: {
      primary: { hex: "#15803d" },
      secondary: { hex: "#dc2626" },
      accent: { hex: "#4ade80" },
      ring: { hex: "#22c55e" },
      destructive: { hex: "#b91c1c" },
      sidebarAccent: { hex: "#14532d" },
    },
    sectionAccents: {
      exchanging: { primary: "#15803d", secondary: "#22c55e" },
      transfer: { primary: "#b91c1c", secondary: "#ef4444" },
      debt: { primary: "#166534", secondary: "#15803d" },
      assetCreation: { primary: "#65a30d", secondary: "#84cc16" },
      account: { primary: "#15803d", secondary: "#14b8a6" },
      blockchain: { primary: "#4338ca", secondary: "#6366f1" },
      governance: { primary: "#4338ca", secondary: "#3730a3" },
      invoicing: { primary: "#b45309", secondary: "#d97706" },
      settings: { primary: "#166534", secondary: "#4d7c0f" },
      liquidityPools: { primary: "#14b8a6", secondary: "#06b6d4" },
      community: { primary: "#b91c1c", secondary: "#f59e0b" },
    },
    statusAccents: { success: "#65a30d", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#15803d", secondary: "#b91c1c", tertiary: "#65a30d" },
      pool: { primary: "#14b8a6", secondary: "#15803d", tertiary: "#06b6d4" },
      stake: { primary: "#15803d", secondary: "#22c55e", tertiary: "#14b8a6" },
      transfer: { primary: "#b91c1c", secondary: "#15803d", tertiary: "#f59e0b" },
      dex: { primary: "#15803d", secondary: "#4338ca", tertiary: "#14b8a6" },
      proposals: { primary: "#4338ca", secondary: "#15803d", tertiary: "#6366f1" },
      vote: { primary: "#15803d", secondary: "#4338ca", tertiary: "#65a30d" },
      account: { primary: "#15803d", secondary: "#14b8a6", tertiary: "#65a30d" },
      settings: { primary: "#166534", secondary: "#4d7c0f", tertiary: "#15803d" },
      featured: { primary: "#15803d", secondary: "#b91c1c", tertiary: "#4338ca" },
    },
  }),

  // ── Lilac Haze ─────────────────────────────────────────────────────
  // Pastel-violet flagship (271°): soft analogous lilac/orchid + sky coolant.
  // Info moved to sky so it stands off the violet secondary.
  lilacHaze: makeTheme("lilacHaze", "Lilac Haze", "light", { hex: "#9333ea" }, {
    brand: { primary: "#a855f7", secondary: "#e879f9" },
    tokenOverrides: {
      primary: { hex: "#9333ea" },
      secondary: { hex: "#d8b4fe" },
      accent: { hex: "#e9d5ff" },
      ring: { hex: "#a855f7" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#7e22ce" },
    },
    sectionAccents: {
      exchanging: { primary: "#a855f7", secondary: "#c084fc" },
      transfer: { primary: "#ec4899", secondary: "#f472b6" },
      debt: { primary: "#8b5cf6", secondary: "#a855f7" },
      assetCreation: { primary: "#c084fc", secondary: "#e879f9" },
      account: { primary: "#818cf8", secondary: "#6366f1" },
      blockchain: { primary: "#6366f1", secondary: "#8b5cf6" },
      governance: { primary: "#9333ea", secondary: "#a855f7" },
      invoicing: { primary: "#f59e0b", secondary: "#fbbf24" },
      settings: { primary: "#d8b4fe", secondary: "#a855f7" },
      liquidityPools: { primary: "#0ea5e9", secondary: "#38bdf8" },
      community: { primary: "#e879f9", secondary: "#ec4899" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#a855f7", secondary: "#e879f9", tertiary: "#f59e0b" },
      pool: { primary: "#0ea5e9", secondary: "#a855f7", tertiary: "#38bdf8" },
      stake: { primary: "#a855f7", secondary: "#9333ea", tertiary: "#d946ef" },
      transfer: { primary: "#ec4899", secondary: "#a855f7", tertiary: "#f472b6" },
      dex: { primary: "#a855f7", secondary: "#6366f1", tertiary: "#0ea5e9" },
      proposals: { primary: "#9333ea", secondary: "#a855f7", tertiary: "#6366f1" },
      vote: { primary: "#a855f7", secondary: "#9333ea", tertiary: "#e879f9" },
      account: { primary: "#818cf8", secondary: "#a855f7", tertiary: "#0ea5e9" },
      settings: { primary: "#d8b4fe", secondary: "#a855f7", tertiary: "#6366f1" },
      featured: { primary: "#a855f7", secondary: "#e879f9", tertiary: "#6366f1" },
    },
  }),

  // ── Foundry Copper ─────────────────────────────────────────────────
  // Copper-led near-complement (12°/176°): leadership-flip twin of
  // terracottaTeal (teal-led), differentiated by dominance + umber surfaces.
  foundryCopper: makeTheme("foundryCopper", "Foundry Copper", "dark", { hex: "#78350f" }, {
    brand: { primary: "#e76f51", secondary: "#134e4a" },
    tokenOverrides: {
      primary: { hex: "#ea580c" },
      secondary: { hex: "#5eead4" },
      accent: { hex: "#fdba74" },
      ring: { hex: "#fb923c" },
      destructive: { hex: "#dc2626" },
      sidebarAccent: { hex: "#431407" },
    },
    sectionAccents: {
      exchanging: { primary: "#e76f51", secondary: "#ea580c" },
      transfer: { primary: "#ea580c", secondary: "#f97316" },
      debt: { primary: "#14b8a6", secondary: "#2dd4bf" },
      assetCreation: { primary: "#d97706", secondary: "#f59e0b" },
      account: { primary: "#0f766e", secondary: "#14b8a6" },
      blockchain: { primary: "#134e4a", secondary: "#0f766e" },
      governance: { primary: "#c2410c", secondary: "#e76f51" },
      invoicing: { primary: "#f59e0b", secondary: "#eab308" },
      settings: { primary: "#fdba74", secondary: "#fb923c" },
      liquidityPools: { primary: "#0f766e", secondary: "#06b6d4" },
      community: { primary: "#e76f51", secondary: "#f43f5e" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#e76f51", secondary: "#f59e0b", tertiary: "#ea580c" },
      pool: { primary: "#0f766e", secondary: "#14b8a6", tertiary: "#06b6d4" },
      stake: { primary: "#d97706", secondary: "#e76f51", tertiary: "#f59e0b" },
      transfer: { primary: "#ea580c", secondary: "#e76f51", tertiary: "#f59e0b" },
      dex: { primary: "#e76f51", secondary: "#0f766e", tertiary: "#14b8a6" },
      proposals: { primary: "#c2410c", secondary: "#e76f51", tertiary: "#0f766e" },
      vote: { primary: "#e76f51", secondary: "#134e4a", tertiary: "#a855f7" },
      account: { primary: "#0f766e", secondary: "#14b8a6", tertiary: "#e76f51" },
      settings: { primary: "#fdba74", secondary: "#fb923c", tertiary: "#0f766e" },
      featured: { primary: "#e76f51", secondary: "#ea580c", tertiary: "#0f766e" },
    },
  }),

  // ── Porcelain Glacier ──────────────────────────────────────────────
  // Ice analogous (187–200°): light-first twin of deepOcean (abyss dark),
  // differentiated by depth + frost-white settings anchor.
  porcelainGlacier: makeTheme("porcelainGlacier", "Porcelain Glacier", "light", { hex: "#164e63" }, {
    brand: { primary: "#0284c7", secondary: "#67e8f9" },
    tokenOverrides: {
      primary: { hex: "#0369a1" },
      secondary: { hex: "#7dd3fc" },
      accent: { hex: "#bae6fd" },
      ring: { hex: "#38bdf8" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#0c4a6e" },
    },
    sectionAccents: {
      exchanging: { primary: "#0284c7", secondary: "#38bdf8" },
      transfer: { primary: "#0ea5e9", secondary: "#7dd3fc" },
      debt: { primary: "#06b6d4", secondary: "#2dd4bf" },
      assetCreation: { primary: "#38bdf8", secondary: "#818cf8" },
      account: { primary: "#0369a1", secondary: "#0284c7" },
      blockchain: { primary: "#0c4a6e", secondary: "#075985" },
      governance: { primary: "#6366f1", secondary: "#818cf8" },
      invoicing: { primary: "#f59e0b", secondary: "#fbbf24" },
      // Near-white frost anchor: deliberately achromatic, exempt from gray guard.
      settings: { primary: "#f8fafc", secondary: "#bae6fd" },
      liquidityPools: { primary: "#06b6d4", secondary: "#38bdf8" },
      community: { primary: "#38bdf8", secondary: "#818cf8" },
    },
    // Info sits in-family (accepted same-class like ocean); icon+text carries it.
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#0284c7", secondary: "#38bdf8", tertiary: "#0ea5e9" },
      pool: { primary: "#06b6d4", secondary: "#0284c7", tertiary: "#38bdf8" },
      stake: { primary: "#6366f1", secondary: "#0284c7", tertiary: "#8b5cf6" },
      transfer: { primary: "#0ea5e9", secondary: "#0284c7", tertiary: "#38bdf8" },
      dex: { primary: "#0284c7", secondary: "#6366f1", tertiary: "#0ea5e9" },
      proposals: { primary: "#6366f1", secondary: "#818cf8", tertiary: "#0284c7" },
      vote: { primary: "#0284c7", secondary: "#6366f1", tertiary: "#38bdf8" },
      account: { primary: "#0369a1", secondary: "#0284c7", tertiary: "#0ea5e9" },
      settings: { primary: "#7dd3fc", secondary: "#38bdf8", tertiary: "#0284c7" },
      featured: { primary: "#0284c7", secondary: "#0ea5e9", tertiary: "#38bdf8" },
    },
  }),

  // ── Oxblood Library ────────────────────────────────────────────────
  // Oxblood/brass dark academia (343°/26°): depth-twin of dustyRose
  // (pastel light), differentiated by depth + finish. Danger nearness
  // accepted with icon+text mitigation (vintage/nordic pattern).
  oxbloodLibrary: makeTheme("oxbloodLibrary", "Oxblood Library", "dark", { hex: "#450a0a" }, {
    brand: { primary: "#9f1239", secondary: "#b45309" },
    tokenOverrides: {
      primary: { hex: "#e11d48" },
      secondary: { hex: "#d97706" },
      accent: { hex: "#fda4af" },
      ring: { hex: "#fb7185" },
      destructive: { hex: "#b91c1c" },
      sidebarAccent: { hex: "#4c0519" },
    },
    sectionAccents: {
      exchanging: { primary: "#9f1239", secondary: "#e11d48" },
      transfer: { primary: "#e11d48", secondary: "#f43f5e" },
      debt: { primary: "#15803d", secondary: "#166534" },
      assetCreation: { primary: "#b45309", secondary: "#d97706" },
      account: { primary: "#9f1239", secondary: "#881337" },
      blockchain: { primary: "#78350f", secondary: "#92400e" },
      governance: { primary: "#9f1239", secondary: "#7e22ce" },
      invoicing: { primary: "#d97706", secondary: "#b45309" },
      // Parchment anchor: near-white pair, exempt from gray guard.
      settings: { primary: "#fafaf9", secondary: "#f5f5f4" },
      liquidityPools: { primary: "#15803d", secondary: "#14b8a6" },
      community: { primary: "#e11d48", secondary: "#b45309" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#0ea5e9" },
    pageAccents: {
      instant_trade: { primary: "#9f1239", secondary: "#d97706", tertiary: "#e11d48" },
      pool: { primary: "#15803d", secondary: "#9f1239", tertiary: "#14b8a6" },
      stake: { primary: "#9f1239", secondary: "#881337", tertiary: "#d97706" },
      transfer: { primary: "#e11d48", secondary: "#9f1239", tertiary: "#d97706" },
      dex: { primary: "#9f1239", secondary: "#15803d", tertiary: "#d97706" },
      proposals: { primary: "#9f1239", secondary: "#7e22ce", tertiary: "#881337" },
      vote: { primary: "#9f1239", secondary: "#e11d48", tertiary: "#d97706" },
      account: { primary: "#881337", secondary: "#9f1239", tertiary: "#15803d" },
      settings: { primary: "#d97706", secondary: "#9f1239", tertiary: "#78716c" },
      featured: { primary: "#9f1239", secondary: "#e11d48", tertiary: "#d97706" },
    },
  }),

  // ── Graphite Signal ────────────────────────────────────────────────
  // Intentional monochrome: zinc-graphite field + single safety-orange
  // signal + paper anchors + one sky landmark. Restraint is the point
  // (corporate/nordic pattern). Warning nearness handled with dark-text
  // + double-border treatment (contrast pattern).
  // NOTE: seed is zinc-700, not near-black — a #27272a-class seed hits the
  // s=1 TinyColor boundary and tints surfaces blue; S5% keeps them neutral
  // in both modes. Section grays are near-white (guard-exempt), never mid-gray.
  graphiteSignal: makeTheme("graphiteSignal", "Graphite Signal", "dark", { hex: "#3f3f46" }, {
    brand: { primary: "#f97316", secondary: "#ea580c" },
    tokenOverrides: {
      primary: { hex: "#fb923c" },
      secondary: { hex: "#a1a1aa" },
      accent: { hex: "#fdba74" },
      ring: { hex: "#f97316" },
      destructive: { hex: "#ef4444" },
      sidebarAccent: { hex: "#3f3f46" },
    },
    sectionAccents: {
      exchanging: { primary: "#f97316", secondary: "#ea580c" },
      transfer: { primary: "#fb923c", secondary: "#f97316" },
      debt: { primary: "#0ea5e9", secondary: "#38bdf8" },
      assetCreation: { primary: "#f97316", secondary: "#fbbf24" },
      account: { primary: "#fafafa", secondary: "#f4f4f5" },
      blockchain: { primary: "#f4f4f5", secondary: "#fafafa" },
      governance: { primary: "#fb923c", secondary: "#ea580c" },
      invoicing: { primary: "#fbbf24", secondary: "#f59e0b" },
      settings: { primary: "#fafafa", secondary: "#f4f4f5" },
      liquidityPools: { primary: "#ea580c", secondary: "#f97316" },
      community: { primary: "#f97316", secondary: "#fb7185" },
    },
    statusAccents: { success: "#10b981", danger: "#ef4444", warning: "#f59e0b", info: "#38bdf8" },
    pageAccents: {
      instant_trade: { primary: "#f97316", secondary: "#a1a1aa", tertiary: "#ea580c" },
      pool: { primary: "#0ea5e9", secondary: "#f97316", tertiary: "#38bdf8" },
      stake: { primary: "#a1a1aa", secondary: "#71717a", tertiary: "#f97316" },
      transfer: { primary: "#f97316", secondary: "#fb923c", tertiary: "#a1a1aa" },
      dex: { primary: "#f97316", secondary: "#0ea5e9", tertiary: "#ea580c" },
      proposals: { primary: "#f97316", secondary: "#fb923c", tertiary: "#a1a1aa" },
      vote: { primary: "#f97316", secondary: "#a1a1aa", tertiary: "#8b5cf6" },
      account: { primary: "#a1a1aa", secondary: "#71717a", tertiary: "#f97316" },
      settings: { primary: "#a1a1aa", secondary: "#d4d4d8", tertiary: "#f97316" },
      featured: { primary: "#f97316", secondary: "#fb923c", tertiary: "#0ea5e9" },
    },
  }),
};

// @lat: [[stores#Theme stores]]
// --- Accent resolvers (fall back to defaults so partial themes are safe) ----
export function resolveBrand(theme: CustomTheme): AccentPair {
  if (theme?.brand) return theme.brand;
  if (theme && theme.id !== "default" && theme.seed?.hex) {
    const secondary = SECONDARY_HEX[theme.seed.hex] || theme.seed.hex;
    return { primary: theme.seed.hex, secondary };
  }
  return DEFAULT_BRAND;
}

// Neutral greys that are NOT part of any theme's chromatic identity. A section
// or item accent resolving to one of these (e.g. stale data persisted before a
// theme was fully coloured) is treated as "unthemed" so it never silently
// renders grey on an otherwise colourful theme.
const NEUTRAL_GRAYS = new Set([
  "#334155",
  "#475569",
  "#57534e",
  "#64748b",
  "#6b7280",
  "#71717a",
  "#78716c",
  "#94a3b8",
  "#9ca3af",
  "#a8a29e",
]);

// @lat: [[stores#Theme stores]]
// A single endpoint reads as "unthemed" when it is a dull mid-gray: low
// saturation but not near-white (near-white anchors are a deliberate,
// high-contrast choice, never stale data).
function looksUnthemed(hex: string): boolean {
  let hsl: { h: number; s: number; l: number } | null = null;
  try {
    hsl = hexToHsl(hex);
  } catch {
    return true;
  }
  if (!hsl) return true;
  if (hsl.l > 90) return false;
  return hsl.s < 14;
}

// @lat: [[stores#Theme stores]]
function isNeutralGray(pair: AccentPair | undefined): boolean {
  if (!pair) return false;
  const p = (pair.primary || "").toLowerCase();
  const s = (pair.secondary || "").toLowerCase();
  if (NEUTRAL_GRAYS.has(p) || NEUTRAL_GRAYS.has(s)) return true;
  // Generalise beyond the hardcoded list: near-achromatic, non-white pairs
  // count as unthemed too, so future grays and off-grays can't slip through.
  return looksUnthemed(p) || looksUnthemed(s);
}

// @lat: [[stores#Theme stores]]
// A section uses its explicit override if set. Otherwise the pristine "default"
// theme keeps the original multi-color design, while every other theme falls
// back to its brand pair so selecting a theme visibly recolors the whole app.
// For non-default themes a grey (unthemed) override is ignored so a section can
// never suddenly appear grey.
export function resolveSectionAccent(theme: CustomTheme, section: string): AccentPair {
  const override = theme?.sectionAccents?.[section as NavSection];
  if (override && !(theme && theme.id !== "default" && isNeutralGray(override)))
    return override;
  if (theme && theme.id !== "default") return resolveBrand(theme);
  return DEFAULT_SECTION_ACCENTS[section as NavSection] || DEFAULT_BRAND;
}

// @lat: [[stores#Theme stores]]
// Item cards keep their bespoke default only on the pristine "default" theme (or
// when their section is untouched); any other theme applies its section/brand
// color so the card grid follows the selected theme. As above, a grey override
// on a non-default theme is ignored so cards stay on-theme.
export function resolveItemAccent(
  theme: CustomTheme,
  itemSlug: string,
  section: string
): AccentPair {
  const sectionOverride = theme?.sectionAccents?.[section as NavSection];
  if (
    sectionOverride &&
    !(theme && theme.id !== "default" && isNeutralGray(sectionOverride))
  )
    return sectionOverride;
  if (theme && theme.id !== "default") return resolveBrand(theme);
  return (
    DEFAULT_ITEM_ACCENTS[itemSlug] ||
    DEFAULT_SECTION_ACCENTS[section as NavSection] ||
    DEFAULT_BRAND
  );
}

// @lat: [[stores#Theme stores]]
export function resolveStatus(theme: CustomTheme, role: StatusRole): string {
  return theme?.statusAccents?.[role] || DEFAULT_STATUS[role];
}

// @lat: [[stores#Theme stores]]
export function resolveStatusAll(theme: CustomTheme): Record<StatusRole, string> {
  return {
    success: resolveStatus(theme, "success"),
    danger: resolveStatus(theme, "danger"),
    warning: resolveStatus(theme, "warning"),
    info: resolveStatus(theme, "info"),
  };
}

// @lat: [[stores#Theme stores]]
// Dark-mode variants (SYS-03). Returns the theme's dark triple/status map, or
// null when the theme doesn't define one — null means "same in both modes"
// (buildAccentVars falls back to the light values per role), never defaults.
export function resolveDarkPageAccent(theme: CustomTheme, page: string): AccentTriple | null {
  return theme?.darkPageAccents?.[page] || null;
}

// @lat: [[stores#Theme stores]]
export function resolveDarkStatusAll(theme: CustomTheme): Partial<Record<StatusRole, string>> | null {
  if (!theme?.darkStatusAccents || !Object.keys(theme.darkStatusAccents).length) return null;
  return theme.darkStatusAccents;
}

// @lat: [[stores#Theme stores]]
// Page component accent triple. Precedence: explicit per-page override →
// theme-wide global accent (when set) → section-derived triple (non-default
// themes) → catalogued page default (default theme) → brand fallback.
// The section step keeps every page in its nav-section hue family on every
// theme; hand-tuned pageAccents and user-set globalAccent still win.
export function resolvePageAccent(theme: CustomTheme, page: string): AccentTriple {
  if (theme?.pageAccents?.[page]) return theme.pageAccents[page];
  if (theme?.globalAccent) return theme.globalAccent;
  const section = PAGE_SECTIONS[page];
  if (section && theme && theme.id !== "default") {
    return resolveSectionTriple(theme, section);
  }
  if (theme && theme.id === "default") {
    return PAGE_ACCENTS[page] || brandTriple(theme);
  }
  return brandTriple(theme);
}

type ThemeStore = {
  themes: Record<string, CustomTheme>;
  activeThemeId: string;
  pageThemeMap: Record<string, string>;
};

const DEFAULTS: ThemeStore = {
  themes: PRESET_THEMES,
  activeThemeId: "default",
  pageThemeMap: {},
};

export const $customTheme = persistentMap<ThemeStore>(
  "customTheme:",
  DEFAULTS,
  {
    encode: (v) => JSON.stringify(v),
    // persistentMap decodes each top-level key's value individually.
    decode: (str) => {
      try {
        return JSON.parse(str);
      } catch {
        return str;
      }
    },
  }
);

// @lat: [[stores#Theme stores]]
function genId(): string {
  return "theme_" + Math.random().toString(36).slice(2, 9);
}

// --- Draft theme (not persisted until the user clicks Save) -----------------
export const $draftTheme = atom<CustomTheme | null>(null);
// Tracks the name of the source theme when a draft was created via duplicate,
// so saveDraftTheme can decide whether to overwrite or create new.
export const $draftOriginalName = atom<string | null>(null);

// @lat: [[stores#Theme stores]]
export function createDraftTheme(name?: string): string {
  const id = "draft_" + genId();
  const theme = makeTheme(id, name || "New Theme", "light", {
    hex: "#7c3aed",
  });
  theme.draft = true;
  $draftTheme.set(theme);
  $draftOriginalName.set(null);
  return id;
}

// @lat: [[stores#Theme stores]]
export function duplicateDraftTheme(id: string): string | null {
  const src = $customTheme.get().themes[id];
  if (!src) return null;
  const newId = "draft_" + genId();
  const clone = structuredClone(src);
  let clonedName = `${src.name} copy`;
  if (clonedName.length > THEME_NAME_MAX_LENGTH) {
    clonedName = clonedName.slice(0, THEME_NAME_MAX_LENGTH);
  }
  const draft: CustomTheme = { ...clone, id: newId, name: clonedName, draft: true };
  $draftTheme.set(draft);
  $draftOriginalName.set(src.name);
  return newId;
}

// @lat: [[stores#Theme stores]]
export function isValidHexColor(hex: unknown): hex is string {
  return (
    typeof hex === "string" &&
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim())
  );
}

// @lat: [[stores#Theme stores]]
function sanitizePaletteRef(ref: unknown): PaletteRef | undefined {
  if (ref && typeof ref === "object" && isValidHexColor((ref as PaletteRef).hex)) {
    return { hex: (ref as PaletteRef).hex.trim() };
  }
  return undefined;
}

// @lat: [[stores#Theme stores]]
// Drop malformed hex values from a theme object so a bad import or draft can
// never emit "null" CSS variables (hexToHsl returns null for garbage, which
// would serialize into the injected <style>). Returns a shallow-cleaned copy;
// the seed is validated by callers (a theme without a valid seed is rejected).
export function sanitizeThemeColors<T extends CustomTheme>(theme: T): T {
  const cleanRefMap = (
    map: Record<string, PaletteRef> | undefined
  ): Record<string, PaletteRef> | undefined => {
    if (!map) return map;
    const out: Record<string, PaletteRef> = {};
    for (const [k, v] of Object.entries(map)) {
      const clean = sanitizePaletteRef(v);
      if (clean) out[k] = clean;
    }
    return out;
  };
  const cleanPair = (
    pair: AccentPair | undefined
  ): AccentPair | undefined => {
    if (!pair) return pair;
    if (isValidHexColor(pair.primary) && isValidHexColor(pair.secondary)) {
      return { primary: pair.primary.trim(), secondary: pair.secondary.trim() };
    }
    return undefined;
  };
  const cleanTriple = (
    triple: AccentTriple | undefined
  ): AccentTriple | undefined => {
    if (!triple) return triple;
    if (
      isValidHexColor(triple.primary) &&
      isValidHexColor(triple.secondary) &&
      isValidHexColor(triple.tertiary)
    ) {
      return {
        primary: triple.primary.trim(),
        secondary: triple.secondary.trim(),
        tertiary: triple.tertiary.trim(),
      };
    }
    return undefined;
  };
  const cleanRecord = <T,>(
    map: Record<string, T | undefined> | undefined,
    clean: (v: T) => T | undefined
  ): Record<string, T> | undefined => {
    if (!map) return map;
    const out: Record<string, T> = {};
    for (const [k, v] of Object.entries(map)) {
      const c = clean(v as T);
      if (c) out[k] = c;
    }
    return out;
  };
  const cleanStatus = (
    map: Partial<Record<StatusRole, string>> | undefined
  ): Partial<Record<StatusRole, string>> | undefined => {
    if (!map) return map;
    const out: Partial<Record<StatusRole, string>> = {};
    for (const [k, v] of Object.entries(map)) {
      if (isValidHexColor(v)) out[k as StatusRole] = (v as string).trim();
    }
    return out;
  };
  return {
    ...theme,
    seed: sanitizePaletteRef(theme.seed) || { hex: "#7c3aed" },
    tokenOverrides: cleanRefMap(theme.tokenOverrides) || {},
    brand: cleanPair(theme.brand),
    sectionAccents: cleanRecord(theme.sectionAccents, cleanPair) || {},
    statusAccents: cleanStatus(theme.statusAccents) || {},
    pageAccents: cleanRecord(theme.pageAccents, cleanTriple) || {},
    globalAccent: cleanTriple(theme.globalAccent),
    darkPageAccents: cleanRecord(theme.darkPageAccents, cleanTriple),
    darkStatusAccents: cleanStatus(theme.darkStatusAccents),
  };
}

// @lat: [[stores#Theme stores]]
export function saveDraftTheme(
  draft: CustomTheme,
  editedName: string
): { id: string; isNew: boolean } {
  const themes = { ...$customTheme.get().themes };
  const trimmedName = editedName.trim();
  // Find existing non-preset, non-draft theme with matching name
  const existingId = Object.keys(themes).find(
    (k) => !PRESET_THEMES[k] && !themes[k]!.draft && themes[k]!.name === trimmedName
  );
  if (existingId) {
    // Overwrite existing theme (keep its id)
    const { draft: _draft, ...saved } = sanitizeThemeColors({ ...draft, id: existingId, name: trimmedName });
    themes[existingId] = saved;
    $customTheme.setKey("themes", themes);
    $draftTheme.set(null);
    $draftOriginalName.set(null);
    return { id: existingId, isNew: false };
  }
  // Create new theme
  const newId = genId();
  const { draft: _draft, ...saved } = sanitizeThemeColors({ ...draft, id: newId, name: trimmedName });
  themes[newId] = saved;
  $customTheme.setKey("themes", themes);
  $draftTheme.set(null);
  $draftOriginalName.set(null);
  return { id: newId, isNew: true };
}

// @lat: [[stores#Theme stores]]
export function discardDraftTheme() {
  $draftTheme.set(null);
  $draftOriginalName.set(null);
}

// @lat: [[stores#Theme stores]]
export function isDraftTheme(id: string): boolean {
  return $draftTheme.get()?.id === id;
}

// @lat: [[stores#Theme stores]]
export function getThemes(): Record<string, CustomTheme> {
  return $customTheme.get().themes || {};
}

// @lat: [[stores#Theme stores]]
export function getActiveTheme(): CustomTheme {
  const state = $customTheme.get();
  return state.themes[state.activeThemeId] || PRESET_THEMES.default!;
}

// @lat: [[stores#Theme stores]]
export function getThemeForPage(pageSlug: string): CustomTheme {
  const state = $customTheme.get();
  const mapped = state.pageThemeMap[pageSlug];
  if (mapped && state.themes[mapped]) return state.themes[mapped];
  return state.themes[state.activeThemeId] || PRESET_THEMES.default!;
}

// @lat: [[stores#Theme stores]]
export function setActiveTheme(id: string) {
  if (!$customTheme.get().themes[id]) return;
  $customTheme.setKey("activeThemeId", id);
}

// @lat: [[stores#Theme stores]]
export function setPageTheme(pageSlug: string, themeId: string | null) {
  const map = { ...$customTheme.get().pageThemeMap };
  if (!themeId) delete map[pageSlug];
  else map[pageSlug] = themeId;
  $customTheme.setKey("pageThemeMap", map);
}

// @lat: [[stores#Theme stores]]
export function updateTheme(id: string, patch: Partial<CustomTheme>) {
  // If editing a draft, update the draft atom instead of the persistent store
  if ($draftTheme.get()?.id === id) {
    $draftTheme.set({ ...$draftTheme.get()!, ...patch });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  if (!themes[id]) return;
  themes[id] = { ...themes[id], ...patch };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updateThemeSeed(id: string, seed: PaletteRef) {
  updateTheme(id, { seed });
}

// @lat: [[stores#Theme stores]]
export function updateThemeToken(id: string, token: string, ref: PaletteRef | null) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    const overrides = { ...draft.tokenOverrides };
    if (!ref) delete overrides[token];
    else overrides[token] = ref;
    $draftTheme.set({ ...draft, tokenOverrides: overrides });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  const overrides = { ...theme.tokenOverrides };
  if (!ref) delete overrides[token];
  else overrides[token] = ref;
  themes[id] = { ...theme, tokenOverrides: overrides };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updateBrand(id: string, brand: AccentPair) {
  updateTheme(id, { brand });
}

// @lat: [[stores#Theme stores]]
export function updateSectionAccent(
  id: string,
  section: string,
  pair: AccentPair | null
) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    const sectionAccents = { ...(draft.sectionAccents || {}) };
    if (!pair) delete sectionAccents[section as NavSection];
    else sectionAccents[section as NavSection] = pair;
    $draftTheme.set({ ...draft, sectionAccents });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  const sectionAccents = { ...(theme.sectionAccents || {}) };
  if (!pair) delete sectionAccents[section as NavSection];
  else sectionAccents[section as NavSection] = pair;
  themes[id] = { ...theme, sectionAccents };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updateStatusAccent(id: string, role: StatusRole, color: string) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    $draftTheme.set({
      ...draft,
      statusAccents: { ...(draft.statusAccents || {}), [role]: color },
    });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  themes[id] = {
    ...theme,
    statusAccents: { ...(theme.statusAccents || {}), [role]: color },
  };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updatePageAccent(id: string, page: string, triple: AccentTriple | null) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    const pageAccents = { ...(draft.pageAccents || {}) };
    if (!triple) delete pageAccents[page];
    else pageAccents[page] = triple;
    $draftTheme.set({ ...draft, pageAccents });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  const pageAccents = { ...(theme.pageAccents || {}) };
  if (!triple) delete pageAccents[page];
  else pageAccents[page] = triple;
  themes[id] = { ...theme, pageAccents };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updateDarkPageAccent(id: string, page: string, triple: AccentTriple | null) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    const darkPageAccents = { ...(draft.darkPageAccents || {}) };
    if (!triple) delete darkPageAccents[page];
    else darkPageAccents[page] = triple;
    $draftTheme.set({ ...draft, darkPageAccents });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  const darkPageAccents = { ...(theme.darkPageAccents || {}) };
  if (!triple) delete darkPageAccents[page];
  else darkPageAccents[page] = triple;
  themes[id] = { ...theme, darkPageAccents };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updateDarkStatusAccent(id: string, role: StatusRole, color: string | null) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    const darkStatusAccents = { ...(draft.darkStatusAccents || {}) };
    if (!color) delete darkStatusAccents[role];
    else darkStatusAccents[role] = color;
    $draftTheme.set({ ...draft, darkStatusAccents });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  const darkStatusAccents = { ...(theme.darkStatusAccents || {}) };
  if (!color) delete darkStatusAccents[role];
  else darkStatusAccents[role] = color;
  themes[id] = { ...theme, darkStatusAccents };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function updateGlobalAccent(id: string, triple: AccentTriple | null) {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    $draftTheme.set({ ...draft, globalAccent: triple || undefined });
    return;
  }
  const themes = { ...$customTheme.get().themes };
  const theme = themes[id];
  if (!theme) return;
  themes[id] = { ...theme, globalAccent: triple || undefined };
  $customTheme.setKey("themes", themes);
}

// @lat: [[stores#Theme stores]]
export function createTheme(name?: string): string {
  const id = genId();
  const themes = { ...$customTheme.get().themes };
  themes[id] = makeTheme(id, name || "New Theme", "light", {
    hex: "#7c3aed",
  });
  $customTheme.setKey("themes", themes);
  $customTheme.setKey("activeThemeId", id);
  return id;
}

// @lat: [[stores#Theme stores]]
export function duplicateTheme(id: string): string | null {
  const src = $customTheme.get().themes[id];
  if (!src) return null;
  const newId = genId();
  const themes = { ...$customTheme.get().themes };
  themes[newId] = { ...structuredClone(src), id: newId, name: `${src.name} copy` };
  $customTheme.setKey("themes", themes);
  $customTheme.setKey("activeThemeId", newId);
  return newId;
}

// @lat: [[stores#Theme stores]]
export function deleteTheme(id: string) {
  if (PRESET_THEMES[id]) return; // never delete built-in presets
  const state = $customTheme.get();
  const themes = { ...state.themes };
  delete themes[id];
  const map = { ...state.pageThemeMap };
  for (const k of Object.keys(map)) if (map[k] === id) delete map[k];
  $customTheme.setKey("themes", themes);
  $customTheme.setKey("pageThemeMap", map);
  if (state.activeThemeId === id) $customTheme.setKey("activeThemeId", "default");
}

// @lat: [[stores#Theme stores]]
export function renameTheme(id: string, name: string) {
  updateTheme(id, { name });
}

// @lat: [[stores#Theme stores]]
export function exportTheme(id: string): string {
  const draft = $draftTheme.get();
  if (draft?.id === id) {
    const { draft: _draft, ...exportable } = draft;
    return JSON.stringify(exportable, null, 2);
  }
  const theme = $customTheme.get().themes[id];
  return theme ? JSON.stringify(theme, null, 2) : "";
}

// @lat: [[stores#Theme stores]]
export function importTheme(json: string): string | null {
  try {
    const parsed = JSON.parse(json) as CustomTheme;
    if (!parsed || !sanitizePaletteRef(parsed.seed)) return null;
    const id = genId();
    const themes = { ...$customTheme.get().themes };
    const cleaned = sanitizeThemeColors({
      ...parsed,
      id,
      name: parsed.name ? `${parsed.name} (imported)` : "Imported theme",
      tokenOverrides: parsed.tokenOverrides || {},
      brand: parsed.brand,
      sectionAccents: parsed.sectionAccents || {},
      statusAccents: parsed.statusAccents || {},
      pageAccents: parsed.pageAccents || {},
      globalAccent: parsed.globalAccent,
      darkPageAccents: parsed.darkPageAccents,
      darkStatusAccents: parsed.darkStatusAccents,
    });
    const { draft: _draft, ...saved } = cleaned;
    themes[id] = saved;
    $customTheme.setKey("themes", themes);
    $customTheme.setKey("activeThemeId", id);
    return id;
  } catch {
    return null;
  }
}

// @lat: [[stores#Theme stores]]
export function resetThemes() {
  $customTheme.setKey("themes", PRESET_THEMES);
  $customTheme.setKey("activeThemeId", "default");
  $customTheme.setKey("pageThemeMap", {});
}

// @lat: [[stores#Theme stores]]
// Compiled CSS for a theme; empty string means "use globals.css as-is".
export function compileThemeCss(theme: CustomTheme): string {
  // The pristine "default" preset applies NO token overrides, so the app keeps
  // the exact shipped globals.css neutral surfaces (both :root and .dark) —
  // identical to the pre-theme-system look. Per-page accent vars are still
  // injected separately by CustomThemeStyle so pages keep their catalogued
  // colors (now readable in dark mode after the -fg fix).
  if (theme && theme.id === "default") return "";
  try {
    return buildThemeCss(theme);
  } catch {
    return "";
  }
}

// @lat: [[stores#Theme stores]]
// Persist the active (global) theme CSS so the blocking <head> script can
// apply it before first paint on the next load, just like the dark-mode class.
// NOTE (accepted tradeoff, SYS-09): only the global token CSS is persisted,
// not the per-page --accent-* vars (which need $currentPage, unavailable to
// the head script). On reload onto a colourful non-default page there can be a
// one-frame accent flash (default-purple → theme) after hydration; tokens
// themselves are FOUC-free. Fixing fully would require a persisted
// pathname→slug→accent map in the head script.
function persistActiveCss() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(
      ACTIVE_CSS_KEY,
      JSON.stringify(compileThemeCss(getActiveTheme()))
    );
  } catch {
    /* ignore quota / serialization errors */
  }
}

// One-time forward migration, run on app load (client only).
// persistentMap rehydrates `themes` from localStorage wholesale, so newly
// shipped presets would otherwise stay invisible until the user clears app
// storage. This adds missing preset ids only — user-created themes are never
// touched, and in-place edits (including edits to presets, which updateTheme
// allows) are never overwritten. Preset fixes that must reach edited copies
// need a versioned migration, not a silent overwrite.
//
// NOTE: the persisted value is read from localStorage directly, NOT via
// $customTheme.get(). persistentMap loads storage on first subscribe
// (restore-on-mount), so during module evaluation the live store is still
// empty and merging against it would clobber the user's saved themes.
const PRESET_STORE_PREFIX = "customTheme:";

// @lat: [[stores#Theme stores]]
function readPersistedKey<T>(key: string): T | undefined {
  try {
    if (typeof localStorage === "undefined") return undefined;
    const raw = localStorage.getItem(PRESET_STORE_PREFIX + key);
    if (raw == null) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

// @lat: [[stores#Theme stores]]
export function ensurePresetThemes(): void {
  if (typeof window === "undefined") return;
  try {
    const stored = readPersistedKey<Record<string, CustomTheme>>("themes");
    if (!stored || typeof stored !== "object") {
      // Nothing usable persisted: seed defaults only when the live store is
      // also empty (fresh boot pre-mount) — never overwrite a populated store.
      const live = $customTheme.get().themes;
      if (!live || typeof live !== "object" || Object.keys(live).length === 0) {
        $customTheme.setKey("themes", { ...PRESET_THEMES });
      }
      return;
    }
    let missing: Record<string, CustomTheme> | null = null;
    for (const [id, preset] of Object.entries(PRESET_THEMES)) {
      if (!stored[id]) {
        if (!missing) missing = {};
        missing[id] = preset;
      }
    }
    const themes = missing ? { ...stored, ...missing } : stored;
    if (missing) $customTheme.setKey("themes", themes);
    // Drop page→theme mappings pointing at themes that no longer exist
    // (e.g. a deleted custom theme) — dead weight, and never a user theme.
    const map = readPersistedKey<Record<string, string>>("pageThemeMap");
    if (map && typeof map === "object") {
      let stale = false;
      const next = { ...map };
      for (const k of Object.keys(next)) {
        if (!themes[next[k]!]) {
          delete next[k];
          stale = true;
        }
      }
      if (stale) $customTheme.setKey("pageThemeMap", next);
    }
    // The read paths already fall back, but keep the stored id valid too.
    const active = readPersistedKey<string>("activeThemeId");
    if (typeof active === "string" && active && !themes[active]) {
      $customTheme.setKey("activeThemeId", "default");
    }
  } catch {
    // Never break boot on storage errors (private mode, quota, corruption).
  }
}

if (typeof window !== "undefined") {
  ensurePresetThemes();
  persistActiveCss();
  $customTheme.listen(() => persistActiveCss());
}
