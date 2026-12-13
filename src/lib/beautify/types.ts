// Shared types for the operation beautifiers. Every operation id has its own
// payload shape, so contents are read dynamically instead of narrowed.
import type { Asset, ObjectId } from "@/types/chain";

/** A fetched account, as resolved by the caller for operation display. */
export interface AccountResult {
	id: ObjectId;
	name?: string;
	accountName?: string;
}

/** The subset of a fetched asset used to format operation amounts. */
export type AssetResult = Pick<Asset, "id" | "symbol" | "precision"> & {
	/** Only present when callers resolve full asset objects, not compact lookups. */
	is_prediction_market?: boolean;
};

/** One rendered row of a beautified operation. */
export interface OperationRow {
	key: string;
	params?: Record<string, unknown>;
}

/**
 * Raw operation payload from the node. Every operation id has its own shape,
 * so fields are read dynamically instead of being narrowed per branch.
 */
export type OperationContent = Record<string, any>; // dynamic JSON-RPC operation payload

/** Nft metadata embedded in an asset description. */
export interface NftObject {
	acknowledgements?: string;
	artist?: string;
	attestation?: string;
	holder_license?: string;
	license?: string;
	narrative?: string;
	title?: string;
	tags?: string[];
	type?: string;
	[key: string]: unknown;
}

/** Parsed `options.description` of an asset (JSON string or object). */
export interface AssetDescription {
	main?: string;
	market?: string;
	short_name?: string;
	nft_object?: NftObject | null;
	[key: string]: unknown;
}

/** Operation type metadata used to label a beautified operation. */
export interface OperationTypeDescriptor {
	method: string;
}

/** Result of beautifying one operation. */
export interface BeautifiedOperation {
	title: string;
	opType: number;
	method: string;
	op: OperationContent;
	operation: unknown[];
	rows?: OperationRow[];
}

/** Everything an operation-family formatter needs to render its rows. */
export interface BeautifyContext {
	accountResults: AccountResult[];
	assetResults: AssetResult[];
	opContents: OperationContent;
	opType: number;
	currentOperation: BeautifiedOperation;
}

/**
 * A per-operation formatter that fills `currentOperation.rows` when it matches.
 * Returning rows short-circuits `beautify` with that value (some operations
 * render a plain row list instead of the operation envelope).
 */
export type OperationFormatter = (ctx: BeautifyContext) => OperationRow[] | void;
