// Accounts operation formatters.

import type { BeautifyContext, AccountResult, AssetResult, OperationRow } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyAccounts(ctx: BeautifyContext): OperationRow[] | void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 5) {
		// account_create
		const registrar = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.registrar,
		)!.accountName;
		const referrer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.referrer,
		)!.accountName;

		if (registrar && referrer) {
			currentOperation["rows"] = [
				{
					key: "registrar",
					params: {
						registrar: registrar ?? "",
						opRegistrar: opContents.registrar,
					},
				},
				{
					key: "referrer",
					params: {
						referrer: referrer ?? "",
						opReferrer: opContents.referrer,
					},
				},
				{
					key: "referrer_percent",
					params: { referrer_percent: opContents.referrer_percent },
				},
				{ key: "name", params: { name: opContents.name } },
				{ key: "ownerHeader", params: {} },
				{
					key: "weight_threshold",
					params: {
						weight_threshold: opContents.owner.weight_threshold,
					},
				},
				{
					key: "account_auths",
					params: {
						account_auths: JSON.stringify(opContents.owner.account_auths),
					},
				},
				{
					key: "key_auths",
					params: {
						key_auths: JSON.stringify(opContents.owner.key_auths),
					},
				},
				{
					key: "address_auths",
					params: {
						address_auths: JSON.stringify(opContents.owner.address_auths),
					},
				},
				{ key: "activeHeader", params: {} },
				{
					key: "weight_threshold",
					params: {
						weight_threshold: opContents.active.weight_threshold,
					},
				},
				{
					key: "account_auths",
					params: {
						account_auths: JSON.stringify(opContents.active.account_auths),
					},
				},
				{
					key: "key_auths",
					params: {
						key_auths: JSON.stringify(opContents.active.key_auths),
					},
				},
				{
					key: "address_auths",
					params: {
						address_auths: JSON.stringify(opContents.active.address_auths),
					},
				},
				{ key: "optionsHeader", params: {} },
				{
					key: "memo_key",
					params: { memo_key: opContents.options.memo_key },
				},
				{
					key: "voting_account",
					params: {
						voting_account:
							accountResults.find(
								(resAcc: AccountResult) => resAcc.id === opContents.options.voting_account,
							)?.accountName ?? opContents.options.voting_account,
						opVotingAccount: opContents.options.voting_account,
					},
				},
				{
					key: "num_witness",
					params: { num_witness: opContents.options.num_witness },
				},
				{
					key: "num_committee",
					params: { num_committee: opContents.options.num_committee },
				},
				{
					key: "votes",
					params: { votes: JSON.stringify(opContents.options.votes) },
				},
				{
					key: "extensions",
					params: {
						extensions: JSON.stringify(opContents.options.extensions),
					},
				},
			];
		}
	}

	if (opType == 6) {
		// account_update
		const targetAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;

		if (targetAccount) {
			const accountUpdateRows: OperationRow[] = [
				{ key: "warning", params: {} },
				{
					key: "account",
					params: {
						account: targetAccount ?? "",
						opAccount: opContents.account,
					},
				},
			];
			// owner/active/new_options are optional; only show present fields
			// so missing values never render as raw {placeholders}.
			if (opContents.owner != null) {
				accountUpdateRows.push({
					key: "owner",
					params: { owner: JSON.stringify(opContents.owner) },
				});
			}
			if (opContents.active != null) {
				accountUpdateRows.push({
					key: "active",
					params: { active: JSON.stringify(opContents.active) },
				});
			}
			if (opContents.new_options != null) {
				accountUpdateRows.push({
					key: "new_options",
					params: {
						new_options: JSON.stringify(opContents.new_options),
					},
				});
			}
			accountUpdateRows.push({
				key: "extensions",
				params: {
					extensions: JSON.stringify(opContents.extensions),
				},
			});
			currentOperation["rows"] = accountUpdateRows;
		}
	}

	if (opType == 7) {
		// account_whitelist
		const authorizingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.authorizing_account,
		)!.accountName;
		const accountToList = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account_to_list,
		)!.accountName;

		if (authorizingAccount && accountToList) {
			currentOperation["rows"] = [
				{
					key: "authorizing_account",
					params: {
						authorizingAccount: authorizingAccount ?? "",
						authorizingAccountOP: opContents.authorizing_account,
					},
				},
				{
					key: "account_to_list",
					params: {
						accountToList: accountToList ?? "",
						accountToListOP: opContents.account_to_list,
					},
				},
				{
					key: "new_listing",
					params: { newListing: opContents.new_listing },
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

	if (opType == 8) {
		// account_upgrade
		const accountToUpgrade = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account_to_upgrade,
		)!.accountName;

		if (accountToUpgrade) {
			currentOperation["rows"] = [
				{
					key: "account_to_upgrade",
					params: {
						accountToUpgrade: accountToUpgrade ?? "",
						accountToUpgradeOP: opContents.account_to_upgrade,
					},
				},
				{
					key: "upgrade_to_lifetime_member",
					params: {
						upgradeToLifetimeMember: opContents.upgrade_to_lifetime_member,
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

	if (opType == 25) {
		// withdraw_permission_create
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.authorized_account,
		)!.accountName;
		const from = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.withdraw_from_account,
		)!.accountName;
		const asset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.withdrawal_limit.asset_id,
		);

		if (to && from && asset) {
			currentOperation["rows"] = [
				{
					key: "recipient",
					params: {
						recipient: to,
						recipientOP: opContents.authorized_account,
					},
				},
				{
					key: "withdraw_from",
					params: {
						withdraw_from: from,
						withdraw_fromOP: opContents.withdraw_from_account,
					},
				},
				{
					key: "taking",
					params: {
						amount: formatAsset(opContents.withdrawal_limit.amount, asset.symbol, asset.precision),
						period_sec: opContents.withdrawal_period_sec,
						period_qty: opContents.periods_until_expiration,
					},
				},
			];
		}
	}

	if (opType == 26) {
		// withdraw_permission_update
		const withdrawFromAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.withdraw_from_account,
		)!.accountName;
		const authorizedAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.authorized_account,
		)!.accountName;
		const withdrawalLimit = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.withdrawal_limit.asset_id,
		);

		if (withdrawFromAccount && authorizedAccount && withdrawalLimit) {
			currentOperation["rows"] = [
				{
					key: "withdraw_from_account",
					params: {
						withdraw_from_account: withdrawFromAccount,
						withdraw_from_accountOP: opContents.withdraw_from_account,
					},
				},
				{
					key: "authorized_account",
					params: {
						authorized_account: authorizedAccount,
						authorized_accountOP: opContents.authorized_account,
					},
				},
				{
					key: "permission_to_update",
					params: {
						permission_to_update: opContents.permission_to_update,
					},
				},
				withdrawalLimit
					? {
							key: "withdrawal_limited",
							params: {
								withdrawal_limit: formatAsset(
									opContents.withdrawal_limit.amount,
									withdrawalLimit.symbol,
									withdrawalLimit.precision,
								),
							},
						}
					: {
							key: "withdrawal_unlimited",
							params: {
								withdrawal_limit: opContents.withdrawal_limit.amount,
								withdrawal_limitOP: opContents.withdrawal_limit.asset_id,
							},
						},
				{
					key: "withdrawal_period_sec",
					params: {
						withdrawal_period_sec: opContents.withdrawal_period_sec,
					},
				},
				{
					key: "period_start_time",
					params: { period_start_time: opContents.period_start_time },
				},
				{
					key: "periods_until_expiration",
					params: {
						periods_until_expiration: opContents.periods_until_expiration,
					},
				},
			];
		}
	}

	if (opType == 27) {
		// withdraw_permission_claim
		const from = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.withdraw_from_account,
		)!.accountName;
		const to = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.withdraw_to_account,
		)!.accountName;
		const withdrawnAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_to_withdraw.asset_id,
		);

		if (from && to && withdrawnAsset) {
			currentOperation["rows"] = [
				{
					key: "withdraw_permission",
					params: {
						withdraw_permission: opContents.withdraw_permission,
					},
				},
				{
					key: "withdraw_from_account",
					params: {
						withdraw_from_account: from ?? "",
						withdraw_from_accountOP: opContents.withdraw_from_account,
					},
				},
				{
					key: "withdraw_to_account",
					params: {
						withdraw_to_account: to ?? "",
						withdraw_to_accountOP: opContents.withdraw_to_account,
					},
				},
				{
					key: "amount_to_withdraw",
					params: {
						amount_to_withdraw: withdrawnAsset
							? formatAsset(
									opContents.amount_to_withdraw.amount,
									withdrawnAsset.symbol,
									withdrawnAsset.precision,
								)
							: opContents.amount_to_withdraw.amount,
						amount_to_withdrawOP: opContents.amount_to_withdraw.asset_id,
					},
				},
				{ key: "memo", params: { memo: opContents.memo } },
			];
		}
	}

	if (opType == 28) {
		// withdraw_permission_delete
		const withdrawFromAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.withdraw_from_account,
		)!.accountName;
		const authorizedAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.authorized_account,
		)!.accountName;

		if (withdrawFromAccount && authorizedAccount) {
			currentOperation["rows"] = [
				{
					key: "withdraw_from_account",
					params: {
						withdraw_from_account: withdrawFromAccount,
						withdraw_from_accountOP: opContents.withdraw_from_account,
					},
				},
				{
					key: "authorized_account",
					params: {
						authorized_account: authorizedAccount,
						authorized_accountOP: opContents.authorized_account,
					},
				},
				{
					key: "withdrawal_permission",
					params: {
						withdrawal_permission: opContents.withdrawal_permission,
					},
				},
			];
		}
	}

	if (opType == 32) {
		// vesting_balance_create
		const creator = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.creator,
		)!.accountName;
		const owner = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner,
		)!.accountName;
		const amount = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (creator && owner && amount) {
			const tempRows: OperationRow[] = [
				{
					key: "creator",
					params: { creator: creator, creatorOP: opContents.creator },
				},
				{
					key: "owner",
					params: { owner: owner, ownerOP: opContents.owner },
				},
				{
					key: "amount",
					params: {
						amount: formatAsset(opContents.amount.amount, amount.symbol, amount.precision),
						asset_id: opContents.amount.asset_id,
					},
				},
				{ key: "policy", params: {} },
			];

			const policy = opContents.policy;
			if (policy[0] == 0) {
				tempRows.push({
					key: "begin_timestamp",
					params: { begin_timestamp: policy[1].begin_timestamp },
				});
				tempRows.push({
					key: "vesting_cliff_seconds",
					params: {
						vesting_cliff_seconds: policy[1].vesting_cliff_seconds,
					},
				});
				tempRows.push({
					key: "vesting_duration_seconds",
					params: {
						vesting_duration_seconds: policy[1].vesting_duration_seconds,
					},
				});
			} else {
				tempRows.push({
					key: "start_claim",
					params: { start_claim: policy[1].start_claim },
				});
				tempRows.push({
					key: "vesting_seconds",
					params: { vesting_seconds: policy[1].vesting_seconds },
				});
			}

			return tempRows;
		}
	}

	if (opType == 33) {
		// vesting_balance_withdraw
		const owner = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner,
		)!.accountName;
		const asset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (owner && asset) {
			currentOperation["rows"] = [
				{
					key: "owner",
					params: { owner: owner, ownerOP: opContents.owner },
				},
				{
					key: "claim",
					params: {
						claim: formatAsset(opContents.amount.amount, asset.symbol, asset.precision),
						asset_id: opContents.amount.asset_id,
					},
				},
			];
		}
	}
}
