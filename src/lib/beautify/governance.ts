// Governance operation formatters.

import type { BeautifyContext, AccountResult, AssetResult } from "./types.ts";
import { formatAsset } from "./helpers.ts";

export function beautifyGovernance(ctx: BeautifyContext): void {
	const { accountResults, assetResults, opContents, opType, currentOperation } = ctx;

	if (opType == 20) {
		// witness_create
		const witnessAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.witness_account,
		)!.accountName;

		if (witnessAccount) {
			currentOperation["rows"] = [
				{
					key: "witness_account",
					params: {
						witness_account: witnessAccount,
						witness_accountOP: opContents.witness_account,
					},
				},
				{ key: "url", params: { url: opContents.url } },
				{
					key: "block_signing_key",
					params: { block_signing_key: opContents.block_signing_key },
				},
			];
		}
	}

	if (opType == 21) {
		// witness_update
		const witnessAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.witness_account,
		)!.accountName;

		if (witnessAccount) {
			currentOperation["rows"] = [
				{
					key: "witness",
					params: {
						witness: opContents.witness,
					},
				},
				{
					key: "witness_account",
					params: {
						witness_account: witnessAccount,
						witness_accountOP: opContents.witness_account,
					},
				},
				{ key: "new_url", params: { new_url: opContents.new_url } },
				{
					key: "new_signing_key",
					params: { new_signing_key: opContents.new_signing_key },
				},
			];
		}
	}

	if (opType == 22) {
		// proposal_create
		const feePayingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.fee_paying_account,
		)!.accountName;

		if (feePayingAccount) {
			currentOperation["rows"] = [
				{
					key: "expiration_time",
					params: { expiration_time: opContents.expiration_time },
				},
				{
					key: "proposed_ops",
					params: {
						proposed_ops: JSON.stringify(opContents.proposed_ops),
					},
				},
				{
					key: "review_period_seconds",
					params: {
						review_period_seconds: opContents.review_period_seconds,
					},
				},
				{
					key: "fee_paying_account",
					params: {
						fee_paying_account: feePayingAccount,
						fee_paying_accountOP: opContents.fee_paying_account,
					},
				},
			];
		}
	}

	if (opType == 23) {
		// proposal_update
		const feePayingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.fee_paying_account,
		)!.accountName;

		if (feePayingAccount) {
			currentOperation["rows"] = [
				{ key: "proposal", params: { proposal: opContents.proposal } },
				{
					key: "active_approvals_to_add",
					params: {
						active_approvals_to_add: JSON.stringify(opContents.active_approvals_to_add),
					},
				},
				{
					key: "active_approvals_to_remove",
					params: {
						active_approvals_to_remove: JSON.stringify(opContents.active_approvals_to_remove),
					},
				},
				{
					key: "owner_approvals_to_add",
					params: {
						owner_approvals_to_add: JSON.stringify(opContents.owner_approvals_to_add),
					},
				},
				{
					key: "owner_approvals_to_remove",
					params: {
						owner_approvals_to_remove: JSON.stringify(opContents.owner_approvals_to_remove),
					},
				},
				{
					key: "key_approvals_to_add",
					params: {
						key_approvals_to_add: JSON.stringify(opContents.key_approvals_to_add),
					},
				},
				{
					key: "key_approvals_to_remove",
					params: {
						key_approvals_to_remove: JSON.stringify(opContents.key_approvals_to_remove),
					},
				},
				{
					key: "fee_paying_account",
					params: {
						fee_paying_account: feePayingAccount,
						fee_paying_accountOP: opContents.fee_paying_account,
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

	if (opType == 24) {
		// proposal_delete
		const feePayingAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.fee_paying_account,
		)!.accountName;

		if (feePayingAccount) {
			currentOperation["rows"] = [
				{
					key: "using_owner_authority",
					params: {
						using_owner_authority: opContents.using_owner_authority,
					},
				},
				{ key: "proposal", params: { proposal: opContents.proposal } },
				{
					key: "fee_paying_account",
					params: {
						fee_paying_account: feePayingAccount,
						fee_paying_accountOP: opContents.fee_paying_account,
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

	if (opType == 29) {
		// committee_member_create
		const committeeMemberAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.committee_member_account,
		)!.accountName;

		if (committeeMemberAccount) {
			currentOperation["rows"] = [
				{
					key: "committee_member_account",
					params: {
						committee_member_account: committeeMemberAccount,
						committee_member_accountOP: opContents.committee_member_account,
					},
				},
				{ key: "url", params: { url: opContents.url } },
			];
		}
	}

	if (opType == 30) {
		// committee_member_update
		const committeeMemberAccount = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.committee_member_account,
		)!.accountName;

		if (committeeMemberAccount) {
			currentOperation["rows"] = [
				{
					key: "committee_member",
					params: { committee_member: opContents.committee_member },
				},
				{
					key: "committee_member_account",
					params: {
						committee_member_account: committeeMemberAccount,
						committee_member_accountOP: opContents.committee_member_account,
					},
				},
				{ key: "new_url", params: { new_url: opContents.new_url } },
			];
		}
	}

	if (opType == 31) {
		// committee_member_update_global_parameters

		currentOperation["rows"] = [
			{ key: "new_parameters", params: {} },
			{
				key: "current_fees",
				params: {
					current_fees: JSON.stringify(opContents.new_parameters.current_fees),
				},
			},
			{
				key: "block_interval",
				params: { block_interval: opContents.block_interval },
			},
			{
				key: "maintenance_interval",
				params: {
					maintenance_interval: opContents.maintenance_interval,
				},
			},
			{
				key: "maintenance_skip_slots",
				params: {
					maintenance_skip_slots: opContents.maintenance_skip_slots,
				},
			},
			{
				key: "committee_proposal_review_period",
				params: {
					committee_proposal_review_period: opContents.committee_proposal_review_period,
				},
			},
			{
				key: "maximum_transaction_size",
				params: {
					maximum_transaction_size: opContents.maximum_transaction_size,
				},
			},
			{
				key: "maximum_block_size",
				params: { maximum_block_size: opContents.maximum_block_size },
			},
			{
				key: "maximum_time_until_expiration",
				params: {
					maximum_time_until_expiration: opContents.maximum_time_until_expiration,
				},
			},
			{
				key: "maximum_proposal_lifetime",
				params: {
					maximum_proposal_lifetime: opContents.maximum_proposal_lifetime,
				},
			},
			{
				key: "maximum_asset_whitelist_authorities",
				params: {
					maximum_asset_whitelist_authorities: opContents.maximum_asset_whitelist_authorities,
				},
			},
			{
				key: "maximum_asset_feed_publishers",
				params: {
					maximum_asset_feed_publishers: opContents.maximum_asset_feed_publishers,
				},
			},
			{
				key: "maximum_witness_count",
				params: {
					maximum_witness_count: opContents.maximum_witness_count,
				},
			},
			{
				key: "maximum_committee_count",
				params: {
					maximum_committee_count: opContents.maximum_committee_count,
				},
			},
			{
				key: "maximum_authority_membership",
				params: {
					maximum_authority_membership: opContents.maximum_authority_membership,
				},
			},
			{
				key: "reserve_percent_of_fee",
				params: {
					reserve_percent_of_fee: opContents.reserve_percent_of_fee,
				},
			},
			{
				key: "network_percent_of_fee",
				params: {
					network_percent_of_fee: opContents.network_percent_of_fee,
				},
			},
			{
				key: "lifetime_referrer_percent_of_fee",
				params: {
					lifetime_referrer_percent_of_fee: opContents.lifetime_referrer_percent_of_fee,
				},
			},
			{
				key: "cashback_vesting_period_seconds",
				params: {
					cashback_vesting_period_seconds: opContents.cashback_vesting_period_seconds,
				},
			},
			{
				key: "cashback_vesting_threshold",
				params: {
					cashback_vesting_threshold: opContents.cashback_vesting_threshold,
				},
			},
			{
				key: "count_non_member_votes",
				params: {
					count_non_member_votes: opContents.count_non_member_votes,
				},
			},
			{
				key: "allow_non_member_whitelists",
				params: {
					allow_non_member_whitelists: opContents.allow_non_member_whitelists,
				},
			},
			{
				key: "witness_pay_per_block",
				params: {
					witness_pay_per_block: opContents.witness_pay_per_block,
				},
			},
			{
				key: "worker_budget_per_day",
				params: {
					worker_budget_per_day: opContents.worker_budget_per_day,
				},
			},
			{
				key: "max_predicate_opcode",
				params: {
					max_predicate_opcode: opContents.max_predicate_opcode,
				},
			},
			{
				key: "fee_liquidation_threshold",
				params: {
					fee_liquidation_threshold: opContents.fee_liquidation_threshold,
				},
			},
			{
				key: "accounts_per_fee_scale",
				params: {
					accounts_per_fee_scale: opContents.accounts_per_fee_scale,
				},
			},
			{
				key: "account_fee_scale_bitshifts",
				params: {
					account_fee_scale_bitshifts: opContents.account_fee_scale_bitshifts,
				},
			},
			{
				key: "max_authority_depth",
				params: { max_authority_depth: opContents.max_authority_depth },
			},
			{
				key: "extensions",
				params: { extensions: JSON.stringify(opContents.extensions) },
			},
		];
	}

	if (opType == 34) {
		// worker_create
		const owner = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.owner,
		)!.accountName;

		if (owner) {
			currentOperation["rows"] = [
				{
					key: "owner",
					params: { owner: owner, ownerOP: opContents.owner },
				},
				{
					key: "work_begin_date",
					params: { work_begin_date: opContents.work_begin_date },
				},
				{
					key: "work_end_date",
					params: { work_end_date: opContents.work_end_date },
				},
				{
					key: "daily_pay",
					params: { daily_pay: opContents.daily_pay },
				},
				{ key: "name", params: { name: opContents.name } },
				{ key: "url", params: { url: opContents.url } },
				{
					key: "initializer",
					params: {
						initializer: JSON.stringify(opContents.initializer),
					},
				},
			];
		}
	}

	if (opType == 54) {
		// custom_authority_create
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;

		if (account) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{ key: "enabled", params: { enabled: opContents.enabled } },
				{
					key: "valid_from",
					params: { valid_from: opContents.valid_from },
				},
				{ key: "valid_to", params: { valid_to: opContents.valid_to } },
				{
					key: "operation_type",
					params: { operation_type: opContents.operation_type },
				},
				{
					key: "auth",
					params: { auth: JSON.stringify(opContents.auth) },
				},
				{
					key: "restrictions",
					params: {
						restrictions: JSON.stringify(opContents.restrictions),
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

	if (opType == 55) {
		// custom_authority_update
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;

		if (account) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{
					key: "authority_to_update",
					params: {
						authority_to_update: opContents.authority_to_update,
					},
				},
				{
					key: "new_enabled",
					params: { new_enabled: opContents.new_enabled },
				},
				{
					key: "new_valid_from",
					params: { new_valid_from: opContents.new_valid_from },
				},
				{
					key: "new_valid_to",
					params: { new_valid_to: opContents.new_valid_to },
				},
				{
					key: "new_auth",
					params: { new_auth: JSON.stringify(opContents.new_auth) },
				},
				{
					key: "restrictions_to_remove",
					params: {
						restrictions_to_remove: JSON.stringify(opContents.restrictions_to_remove),
					},
				},
				{
					key: "restrictions_to_add",
					params: {
						restrictions_to_add: JSON.stringify(opContents.restrictions_to_add),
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

	if (opType == 56) {
		// custom_authority_delete
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;

		if (account) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{
					key: "authority_to_delete",
					params: {
						authority_to_delete: opContents.authority_to_delete,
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

	if (opType == 57) {
		// ticket_create
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const ticketAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount.asset_id,
		);

		if (account && ticketAsset) {
			currentOperation["rows"] = [
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{
					key: "target_type",
					params: { target_type: opContents.target_type },
				},
				{
					key: "amount",
					params: {
						amount: formatAsset(
							opContents.amount.amount,
							ticketAsset.symbol,
							ticketAsset.precision,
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

	if (opType == 58) {
		// ticket_update
		const account = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.account,
		)!.accountName;
		const ticketAsset = assetResults.find(
			(assRes: AssetResult) => assRes.id === opContents.amount_for_new_target.asset_id,
		);

		if (account && ticketAsset) {
			currentOperation["rows"] = [
				{ key: "ticket", params: { ticket: opContents.ticket } },
				{
					key: "account",
					params: { account: account, accountOP: opContents.account },
				},
				{
					key: "target_type",
					params: { target_type: opContents.target_type },
				},
				{
					key: "amount_for_new_target",
					params: {
						amount_for_new_target: formatAsset(
							opContents.amount_for_new_target.amount,
							ticketAsset.symbol,
							ticketAsset.precision,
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
}
