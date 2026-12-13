// Pools operation formatters.

import type { BeautifyContext, AccountResult, AssetResult } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyPools(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 59) {
		// liquidity_pool_create
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const assetA = assetResults.find((assRes: AssetResult) => assRes.id === opContents.asset_a);
		const assetB = assetResults.find((assRes: AssetResult) => assRes.id === opContents.asset_b);
		const shareAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.share_asset,
		);

		if (account && assetA && assetB && shareAsset) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{
					key: "asset_a",
					params: {
						asset_a: assetA.symbol,
						asset_aOP: opContents.asset_a,
					},
				},
				{
					key: "asset_b",
					params: {
						asset_b: assetB.symbol,
						asset_bOP: opContents.asset_b,
					},
				},
				{
					key: "share_asset",
					params: {
						share_asset: shareAsset.symbol,
						share_assetOP: opContents.share_asset,
					},
				},
				{
					key: "taker_fee_percent",
					params: { taker_fee_percent: opContents.taker_fee_percent },
				},
				{
					key: "withdrawal_fee_percent",
					params: {
						withdrawal_fee_percent: opContents.withdrawal_fee_percent,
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

	if (opType == 60) {
		// liquidity_pool_delete
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;

		if (account) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "pool_id", params: { pool_id: opContents.pool } },
				{
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 61) {
		// liquidity_pool_deposit
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const amountA = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_a.asset_id,
		);
		const amountB = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_b.asset_id,
		);

		if (account && amountA && amountB) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "pool", params: { pool: opContents.pool } },
				{
					key: "asset_a",
					params: {
						asset_a: formatAsset(opContents.amount_a.amount, amountA.symbol, amountA.precision),
						asset_aOP: opContents.amount_a.asset_id,
					},
				},
				{
					key: "asset_b",
					params: {
						asset_b: formatAsset(opContents.amount_b.amount, amountB.symbol, amountB.precision),
						asset_bOP: opContents.amount_b.asset_id,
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

	if (opType == 62) {
		// liquidity_pool_withdraw
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const shareAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.share_amount.asset_id,
		);

		if (account && shareAsset) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "pool", params: { pool: opContents.pool } },
				{
					key: "share_asset",
					params: {
						share_asset: formatAsset(
							opContents.share_amount.amount,
							shareAsset.symbol,
							shareAsset.precision,
						),
						share_assetOP: opContents.share_amount.asset_id,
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

	if (opType == 63) {
		// liquidity_pool_exchange
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const soldAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_to_sell.asset_id,
		);
		const receivedAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.min_to_receive.asset_id,
		);

		if (account && soldAsset && receivedAsset) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "pool", params: { pool: opContents.pool } },
				{
					key: "amount_to_sell",
					params: {
						amount_to_sell: formatAsset(
							opContents.amount_to_sell.amount,
							soldAsset.symbol,
							soldAsset.precision,
						),
					},
				},
				{
					key: "min_to_receive",
					params: {
						min_to_receive: formatAsset(
							opContents.min_to_receive.amount,
							receivedAsset.symbol,
							receivedAsset.precision,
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

	if (opType == 64) {
		// samet_fund_create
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
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 65) {
		// samet_fund_delete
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
				{ key: "fund_id", params: { fund_id: opContents.fund_id } },
				{
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 66) {
		// samet_fund_update
		const ownerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner_account,
		)!.accountName;

		const deltaAmount = opContents.delta_amount
			? assetResults.find((assRes: AssetResult) => assRes.id === opContents.delta_amount.asset_id)
			: null;
		if (ownerAccount) {
			currentOperation["rows"] = [
				{
					key: "owner_account",
					params: {
						owner_account: ownerAccount,
						owner_accountOP: opContents.owner_account,
					},
				},
				{ key: "fund_id", params: { fund_id: opContents.fund_id } },
				{
					key: "delta_amount",
					params: {
						delta_amount: deltaAmount
							? formatAsset(
									opContents.delta_amount.amount,
									deltaAmount.symbol,
									deltaAmount.precision,
								)
							: "{}",
					},
				},
				{
					key: "new_fee_rate",
					params: { new_fee_rate: opContents.new_fee_rate },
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

	if (opType == 67) {
		// samet_fund_borrow
		const borrower = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.borrower,
		)!.accountName;
		const borrowAmount = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.borrow_amount.asset_id,
		);

		if (borrower && borrowAmount) {
			currentOperation["rows"] = [
				{
					key: "borrower",
					params: {
						borrower: borrower,
						borrowerOP: opContents.borrower,
					},
				},
				{ key: "fund_id", params: { fund_id: opContents.fund_id } },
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
					key: "extensions",
					params: {
						extensions: opContents.extensions ? JSON.stringify(opContents.extensions) : "[]",
					},
				},
			];
		}
	}

	if (opType == 68) {
		// samet_fund_repay
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const repayAmount = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.repay_amount.asset_id,
		);
		const fundFee = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.fund_fee.asset_id,
		);

		if (account && repayAmount && fundFee) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "fund_id", params: { fund_id: opContents.fund_id } },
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
					key: "fund_fee",
					params: {
						fund_fee: formatAsset(opContents.fund_fee.amount, fundFee.symbol, fundFee.precision),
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

	if (opType == 75) {
		// liquidity_pool_update_operation
		const _ownerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)?.accountName;

		if (_ownerAccount) {
			currentOperation["rows"] = [
				{
					key: "owner_account",
					params: {
						owner_account: _ownerAccount,
						owner_accountOP: opContents.account,
					},
				},
				{ key: "pool_id", params: { pool_id: opContents.pool } },
				{
					key: "new_parameters",
					params: {
						new_parameters: JSON.stringify({
							taker_fee_percent: opContents.taker_fee_percent,
							withdrawal_fee_percent: opContents.withdrawal_fee_percent,
						}),
					},
				},
				{
					key: "extensions",
					params: {
						extensions: JSON.stringify(opContents.extensions),
					},
				},
			];
		}
	}
}
