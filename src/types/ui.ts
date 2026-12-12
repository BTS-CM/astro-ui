/**
 * Shared React-layer types used across components.
 *
 * Domain/chain shapes live in `@/types/chain`; this module only holds UI
 * plumbing that many React components need (translation function, the
 * react-window compatibility props).
 */
import type { ComponentType, ReactElement } from "react";
import type { ListProps, RowComponentProps } from "react-window";
import type { useTranslation } from "react-i18next";

/** Translation function from react-i18next. */
export type Translator = ReturnType<typeof useTranslation>["t"];

/**
 * react-window v2 `List` props as used in this app.
 *
 * v2 dropped `height`/`width` (sizing is CSS-driven) while legacy call sites
 * still pass them as attributes, and row components are typed against their
 * row props (v2 passes `ariaAttributes`/`index`/`style` on top of them).
 */
export type LegacyListProps<RowProps extends object> = Omit<
  ListProps<RowProps>,
  "rowComponent"
> & {
  height?: number | string;
  width?: number | string;
  rowComponent?: ComponentType<RowComponentProps<RowProps>>;
};

/** Convenience call signature for the cast `List` used by legacy call sites. */
export type LegacyListComponent = <RowProps extends object>(
  props: LegacyListProps<RowProps>
) => ReactElement | null;

/** One row component as consumed by react-window v2. */
export type VirtualRowComponent<RowProps extends object> = ComponentType<
  RowComponentProps<RowProps>
>;
