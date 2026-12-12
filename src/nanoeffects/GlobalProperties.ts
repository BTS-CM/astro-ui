import { nanoquery } from "@nanostores/query";
import type { GlobalProperties } from "@/types/chain";
import { getObjects } from "./src/common";

// @lat: [[data-layer#System and network]]
const [createGlobalPropertiesStore] = nanoquery({
	fetcher: async (...args: unknown[]) => {
		const chain = args[0] as string;
		const specificNode = args[1] ? (args[1] as string) : null;

		let response: GlobalProperties[] | undefined;
		try {
			response = await getObjects(chain, ["2.0.0"], specificNode);
		} catch (error) {
			console.log({ error });
			return;
		}

		if (!response) {
			console.log(`Failed to fetch global properties`);
			return;
		}

		return response;
	},
});

export { createGlobalPropertiesStore };
