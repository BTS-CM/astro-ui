// Social operation formatters.

import type { BeautifyContext, AccountResult } from "./types.ts";

export function beautifySocial(ctx: BeautifyContext): void {
	const { accountResults, opContents, opType, currentOperation } = ctx;

	if (opType == 35) {
		// custom
		const payer = accountResults.find(
			(resAcc: AccountResult) => resAcc.id === opContents.payer,
		)!.accountName;

		if (payer) {
			currentOperation["rows"] = [
				{
					key: "payer",
					params: { payer: payer, payerOP: opContents.payer },
				},
				{
					key: "required_auths",
					params: {
						required_auths: JSON.stringify(opContents.required_auths),
					},
				},
				{ key: "id", params: { id: opContents.id } },
				{
					key: "data",
					params: { data: JSON.stringify(opContents.data) },
				},
			];
		}
	}
}
