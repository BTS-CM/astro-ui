// Beautify one chain operation for display: resolves the operation's rows via
// the family formatter registered for its operation id.
import { operationFormatters } from "./registry.ts";
import type {
	AccountResult,
	AssetResult,
	BeautifiedOperation,
	OperationContent,
	OperationRow,
	OperationTypeDescriptor,
} from "./types.ts";

// @lat: [[lib#Operation metadata]]
/**
 *
 * @param {Array} accountResults
 * @param {Array} assetResults
 * @param {Object} opContents
 * @param {Array} operationArray // [0, {...}]
 * @param {Number} opType
 * @param {*} relevantOperationType
 * @returns
 */
export default async function beautify(
	accountResults: AccountResult[], // fetched accounts
	assetResults: AssetResult[], // fetched assets
	opContents: OperationContent,
	operationArray: unknown[],
	opType: number,
	relevantOperationType: OperationTypeDescriptor,
): Promise<BeautifiedOperation | OperationRow[]> {
	const currentOperation: BeautifiedOperation = {
		title: `operations.injected.BTS.${relevantOperationType.method}.title`,
		opType: opType,
		method: relevantOperationType.method,
		op: opContents,
		operation: operationArray,
	};

	const earlyRows = operationFormatters[opType]?.({
		accountResults,
		assetResults,
		opContents,
		opType,
		currentOperation,
	});

	if (earlyRows !== undefined) return earlyRows;

	return currentOperation;
}
