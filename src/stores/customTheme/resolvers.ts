import { hexToHsl } from "@/lib/tailwindPalette.ts";
import { PAGE_ACCENTS, PAGE_SECTIONS } from "./presets.ts";
import {
	type AccentPair,
	type AccentTriple,
	type CustomTheme,
	DEFAULT_BRAND,
	DEFAULT_ITEM_ACCENTS,
	DEFAULT_SECTION_ACCENTS,
	DEFAULT_STATUS,
	type NavSection,
	type StatusRole,
} from "./types.ts";

const SECONDARY_HEX: Record<string, string> = {
	"#64748b": "#6b7280",
	"#6b7280": "#71717a",
	"#71717a": "#64748b",
	"#ef4444": "#f97316",
	"#f97316": "#f59e0b",
	"#f59e0b": "#f97316",
	"#eab308": "#f59e0b",
	"#84cc16": "#22c55e",
	"#22c55e": "#10b981",
	"#10b981": "#14b8a6",
	"#14b8a6": "#06b6d4",
	"#06b6d4": "#0ea5e9",
	"#0ea5e9": "#3b82f6",
	"#3b82f6": "#6366f1",
	"#6366f1": "#8b5cf6",
	"#8b5cf6": "#d946ef",
	"#a855f7": "#8b5cf6",
	"#d946ef": "#ec4899",
	"#ec4899": "#f43f5e",
	"#f43f5e": "#ef4444",
};
const TERTIARY_HEX: Record<string, string> = {
	"#64748b": "#71717a",
	"#6b7280": "#64748b",
	"#71717a": "#6b7280",
	"#ef4444": "#f59e0b",
	"#f97316": "#eab308",
	"#f59e0b": "#eab308",
	"#eab308": "#84cc16",
	"#84cc16": "#10b981",
	"#22c55e": "#14b8a6",
	"#10b981": "#06b6d4",
	"#14b8a6": "#0ea5e9",
	"#06b6d4": "#3b82f6",
	"#0ea5e9": "#6366f1",
	"#3b82f6": "#8b5cf6",
	"#6366f1": "#d946ef",
	"#8b5cf6": "#a855f7",
	"#a855f7": "#d946ef",
	"#d946ef": "#f43f5e",
	"#ec4899": "#ef4444",
	"#f43f5e": "#f97316",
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
	if (override && !(theme && theme.id !== "default" && isNeutralGray(override))) return override;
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
	section: string,
): AccentPair {
	const sectionOverride = theme?.sectionAccents?.[section as NavSection];
	if (sectionOverride && !(theme && theme.id !== "default" && isNeutralGray(sectionOverride)))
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
export function resolveDarkStatusAll(
	theme: CustomTheme,
): Partial<Record<StatusRole, string>> | null {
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
