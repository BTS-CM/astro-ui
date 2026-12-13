// Htlc operation formatters.

import type { BeautifyContext, AccountResult, AssetResult } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyHtlc(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 49) {
		// htlc_create
		const from = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.from,
		)!.accountName;
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.to,
		)!.accountName;
		const htlcAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (from && to && htlcAsset) {
			currentOperation["rows"] = [
				{
					key: "from",
					params: { from: from, fromOP: opContents.from },
				},
				{ key: "to", params: { to: to, toOP: opContents.to } },
				{
					key: "amount",
					params: {
						amount: formatAsset(opContents.amount.amount, htlcAsset.symbol, htlcAsset.precision),
					},
				},
				{
					key: "preimage_hash",
					params: { preimage_hash: opContents.preimage_hash },
				},
				{
					key: "preimage_size",
					params: { preimage_size: opContents.preimage_size },
				},
				{
					key: "claim_period_seconds",
					params: {
						claim_period_seconds: opContents.claim_period_seconds,
					},
				},
			];
		}
	}

	if (opType == 50) {
		// htlc_redeem
		const redeemer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.redeemer,
		)!.accountName;

		if (redeemer) {
			currentOperation["rows"] = [
				{ key: "htlc_id", params: { htlc_id: opContents.htlc_id } },
				{
					key: "redeemer",
					params: {
						redeemer: redeemer,
						redeemerOP: opContents.redeemer,
					},
				},
				{ key: "preimage", params: { preimage: opContents.preimage } },
				{
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 51) {
		// htlc_redeemed (virtual)
		const from = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.from,
		)?.accountName;
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.to,
		)?.accountName;

		const _amount = opContents.amount_ || opContents.amount;

		const asset = _amount
			? assetResults.find((assRes: AssetResult) => assRes.id === _amount.asset_id)
			: null;

		if (from && to && asset) {
			currentOperation["rows"] = [
				{ key: "htlc_id", params: { htlc_id: opContents.htlc_id } },
				{
					key: "from",
					params: { from: from, fromOP: opContents.from },
				},
				{ key: "to", params: { to: to, toOP: opContents.to } },
				{
					key: "amount",
					params: {
						amount: formatAsset(_amount.amount, asset.symbol, asset.precision),
						asset_id: _amount.asset_id,
					},
				},
			];
		}
	}

	if (opType == 52) {
		// htlc_extend
		const update_issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.update_issuer,
		)!.accountName;

		if (update_issuer) {
			currentOperation["rows"] = [
				{ key: "htlc_id", params: { htlc_id: opContents.htlc_id } },
				{
					key: "update_issuer",
					params: {
						update_issuer: update_issuer,
						update_issuerOP: opContents.update_issuer,
					},
				},
				{
					key: "seconds_to_add",
					params: { seconds_to_add: opContents.seconds_to_add },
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

	if (opType == 53) {
		// htlc_refund (virtual)
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.to,
		)?.accountName;

		if (to) {
			const refundRows = [
				{ key: "htlc_id", params: { htlc_id: opContents.htlc_id } },
				{ key: "to", params: { to: to, toOP: opContents.to } },
			];
			currentOperation["rows"] = refundRows;
		}
	}
}
