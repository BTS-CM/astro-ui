// Transfer operation formatters.

import type { BeautifyContext, AccountResult, AssetResult } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyTransfer(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 0) {
		// transfer
		const from = accountResults.find((resAcc: AccountResult) => resAcc.id === opContents.from);
		const to = accountResults.find((resAcc: AccountResult) => resAcc.id === opContents.to);
		const asset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (from && to && asset) {
			currentOperation["rows"] = [
				{
					key: "from",
					params: { from: from.accountName, opFrom: opContents.from },
				},
				{
					key: "to",
					params: { to: to.accountName, opTo: opContents.to },
				},
				{
					key: "amount",
					params: {
						amount: formatAsset(opContents.amount.amount, asset.symbol, asset.precision),
					},
				},
			];
		}
	}

	if (opType == 9) {
		// account_transfer
		const originalOwner = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account_id,
		)!.accountName;
		const newOwner = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.new_owner,
		)!.accountName;

		if (originalOwner && newOwner) {
			currentOperation["rows"] = [
				{ key: "warning", params: {} },
				{
					key: "account_id",
					params: {
						originalOwner: originalOwner ?? "",
						account_id: opContents.account_id,
					},
				},
				{
					key: "new_owner",
					params: {
						newOwner: newOwner ?? "",
						newOwnerOP: opContents.new_owner,
					},
				},
			];
		}
	}

	if (opType == 37) {
		// balance_claim
		const depositToAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.deposit_to_account,
		)!.accountName;
		const claimedAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (depositToAccount && claimedAsset) {
			currentOperation["rows"] = [
				{
					key: "deposit_to_account",
					params: {
						deposit_to_account: depositToAccount,
						deposit_to_accountOP: opContents.deposit_to_account,
					},
				},
				{
					key: "balance_to_claim",
					params: { balance_to_claim: opContents.balance_to_claim },
				},
				{
					key: "balance_owner_key",
					params: { balance_owner_key: opContents.balance_owner_key },
				},
				{
					key: "total_claimed",
					params: {
						total_claimed: formatAsset(
							opContents.amount.amount,
							claimedAsset.symbol,
							claimedAsset.precision,
						),
						asset_id: opContents.amount.asset_id,
					},
				},
			];
		}
	}

	if (opType == 38) {
		// override_transfer
		const issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issuer,
		)!.accountName;
		const from = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.from,
		)!.accountName;
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.to,
		)!.accountName;
		const overridenAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (issuer && from && to && overridenAsset) {
			currentOperation["rows"] = [
				{
					key: "issuer",
					params: { issuer: issuer, issuerOP: opContents.issuer },
				},
				{
					key: "from",
					params: { from: from, fromOP: opContents.from },
				},
				{ key: "to", params: { to: to, toOP: opContents.to } },
				{
					key: "amount",
					params: {
						amount: formatAsset(
							opContents.amount.amount,
							overridenAsset.symbol,
							overridenAsset.precision,
						),
						asset_id: opContents.amount.asset_id,
					},
				},
				{ key: "memo", params: { memo: opContents.memo } },
			];
		}
	}

	if (opType == 39) {
		// transfer_to_blind
		const from = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.from,
		)!.accountName;
		const assetToTransfer = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (from && assetToTransfer) {
			currentOperation["rows"] = [
				{
					key: "amount",
					params: {
						amount: formatAsset(
							opContents.amount.amount,
							assetToTransfer.symbol,
							assetToTransfer.precision,
						),
					},
				},
				{
					key: "from",
					params: { from: from, fromOP: opContents.from },
				},
				{
					key: "blinding_factor",
					params: { blinding_factor: opContents.blinding_factor },
				},
				{
					key: "outputs",
					params: { outputs: JSON.stringify(opContents.outputs) },
				},
			];
		}
	}

	if (opType == 40) {
		// blind_transfer

		currentOperation["rows"] = [
			{
				key: "inputs",
				params: { inputs: JSON.stringify(opContents.inputs) },
			},
			{
				key: "outputs",
				params: { outputs: JSON.stringify(opContents.outputs) },
			},
		];
	}

	if (opType == 41) {
		// transfer_from_blind
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.to,
		)!.accountName;
		const assetToTransfer = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (to && assetToTransfer) {
			currentOperation["rows"] = [
				{
					key: "amount",
					params: {
						amount: formatAsset(
							opContents.amount.amount,
							assetToTransfer.symbol,
							assetToTransfer.precision,
						),
					},
				},
				{ key: "to", params: { to: to, toOP: opContents.to } },
				{
					key: "blinding_factor",
					params: { blinding_factor: opContents.blinding_factor },
				},
				{
					key: "inputs",
					params: { inputs: JSON.stringify(opContents.inputs) },
				},
			];
		}
	}
}
