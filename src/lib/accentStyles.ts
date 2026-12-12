// Inline style accent system — replaces accentClasses.js for hex-first themes.
// All functions accept hex color strings and return CSS property objects
// suitable for use with React's `style` prop.

// Inline style accent system — replaces accentClasses.js for hex-first themes.
// All functions accept hex color strings and return CSS property objects
// suitable for use with React's `style` prop.
import { hexToHsl, hexToRgb } from "@/lib/tailwindPalette.ts";

/** A React-style CSS declaration with a background. */
export interface AccentBackground {
	background: string;
}
/** A React-style CSS declaration with a foreground color. */
export interface AccentColor {
	color: string;
}
/** A React-style CSS declaration with a border color. */
export interface AccentBorder {
	borderColor: string;
}
/** Chip styling: tinted background, readable text, hairline border. */
export interface AccentChip {
	background: string;
	color: string;
	border: string;
}

/** Sidebar/page navigation accent set. */
export interface NavAccentStyles {
	color: AccentColor;
	bg: AccentBackground;
	border: AccentBorder;
	chip: AccentChip;
	chipBg: AccentBackground;
	dot: AccentBackground;
	bar: AccentBackground;
}

/** Home item-card accent set. */
export interface ItemAccentStyles {
	bar: AccentBackground;
	chip: AccentChip;
	glow: AccentBackground;
	text: AccentColor;
}

/** Home section accent set (border, gradient, icon, blobs, underline). */
export interface SectionAccentStyles {
	border: AccentBorder;
	bg: AccentBackground;
	iconBg: AccentBackground;
	iconBorder: { border: string };
	iconText: AccentColor;
	blobA: AccentBackground;
	blobB: AccentBackground;
	dot: AccentBackground;
	underline: AccentBackground;
}

/** Brand hero panel accent set. */
export interface BrandHeroStyles {
	panel: AccentBackground;
	blobA: AccentBackground;
	blobB: AccentBackground;
}

/** Status-role accent set. */
export interface StatusAccentStyles {
	text: AccentColor;
	chip: AccentChip;
	glow: AccentBackground;
	dot: AccentBackground;
	bg: AccentBackground;
	border: AccentBorder;
}

// @lat: [[lib#Theming and color]]
function hexToRGBA(hex: string, alpha: number): string {
	const rgb = hexToRgb(hex);
	if (!rgb) return `rgba(128,128,128,${alpha})`;
	return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
}

// @lat: [[lib#Theming and color]]
// Hue-preserving, readable text color for an accent that sits on a low-alpha
// accent tint (light in light mode, dark in dark mode). A fixed readable
// lightness per mode keeps contrast high while preserving the accent identity
// (unlike readableForeground, which collapses to pure black/white and loses
// the hue — invisible on a same-hue tinted chip).
function readableAccent(hex: string, isDark: boolean): string {
	const hsl = hexToHsl(hex);
	if (!hsl) return isDark ? "0 0% 96%" : "0 0% 12%";
	const s = Math.min(100, Math.max(48, hsl.s));
	const l = isDark ? 70 : 34;
	return `${hsl.h} ${s}% ${l}%`;
}

// @lat: [[lib#Theming and color]]
// --- Navigation (single color) ---------------------------------------------
export function getNavAccentStyles(hex: string, isDark = false): NavAccentStyles {
	const fg = `hsl(${readableAccent(hex, isDark)})`;
	const textColor = isDark ? "#ffffff" : fg;
	return {
		color: { color: textColor },
		bg: { background: hexToRGBA(hex, 0.15) },
		border: { borderColor: hexToRGBA(hex, 0.3) },
		chip: {
			background: hexToRGBA(hex, 0.3),
			color: textColor,
			border: `1px solid ${hexToRGBA(hex, 0.5)}`,
		},
		chipBg: { background: hexToRGBA(hex, 0.15) },
		dot: { background: hex },
		bar: { background: `linear-gradient(to right, ${hex}, ${hex})` },
	};
}

// @lat: [[lib#Theming and color]]
// --- Home item cards (primary + secondary) ---------------------------------
export function itemAccentStyles(
	primary: string,
	secondary?: string,
	isDark = false,
): ItemAccentStyles {
	const fg = `hsl(${readableAccent(primary, isDark)})`;
	const iconColor = isDark ? "#ffffff" : fg;
	return {
		bar: { background: `linear-gradient(to right, ${primary}, ${secondary || primary})` },
		chip: {
			background: hexToRGBA(primary, 0.3),
			color: iconColor,
			border: `1px solid ${hexToRGBA(primary, 0.5)}`,
		},
		glow: { background: hexToRGBA(primary, 0.3) },
		text: { color: iconColor },
	};
}

// @lat: [[lib#Theming and color]]
// --- Home sections (primary + secondary) -----------------------------------
export function sectionAccentStyles(
	primary: string,
	secondary?: string,
	isDark = false,
): SectionAccentStyles {
	const fg = `hsl(${readableAccent(primary, isDark)})`;
	const iconColor = isDark ? "#ffffff" : fg;
	return {
		border: { borderColor: hexToRGBA(primary, 0.2) },
		bg: {
			background: `linear-gradient(135deg, ${hexToRGBA(primary, 0.15)}, ${hexToRGBA(secondary || primary, 0.1)})`,
		},
		iconBg: { background: hexToRGBA(primary, 0.15) },
		iconBorder: { border: `1px solid ${hexToRGBA(primary, 0.25)}` },
		iconText: { color: iconColor },
		blobA: { background: hexToRGBA(primary, 0.3) },
		blobB: { background: hexToRGBA(secondary || primary, 0.2) },
		dot: { background: primary },
		underline: {
			background: `linear-gradient(to right, transparent, ${hexToRGBA(primary, 0.6)}, transparent)`,
		},
	};
}

// @lat: [[lib#Theming and color]]
// --- Brand: hero panel + page-header backdrop (primary + secondary) ---------
export function brandHeroStyles(primary: string, secondary?: string): BrandHeroStyles {
	return {
		panel: {
			background: `linear-gradient(135deg, ${hexToRGBA(primary, 0.06)}, rgba(255,255,255,0.04), ${hexToRGBA(secondary || primary, 0.03)})`,
		},
		blobA: { background: hexToRGBA(primary, 0.2) },
		blobB: { background: hexToRGBA(secondary || primary, 0.15) },
	};
}

// @lat: [[lib#Theming and color]]
export function brandBackdropStyles(primary: string, secondary?: string): AccentBackground {
	return {
		background: `linear-gradient(to right, ${hexToRGBA(primary, 0.05)}, ${hexToRGBA(secondary || primary, 0.03)})`,
	};
}

// @lat: [[lib#Theming and color]]
// --- Status roles (single color): success / danger / warning / info --------
export function statusAccentStyles(hex: string, isDark = false): StatusAccentStyles {
	const fg = `hsl(${readableAccent(hex, isDark)})`;
	return {
		text: { color: fg },
		chip: {
			background: hexToRGBA(hex, 0.3),
			color: fg,
			border: `1px solid ${hexToRGBA(hex, 0.5)}`,
		},
		glow: { background: hexToRGBA(hex, 0.3) },
		dot: { background: hex },
		bg: { background: hexToRGBA(hex, 0.15) },
		border: { borderColor: hexToRGBA(hex, 0.2) },
	};
}
