/**
 * The shared i18next instance and the persisted locale atom.
 *
 * Kept separate from `i18n.ts` so modules that only read translations (for
 * example `windowTitle.ts`) don't form an import cycle with the initializer.
 */
import { persistentAtom } from "@nanostores/persistent";
import i18n from "i18next";

const locale = persistentAtom("locale", "en");

export { i18n, locale };
