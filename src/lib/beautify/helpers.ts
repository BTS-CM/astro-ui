// Shared formatting helpers used by the operation beautifiers.
import { permission_flags as canonicalFlags, humanReadableFloat } from "@/lib/common";
import type { Int64 } from "@/types/chain";

// @lat: [[lib#Operation metadata]]
export function formatAsset(
	satoshis: Int64,
	symbol: string,
	precision: number | null = null,
	addSymbol = true,
): string {
	if (precision == null) {
		precision = 5;
	}
	if (!addSymbol) {
		symbol = "";
	} else {
		symbol = " " + symbol;
	}
	if (!precision) {
		return satoshis + "sat of" + symbol;
	} else {
		return humanReadableFloat(satoshis as number, precision).toFixed(precision) + symbol;
	}
}

export const permission_flags: Record<string, number> = canonicalFlags;

// Canonical flag constants live in @/lib/common.js — re-exported here for
// backwards compatibility so existing imports keep working.

export const uia_permission_mask = [
	"charge_market_fee",
	"white_list",
	"override_authority",
	"transfer_restricted",
	"disable_confidential",
];

// @lat: [[lib#Operation metadata]]
/**
 *
 * @param {String} mask
 * @param {Boolean} isBitAsset
 * @returns Object
 */
export function getFlagBooleans(
	mask: number | "all",
	isBitAsset = false,
): Record<string, boolean> {
	const booleans: Record<string, boolean> = {
		charge_market_fee: false,
		white_list: false,
		override_authority: false,
		transfer_restricted: false,
		disable_force_settle: false,
		global_settle: false,
		disable_confidential: false,
		witness_fed_asset: false,
		committee_fed_asset: false,
		lock_max_supply: false,
		disable_new_supply: false,
		disable_mcr_update: false,
		disable_icr_update: false,
		disable_mssr_update: false,
		disable_bsrm_update: false,
		disable_collateral_bidding: false,
	};

	if (mask === "all") {
		for (const flag in booleans) {
			if (!isBitAsset && uia_permission_mask.indexOf(flag) === -1) {
				delete booleans[flag];
			} else {
				booleans[flag] = true;
			}
		}
		return booleans;
	}

	for (const flag in booleans) {
		if (!isBitAsset && uia_permission_mask.indexOf(flag) === -1) {
			delete booleans[flag];
		} else {
			if (mask & permission_flags[flag]!) {
				booleans[flag] = true;
			}
		}
	}

	return booleans;
}
