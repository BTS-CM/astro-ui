import { List } from "react-window";
import type { LegacyListComponent } from "@/types/ui";

/**
 * react-window v2 `List` viewed through the app's legacy props (height/width
 * plus a row component typed by its row props).
 *
 * v2 renamed the component and moved sizing to CSS; this single cast keeps
 * every existing call site working unchanged instead of repeating the alias
 * in dozens of files. The cast is the third-party boundary: the runtime value
 * is exactly `List`.
 */
export const LegacyList = List as LegacyListComponent;
