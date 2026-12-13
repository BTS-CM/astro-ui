// Credit operation formatters.

import type { BeautifyContext, AccountResult, AssetResult, OperationRow } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyCredit(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 69) {
		// credit_offer_create
		const ownerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner_account,
		)!.accountName;

		if (ownerAccount) {
			currentOperation["rows"] = [
				{
					key: "owner_account",
					params: {
						owner_account: ownerAccount,
						owner_accountOP: opContents.owner_account,
					},
				},
				{
					key: "asset_type",
					params: { asset_type: opContents.asset_type },
				},
				{ key: "balance", params: { balance: opContents.balance } },
				{ key: "fee_rate", params: { fee_rate: opContents.fee_rate } },
				{
					key: "max_duration_seconds",
					params: {
						max_duration_seconds: opContents.max_duration_seconds,
					},
				},
				{
					key: "min_deal_amount",
					params: { min_deal_amount: opContents.min_deal_amount },
				},
				{ key: "enabled", params: { enabled: opContents.enabled } },
				{
					key: "auto_disable_time",
					params: { auto_disable_time: opContents.auto_disable_time },
				},
				{
					key: "acceptable_collateral",
					params: {
						acceptable_collateral: JSON.stringify(opContents.acceptable_collateral),
					},
				},
				{
					key: "acceptable_borrowers",
					params: {
						acceptable_borrowers: JSON.stringify(opContents.acceptable_borrowers),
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

	if (opType == 70) {
		// credit_offer_delete
		const ownerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner_account,
		)!.accountName;

		if (ownerAccount) {
			currentOperation["rows"] = [
				{
					key: "owner_account",
					params: {
						owner_account: ownerAccount,
						owner_accountOP: opContents.owner_account,
					},
				},
				{ key: "offer_id", params: { offer_id: opContents.offer_id } },
				{
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 71) {
		// credit_offer_update
		const ownerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner_account,
		)!.accountName;

		const deltaAmount = opContents.delta_amount
			? assetResults.find((assRes: AssetResult) => assRes.id === opContents.delta_amount.asset_id)
			: null;

		if (ownerAccount) {
			const _temp: OperationRow[] = [
				{
					key: "owner_account",
					params: {
						owner_account: ownerAccount,
						owner_accountOP: opContents.owner_account,
					},
				},
				{ key: "offer_id", params: { offer_id: opContents.offer_id } },
				{ key: "fee_rate", params: { fee_rate: opContents.fee_rate } },
				{
					key: "max_duration_seconds",
					params: {
						max_duration_seconds: opContents.max_duration_seconds,
					},
				},
				{
					key: "min_deal_amount",
					params: { min_deal_amount: opContents.min_deal_amount },
				},
				{ key: "enabled", params: { enabled: opContents.enabled } },
				{
					key: "auto_disable_time",
					params: { auto_disable_time: opContents.auto_disable_time },
				},
				{
					key: "acceptable_collateral",
					params: {
						acceptable_collateral: JSON.stringify(opContents.acceptable_collateral),
					},
				},
				{
					key: "acceptable_borrowers",
					params: {
						acceptable_borrowers: JSON.stringify(opContents.acceptable_borrowers),
					},
				},
				{
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
			if (deltaAmount) {
				_temp.push({
					key: "delta_amount",
					params: {
						delta_amount: formatAsset(
							opContents.delta_amount.amount,
							deltaAmount.symbol,
							deltaAmount.precision,
						),
					},
				});
			}
			currentOperation["rows"] = _temp;
		}
	}

	if (opType == 72) {
		// credit_offer_accept
		const borrower = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.borrower,
		)!.accountName;
		const borrowAmount = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.borrow_amount.asset_id,
		);
		const collateral = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.collateral.asset_id,
		);

		if (borrower && borrowAmount && collateral) {
			currentOperation["rows"] = [
				{
					key: "borrower",
					params: {
						borrower: borrower,
						borrowerOP: opContents.borrower,
					},
				},
				{ key: "offer_id", params: { offer_id: opContents.offer_id } },
				{
					key: "borrow_amount",
					params: {
						borrow_amount: formatAsset(
							opContents.borrow_amount.amount,
							borrowAmount.symbol,
							borrowAmount.precision,
						),
					},
				},
				{
					key: "collateral",
					params: {
						collateral: formatAsset(
							opContents.collateral.amount,
							collateral.symbol,
							collateral.precision,
						),
					},
				},
				{
					key: "max_fee_rate",
					params: { max_fee_rate: opContents.max_fee_rate },
				},
				{
					key: "min_duration_seconds",
					params: {
						min_duration_seconds: opContents.min_duration_seconds,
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

	if (opType == 73) {
		// credit_deal_repay
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const repayAmount = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.repay_amount.asset_id,
		);
		const creditFee = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.credit_fee.asset_id,
		);

		if (account && repayAmount && creditFee) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "deal_id", params: { deal_id: opContents.deal_id } },
				{
					key: "repay_amount",
					params: {
						repay_amount: formatAsset(
							opContents.repay_amount.amount,
							repayAmount.symbol,
							repayAmount.precision,
						),
					},
				},
				{
					key: "credit_fee",
					params: {
						credit_fee: formatAsset(
							opContents.credit_fee.amount,
							creditFee.symbol,
							creditFee.precision,
						),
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

	if (opType == 74) {
		// credit_deal_expired (virtual)
		const offerOwner = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.offer_owner,
		)?.accountName;
		const borrower = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.borrower,
		)?.accountName;

		const unpaidAsset = opContents.unpaid_amount
			? assetResults.find((assRes: AssetResult) => assRes.id === opContents.unpaid_amount.asset_id)
			: null;
		const collateralAsset = opContents.collateral
			? assetResults.find((assRes: AssetResult) => assRes.id === opContents.collateral.asset_id)
			: null;

		if (offerOwner && borrower && unpaidAsset && collateralAsset) {
			currentOperation["rows"] = [
				{ key: "deal_id", params: { deal_id: opContents.deal_id } },
				{ key: "offer_id", params: { offer_id: opContents.offer_id } },
				{
					key: "offer_owner",
					params: {
						offer_owner: offerOwner,
						offer_ownerOP: opContents.offer_owner,
					},
				},
				{
					key: "borrower",
					params: {
						borrower: borrower,
						borrowerOP: opContents.borrower,
					},
				},
				{
					key: "unpaid_amount",
					params: {
						unpaid_amount: formatAsset(
							opContents.unpaid_amount.amount,
							unpaidAsset.symbol,
							unpaidAsset.precision,
						),
						unpaid_amountOP: opContents.unpaid_amount.asset_id,
					},
				},
				{
					key: "collateral",
					params: {
						collateral: formatAsset(
							opContents.collateral.amount,
							collateralAsset.symbol,
							collateralAsset.precision,
						),
						collateralOP: opContents.collateral.asset_id,
					},
				},
				{
					key: "fee_rate",
					params: { fee_rate: opContents.fee_rate },
				},
			];
		}
	}

	if (opType == 76) {
		// credit_deal_update_operation
		const _borrowerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)?.accountName;

		if (_borrowerAccount) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: {
						account: _borrowerAccount,
						accountOP: opContents.account,
					},
				},
				{ key: "deal_id", params: { deal_id: opContents.deal_id } },
				{
					key: "auto_repay",
					params: { auto_repay: opContents.auto_repay },
				},
			];
		}
	}
}
