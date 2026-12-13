import { persistentMap } from "@nanostores/persistent";
import { atom } from "nanostores";
import { buildThemeCss } from "@/lib/tailwindPalette.ts";
import { makeTheme, PRESET_THEMES } from "./presets.ts";
import {
	type AccentPair,
	type AccentTriple,
	type CustomTheme,
	type NavSection,
	type PaletteRef,
	type StatusRole,
	THEME_NAME_MAX_LENGTH,
} from "./types.ts";

export * from "./types.ts";
export * from "./presets.ts";
export * from "./resolvers.ts";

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
const THEME_NAME_RE = /^[a-zA-Z0-9 ]*$/;

// @lat: [[stores#Theme stores]]
export function isValidThemeName(name: string): boolean {
	return name.trim().length > 0 && name.length <= THEME_NAME_MAX_LENGTH && THEME_NAME_RE.test(name);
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

export const $customTheme = persistentMap<ThemeStore>("customTheme:", DEFAULTS, {
	encode: (v) => JSON.stringify(v),
	// persistentMap decodes each top-level key's value individually.
	decode: (str) => {
		try {
			return JSON.parse(str);
		} catch {
			return str;
		}
	},
});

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
	return typeof hex === "string" && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex.trim());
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
		map: Record<string, PaletteRef> | undefined,
	): Record<string, PaletteRef> | undefined => {
		if (!map) return map;
		const out: Record<string, PaletteRef> = {};
		for (const [k, v] of Object.entries(map)) {
			const clean = sanitizePaletteRef(v);
			if (clean) out[k] = clean;
		}
		return out;
	};
	const cleanPair = (pair: AccentPair | undefined): AccentPair | undefined => {
		if (!pair) return pair;
		if (isValidHexColor(pair.primary) && isValidHexColor(pair.secondary)) {
			return { primary: pair.primary.trim(), secondary: pair.secondary.trim() };
		}
		return undefined;
	};
	const cleanTriple = (triple: AccentTriple | undefined): AccentTriple | undefined => {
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
	const cleanRecord = <T>(
		map: Record<string, T | undefined> | undefined,
		clean: (v: T) => T | undefined,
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
		map: Partial<Record<StatusRole, string>> | undefined,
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
	editedName: string,
): { id: string; isNew: boolean } {
	const themes = { ...$customTheme.get().themes };
	const trimmedName = editedName.trim();
	// Find existing non-preset, non-draft theme with matching name
	const existingId = Object.keys(themes).find(
		(k) => !PRESET_THEMES[k] && !themes[k]!.draft && themes[k]!.name === trimmedName,
	);
	if (existingId) {
		// Overwrite existing theme (keep its id)
		const { draft: _draft, ...saved } = sanitizeThemeColors({
			...draft,
			id: existingId,
			name: trimmedName,
		});
		themes[existingId] = saved;
		$customTheme.setKey("themes", themes);
		$draftTheme.set(null);
		$draftOriginalName.set(null);
		return { id: existingId, isNew: false };
	}
	// Create new theme
	const newId = genId();
	const { draft: _draft, ...saved } = sanitizeThemeColors({
		...draft,
		id: newId,
		name: trimmedName,
	});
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
export function updateSectionAccent(id: string, section: string, pair: AccentPair | null) {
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
		localStorage.setItem(ACTIVE_CSS_KEY, JSON.stringify(compileThemeCss(getActiveTheme())));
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
