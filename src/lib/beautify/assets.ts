// Assets operation formatters.

import type { BeautifyContext, AccountResult, AssetResult, OperationRow, AssetDescription } from "./types.ts";
import { formatAsset, getFlagBooleans } from "./helpers.ts";
import { humanReadableFloat } from "@/lib/common";

export function beautifyAssets(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 10 || opType == 11) {
		// asset_create & asset_update
		const asset =
			opType === 11
				? assetResults.find((assRes: AssetResult) => assRes.id === opContents.asset_to_update) // fetch asset to update
				: null;

		const symbol = asset ? asset.symbol : opContents.symbol;
		const precision = asset ? asset.precision : opContents.precision;
		const is_prediction_market = asset
			? asset.is_prediction_market
			: opContents.is_prediction_market;
		const options = opType === 10 ? opContents.common_options : opContents.new_options;
		const max_supply = options.max_supply;
		const market_fee_percent = options.market_fee_percent;
		const max_market_fee = options.max_market_fee;
		const isBitasset = opContents.bitasset_opts ? true : false;
		const issuer_permissions = getFlagBooleans(options.issuer_permissions, isBitasset);
		const flags = getFlagBooleans(options.flags, isBitasset);
		const cer_base_amount = options.core_exchange_rate.base.amount;
		const cer_base_asset_id = options.core_exchange_rate.base.asset_id;
		const cer_quote_amount = options.core_exchange_rate.quote.amount;
		const cer_quote_asset_id = options.core_exchange_rate.quote.asset_id;
		const whitelist_authorities = options.whitelist_authorities;
		const blacklist_authorities = options.blacklist_authorities;
		const whitelist_markets = options.whitelist_markets;
		const blacklist_markets = options.blacklist_markets;
		let description: AssetDescription = {};
		try {
			if (typeof options.description === "string" && options.description.includes("{")) {
				description = JSON.parse(options.description);
			} else if (options.description && typeof options.description === "object") {
				description = options.description;
			}
		} catch {
			description = {};
		}
		const nft_object = description ? description.nft_object : null;

		let tempRows: OperationRow[] = [
			{ key: "symbol", params: { symbol: symbol } },
			{ key: "main", params: { main: description.main } },
			{ key: "market", params: { market: description.market } },
			{
				key: "short_name",
				params: { short_name: description.short_name },
			},
			{ key: "precision", params: { precision: precision } },
			{ key: "max_supply", params: { max_supply: max_supply } },
			{
				key: "market_fee_percent",
				params: { market_fee_percent: market_fee_percent },
			},
			{
				key: "max_market_fee",
				params: { max_market_fee: max_market_fee },
			},
			{ key: "cer", params: {} },
			{
				key: "cer_base_amount",
				params: { cer_base_amount: cer_base_amount },
			},
			{ key: "cer_base_id", params: { cer_base_id: cer_base_asset_id } },
			{
				key: "cer_quote_amount",
				params: { cer_quote_amount: cer_quote_amount },
			},
			{
				key: "cer_quote_id",
				params: { cer_quote_id: cer_quote_asset_id },
			},
			{
				key: "whitelist_authorities",
				params: { whitelist_authorities: whitelist_authorities },
			},
			{
				key: "blacklist_authorities",
				params: { blacklist_authorities: blacklist_authorities },
			},
			{
				key: "whitelist_markets",
				params: { whitelist_markets: whitelist_markets },
			},
			{
				key: "blacklist_markets",
				params: { blacklist_markets: blacklist_markets },
			},
			{
				key: "is_prediction_market",
				params: { is_prediction_market: is_prediction_market },
			},
			{ key: "permissions", params: {} },
			{
				key: "perm_charge_market_fee",
				params: {
					charge_market_fee: issuer_permissions["charge_market_fee"],
				},
			},
			{
				key: "perm_white_list",
				params: { white_list: issuer_permissions["white_list"] },
			},
			{
				key: "perm_override_authority",
				params: {
					override_authority: issuer_permissions["override_authority"],
				},
			},
			{
				key: "perm_transfer_restricted",
				params: {
					transfer_restricted: issuer_permissions["transfer_restricted"],
				},
			},
			{
				key: "perm_disable_confidential",
				params: {
					disable_confidential: issuer_permissions["disable_confidential"],
				},
			},
			{ key: "flags", params: {} },
			{
				key: "flag_charge_market_fee",
				params: { charge_market_fee: flags["charge_market_fee"] },
			},
			{
				key: "flag_white_list",
				params: { white_list: flags["white_list"] },
			},
			{
				key: "flag_override_authority",
				params: { override_authority: flags["override_authority"] },
			},
			{
				key: "flag_transfer_restricted",
				params: { transfer_restricted: flags["transfer_restricted"] },
			},
			{
				key: "flag_disable_confidential",
				params: { disable_confidential: flags["disable_confidential"] },
			},
			{ key: "bitasset", params: {} },
		];

		if (isBitasset) {
			tempRows = tempRows.concat([
				{
					key: "feed_lifetime_sec",
					params: {
						feed_lifetime_sec: opContents.bitasset_opts.feed_lifetime_sec,
					},
				},
				{
					key: "force_settlement_delay_sec",
					params: {
						force_settlement_delay_sec: opContents.bitasset_opts.force_settlement_delay_sec,
					},
				},
				{
					key: "force_settlement_offset_percent",
					params: {
						force_settlement_offset_percent:
							opContents.bitasset_opts.force_settlement_offset_percent,
					},
				},
				{
					key: "maximum_force_settlement_volume",
					params: {
						maximum_force_settlement_volume:
							opContents.bitasset_opts.maximum_force_settlement_volume,
					},
				},
				{
					key: "minimum_feeds",
					params: {
						minimum_feeds: opContents.bitasset_opts.minimum_feeds,
					},
				},
				{
					key: "short_backing_asset",
					params: {
						short_backing_asset: opContents.bitasset_opts.short_backing_asset,
					},
				},
			]);
		}

		if (nft_object) {
			tempRows = tempRows.concat([
				{ key: "nft", params: {} },
				{
					key: "acknowledgements",
					params: { acknowledgements: nft_object.acknowledgements },
				},
				{
					key: "artist",
					params: { artist: nft_object.artist },
				},
				{
					key: "attestation",
					params: { attestation: nft_object.attestation },
				},
				{
					key: "holder_license",
					params: { holder_license: nft_object.holder_license },
				},
				{
					key: "license",
					params: { license: nft_object.license },
				},
				{
					key: "narrative",
					params: { narrative: nft_object.narrative },
				},
				{
					key: "title",
					params: { title: nft_object.title },
				},
				{
					key: "tags",
					params: { tags: nft_object.tags },
				},
				{
					key: "type",
					params: { type: nft_object.type },
				},
			]);
		}

		currentOperation["rows"] = tempRows;
	}

	if (opType == 12) {
		// asset_update_bitasset
		const shortBackingAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.new_options.short_backing_asset,
		);

		if (shortBackingAsset) {
			currentOperation["rows"] = [
				{ key: "issuer", params: { issuer: opContents.issuer } },
				{
					key: "asset_to_update",
					params: { asset_to_update: opContents.asset_to_update },
				},
				{ key: "new_options", params: {} },
				{
					key: "feed_lifetime_sec",
					params: {
						feed_lifetime_sec: opContents.new_options.feed_lifetime_sec,
					},
				},
				{
					key: "minimum_feeds",
					params: {
						minimum_feeds: opContents.new_options.minimum_feeds,
					},
				},
				{
					key: "force_settlement_delay_sec",
					params: {
						force_settlement_delay_sec: opContents.new_options.force_settlement_delay_sec,
					},
				},
				{
					key: "force_settlement_offset_percent",
					params: {
						force_settlement_offset_percent: opContents.new_options.force_settlement_offset_percent,
					},
				},
				{
					key: "maximum_force_settlement_volume",
					params: {
						maximum_force_settlement_volume: opContents.new_options.maximum_force_settlement_volume,
					},
				},
				{
					key: "short_backing_asset",
					params: {
						symbol: shortBackingAsset.symbol,
						short_backing_asset: opContents.new_options.short_backing_asset,
					},
				},
				opContents.new_options.extensions
					? {
							key: "extensions",
							params: {
								extensions: opContents.new_options.extensions,
							},
						}
					: { key: "noExtensions", params: {} },
			];
		}
	}

	if (opType == 13) {
		// asset_update_feed_producers
		const issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issuer,
		)!.accountName;
		const assetToUpdate = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.new_options.short_backing_asset,
		);

		if (issuer && assetToUpdate) {
			currentOperation["rows"] = [
				{
					key: "issuer",
					params: { issuer: issuer, issuerOP: opContents.issuer },
				},
				{
					key: "asset_to_update",
					params: {
						symbol: assetToUpdate.symbol,
						asset_to_update: opContents.asset_to_update,
					},
				},
				{
					key: "new_feed_producers",
					params: {
						new_feed_producers: JSON.stringify(opContents.new_feed_producers),
					},
				},
			];
		}
	}

	if (opType == 14) {
		// asset_issue
		//let issuer = accountResults.find((resAcc) => resAcc.id === opContents.issuer)!.accountName;
		const targetAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issue_to_account,
		)!.accountName;
		const assetToIssue = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.asset_to_issue.asset_id,
		);

		if (targetAccount && assetToIssue) {
			currentOperation["rows"] = [
				{
					key: "prompt",
					params: {
						amount: opContents.asset_to_issue.amount,
						symbol: assetToIssue.symbol,
						assetID: opContents.asset_to_issue.asset_id,
						to: targetAccount,
						toID: opContents.issue_to_account,
					},
				},
			];
		}
	}

	if (opType == 15) {
		// asset_reserve
		const payer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.payer,
		)!.accountName;
		const assetToReserve = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_to_reserve.asset_id,
		);

		if (payer && assetToReserve) {
			currentOperation["rows"] = [
				{
					key: "payer",
					params: { payer: payer, payerOP: opContents.payer },
				},
				{
					key: "amount_to_reserve",
					params: {
						amount_to_reserve: formatAsset(
							opContents.amount_to_reserve.amount,
							assetToReserve.symbol,
							assetToReserve.precision,
						),
						amount_to_reserveOP: opContents.amount_to_reserve.asset_id,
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

	if (opType == 16) {
		// asset_fund_fee_pool
		const fromAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.from_account,
		)!.accountName;
		const assetToFund = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.asset_id,
		);

		if (fromAccount && assetToFund) {
			currentOperation["rows"] = [
				{
					key: "from_account",
					params: {
						from_account: fromAccount,
						from_accountOP: opContents.from_account,
					},
				},
				{
					key: "asset",
					params: {
						asset: assetToFund.symbol,
						assetOP: opContents.asset_id,
					},
				},
				{
					key: "amount",
					params: {
						amount: formatAsset(opContents.amount, assetToFund.symbol, assetToFund.precision),
					},
				},
			];
		}
	}

	if (opType == 17) {
		// asset_settle
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const assetToSettle = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (account && assetToSettle) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{
					key: "amount",
					params: {
						amount: formatAsset(
							opContents.amount.amount,
							assetToSettle.symbol,
							assetToSettle.precision,
						),
						assetID: opContents.amount.asset_id,
					},
				},
			];
		}
	}

	if (opType == 18) {
		// asset_global_settle
		const issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issuer,
		)!.accountName;
		const assetToSettle = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.asset_to_settle,
		);
		const baseAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.settle_price.base.asset_id,
		);
		const quoteAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.settle_price.quote.asset_id,
		);

		if (issuer && assetToSettle && baseAsset && quoteAsset) {
			const price =
				opContents.settle_price.quote.amount === 0 || opContents.settle_price.quote.amount === "0"
					? 0
					: humanReadableFloat(opContents.settle_price.base.amount, baseAsset.precision) /
						humanReadableFloat(opContents.settle_price.quote.amount, quoteAsset.precision);

			currentOperation["rows"] = [
				{
					key: "issuer",
					params: { issuer: issuer, issuerOP: opContents.issuer },
				},
				{
					key: "asset_to_settle",
					params: {
						asset_to_settle: assetToSettle.symbol,
						asset_to_settleOP: opContents.asset_to_settle,
					},
				},
				{ key: "settle_price", params: { settle_price: price } },
			];
		}
	}

	if (opType == 19) {
		// asset_publish_feed
		const publisher = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.publisher,
		)!.accountName;
		const baseAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.settle_price.base.asset_id,
		); // backing e.g. BTS
		const quoteAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.settle_price.quote.asset_id,
		); // same as asset_id

		if (publisher && baseAsset && quoteAsset) {
			const coreExchangeRate =
				opContents.feed.core_exchange_rate.quote.amount === 0 ||
				opContents.feed.core_exchange_rate.quote.amount === "0" ||
				opContents.feed.core_exchange_rate.base.amount === 0 ||
				opContents.feed.core_exchange_rate.base.amount === "0"
					? 0
					: humanReadableFloat(
							opContents.feed.core_exchange_rate.base.amount,
							baseAsset.precision,
						) /
						humanReadableFloat(
							opContents.feed.core_exchange_rate.quote.amount,
							quoteAsset.precision,
						);

			const settlementPrice =
				opContents.feed.settlement_price.quote.amount === 0 ||
				opContents.feed.settlement_price.quote.amount === "0"
					? 0
					: humanReadableFloat(opContents.feed.settlement_price.base.amount, baseAsset.precision) /
						humanReadableFloat(opContents.feed.settlement_price.quote.amount, quoteAsset.precision);

			currentOperation["rows"] = [
				{
					key: "publisher",
					params: {
						publisher: publisher,
						publisherOP: opContents.publisher,
					},
				},
				{
					key: "asset_id",
					params: {
						symbol: quoteAsset.symbol,
						asset_idOP: opContents.asset_id,
					},
				},
				{ key: "feed", params: {} },
				{
					key: "core_exchange_rate",
					params: { core_exchange_rate: coreExchangeRate },
				},
				{
					key: "settlement_price",
					params: { settlement_price: settlementPrice },
				},
				{
					key: "maintenance_collateral_ratio",
					params: {
						maintenance_collateral_ratio: opContents.feed.maintenance_collateral_ratio,
					},
				},
				{
					key: "maximum_short_squeeze_ratio",
					params: {
						maximum_short_squeeze_ratio: opContents.feed.maximum_short_squeeze_ratio,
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

	if (opType == 42) {
		// asset_settle_cancel (virtual)
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)?.accountName;

		const _amount = opContents.amount_ || opContents.amount;

		const asset = _amount
			? assetResults.find((assRes: AssetResult) => assRes.id === _amount.asset_id)
			: null;

		if (account && asset) {
			currentOperation["rows"] = [
				{
					key: "settlement",
					params: { settlement: opContents.settlement },
				},
				{
					key: "account",
					params: {
						account: account,
						accountOP: opContents.account,
					},
				},
				{
					key: "amount",
					params: {
						amount: formatAsset(_amount.amount, asset.symbol, asset.precision),
						asset_id: _amount.asset_id,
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

	if (opType == 43) {
		// asset_claim_fees
		const issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issuer,
		)!.accountName;
		const assetToClaim = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_to_claim.asset_id,
		);

		if (issuer && assetToClaim) {
			currentOperation["rows"] = [
				{
					key: "issuer",
					params: { issuer: issuer, issuerOP: opContents.issuer },
				},
				{
					key: "amount_to_claim",
					params: {
						amount_to_claim: formatAsset(
							opContents.amount_to_claim.amount,
							assetToClaim.symbol,
							assetToClaim.precision,
						),
						asset_id: opContents.amount_to_claim.asset_id,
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

	if (opType == 47) {
		// asset_claim_pool
		const issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issuer,
		)!.accountName;
		const relevantAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.asset_id,
		);

		if (issuer && relevantAsset) {
			currentOperation["rows"] = [
				{
					key: "issuer",
					params: { issuer: issuer, issuerOP: opContents.issuer },
				},
				{ key: "asset_id", params: { asset_id: opContents.asset_id } },
				{
					key: "amount_to_claim",
					params: {
						amount_to_claim: formatAsset(
							opContents.amount_to_claim.amount,
							relevantAsset.symbol,
							relevantAsset.precision,
						),
					},
				},
			];
		}
	}

	if (opType == 48) {
		// asset_update_issuer
		const issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.issuer,
		)!.accountName;
		const new_issuer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.new_issuer,
		)!.accountName;
		const assetToUpdate = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.asset_to_update,
		);

		if (issuer && new_issuer && assetToUpdate) {
			currentOperation["rows"] = [
				{
					key: "issuer",
					params: { issuer: issuer, issuerOP: opContents.issuer },
				},
				{
					key: "asset_to_update",
					params: { asset_to_update: assetToUpdate.symbol },
				},
				{
					key: "new_issuer",
					params: {
						new_issuer: new_issuer,
						new_issuerOP: opContents.new_issuer,
					},
				},
			];
		}
	}
}
