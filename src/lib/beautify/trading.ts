// Trading operation formatters.

import type { BeautifyContext, AccountResult, AssetResult, OperationRow } from "./types.ts";
import { formatAsset } from "./helpers.ts";
import { humanReadableFloat } from "@/lib/common";

export function beautifyTrading(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 1) {
		// limit_order_create
		const seller = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.seller,
		)!.accountName;
		const buy = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.min_to_receive.asset_id,
		);
		const sell = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_to_sell.asset_id,
		);

		if (seller && buy && sell) {
			const fillOrKill = opContents.amount_to_sell.fill_or_kill;

			const price =
				humanReadableFloat(opContents.amount_to_sell.amount, sell.precision) /
				humanReadableFloat(opContents.min_to_receive.amount, buy.precision);

			currentOperation["rows"] = [
				{ key: fillOrKill ? "tradeFK" : "trade" },
				{
					key: "seller",
					params: { seller: seller, opSeller: opContents.seller },
				},
				{
					key: "selling",
					params: {
						amount: formatAsset(opContents.amount_to_sell.amount, sell.symbol, sell.precision),
					},
				},
				{
					key: "buying",
					params: {
						amount: formatAsset(opContents.min_to_receive.amount, buy.symbol, buy.precision),
					},
				},
				{
					key: "price",
					params: {
						price:
							sell.precision > 0
								? price.toPrecision(sell.precision)
								: parseInt(price as number & string),
						sellSymbol: sell.symbol,
						buySymbol: buy.symbol,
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

	if (opType == 2) {
		// limit_order_cancel
		const feePayingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.fee_paying_account,
		)!.accountName;

		if (feePayingAccount) {
			currentOperation["rows"] = [
				{ key: "id", params: { id: opContents.order } },
				{
					key: "account",
					params: {
						account: feePayingAccount ?? "" + " (" + opContents.fee_paying_account + ")",
					},
				},
			];
		}
	}

	if (opType == 3) {
		// call_order_update
		const fundingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.funding_account,
		)!.accountName;
		const deltaCollateral = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.delta_collateral.asset_id,
		);
		const deltaDebt = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.delta_debt.asset_id,
		);

		if (fundingAccount && deltaCollateral && deltaDebt) {
			currentOperation["rows"] = [
				{
					key: "funding_account",
					params: {
						funding_account: fundingAccount ?? "" + " (" + opContents.funding_account + ")",
					},
				},
				{
					key: "delta_collateral",
					params: {
						delta_collateral: formatAsset(
							opContents.delta_collateral.amount,
							deltaCollateral.symbol,
							deltaCollateral.precision,
						),
						id: opContents.delta_collateral.asset_id,
					},
				},
				{
					key: "delta_debt",
					params: {
						delta_debt: formatAsset(
							opContents.delta_debt.amount,
							deltaDebt.symbol,
							deltaDebt.precision,
						),
						id: opContents.delta_debt.asset_id,
					},
				},
			];
		}
	}

	if (opType == 4) {
		// fill_order (virtual)
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account_id,
		)?.accountName;
		const paysAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.pays?.asset_id,
		);
		const receivesAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.receives?.asset_id,
		);

		if (account && paysAsset && receivesAsset) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: {
						account: account,
						accountOP: opContents.account_id,
					},
				},
				{
					key: "order_id",
					params: { order_id: opContents.order_id },
				},
				{
					key: "pays",
					params: {
						pays: formatAsset(opContents.pays.amount, paysAsset.symbol, paysAsset.precision),
						paysOP: opContents.pays.asset_id,
					},
				},
				{
					key: "receives",
					params: {
						receives: formatAsset(
							opContents.receives.amount,
							receivesAsset.symbol,
							receivesAsset.precision,
						),
						receivesOP: opContents.receives.asset_id,
					},
				},
			];
		}
	}

	if (opType == 45) {
		// bid_collateral
		const bidder = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.bidder,
		)!.accountName;
		const collateral = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.additional_collateral.asset_id,
		);
		const debtCovered = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.debtCovered.asset_id,
		);

		if (bidder && collateral && debtCovered) {
			currentOperation["rows"] = [
				{
					key: "bidder",
					params: { bidder: bidder, bidderOP: opContents.bidder },
				},
				{
					key: "additional_collateral",
					params: {
						additional_collateral: formatAsset(
							opContents.additional_collateral.amount,
							collateral.symbol,
							collateral.precision,
						),
					},
				},
				{
					key: "debt_covered",
					params: {
						debt_covered: formatAsset(
							opContents.debt_covered.amount,
							debtCovered.symbol,
							debtCovered.precision,
						),
					},
				},
			];
		}
	}

	if (opType == 46) {
		// execute_bid (virtual)
		const bidder = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.bidder,
		)?.accountName;
		const debtAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.debt?.asset_id,
		);
		const collateralAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.collateral?.asset_id,
		);

		if (bidder && debtAsset && collateralAsset) {
			currentOperation["rows"] = [
				{
					key: "bidder",
					params: {
						bidder: bidder,
						bidderOP: opContents.bidder,
					},
				},
				{
					key: "debt",
					params: {
						debt: formatAsset(opContents.debt.amount, debtAsset.symbol, debtAsset.precision),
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
					},
				},
			];
		}
	}

	if (opType == 77) {
		// limit_order_update_operation
		const _sellerAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.seller,
		)!.accountName;

		const _assetToSell = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.delta_amount_to_sell.asset_id,
		);

		const rowContents: OperationRow[] = [
			{
				key: "seller",
				params: {
					seller: _sellerAccount,
					sellerOP: opContents.seller,
				},
			},
			{ key: "order", params: { order: opContents.order } },
		];

		if (opContents.new_price) {
			rowContents.push({
				key: "new_price",
				params: { new_price: opContents.new_price },
			});
		}

		if (opContents.delta_amount_to_sell) {
			rowContents.push({
				key: "delta_amount_to_sell",
				params: {
					delta_amount_to_sell: formatAsset(
						opContents.delta_amount_to_sell.amount,
						_assetToSell!.symbol,
						_assetToSell!.precision,
					),
				},
			});
		}

		if (opContents.new_expiration) {
			rowContents.push({
				key: "new_expiration",
				params: { new_expiration: opContents.new_expiration },
			});
		}

		if (opContents.on_fill) {
			rowContents.push({
				key: "on_fill",
				params: { on_fill: JSON.stringify(opContents.on_fill) },
			});
		}

		if (opContents.extensions) {
			rowContents.push({
				key: "extensions",
				params: {
					extensions: JSON.stringify(opContents.extensions),
				},
			});
		}

		currentOperation["rows"] = rowContents;
	}
}
