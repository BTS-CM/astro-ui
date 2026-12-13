// Shared theme types plus the default accent/status palettes they describe.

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
export const DEFAULT_BRAND: AccentPair = { primary: "#6366f1", secondary: "#d946ef" };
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
