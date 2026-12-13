// Misc operation formatters.

import type { BeautifyContext, AccountResult, AssetResult } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyMisc(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 36) {
		// assert
		const feePayingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.fee_paying_account,
		)!.accountName;

		if (feePayingAccount) {
			currentOperation["rows"] = [
				{
					key: "fee_paying_account",
					params: {
						fee_paying_account: feePayingAccount,
						fee_paying_accountOP: opContents.fee_paying_account,
					},
				},
				{
					key: "predicates",
					params: {
						predicates: JSON.stringify(opContents.predicates),
					},
				},
				{
					key: "required_auths",
					params: {
						required_auths: JSON.stringify(opContents.required_auths),
					},
				},
				{
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 44) {
		// fba_distribute (virtual)
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account_id,
		)?.accountName;

		// amount is share_type (core asset); use fee.asset_id as the asset reference
		const coreAssetId = opContents?.fee?.asset_id || "1.3.0";
		const coreAsset = assetResults.find((assRes: AssetResult) => assRes.id === coreAssetId);

		if (account && coreAsset) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: {
						account: account,
						accountOP: opContents.account_id,
					},
				},
				{ key: "fba_id", params: { fba_id: opContents.fba_id } },
				{
					key: "amount",
					params: {
						amount: formatAsset(opContents.amount, coreAsset.symbol, coreAsset.precision),
						asset_id: coreAssetId,
					},
				},
			];
		}
	}
}
