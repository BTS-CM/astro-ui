// @lat: [[lib#Formatting and chain helpers]]
/**
 * Convert human readable quantity into the token's blockchain representation
 * @param {Float} satoshis
 * @param {Number} precision
 * @returns {Number}
 */
function blockchainFloat(satoshis: number, precision: number): number {
  const factor = 10 ** precision;
  return Math.round(satoshis * factor);
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Copy the provided text to the user's clipboard
 * @param {String} text
 */
function copyToClipboard(text: string): void {
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) {
    return;
  }
  navigator.clipboard
    .writeText(text)
    .then(() => {
      if (import.meta.env?.DEV) {
        console.log("Text copied to clipboard");
      }
    })
    .catch((error) => {
      if (import.meta.env?.DEV) {
        console.error("Error copying text to clipboard:", error);
      }
    });
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Convert the token's blockchain representation into a human readable quantity
 * @param {Float} satoshis
 * @param {Number} precision
 * @returns {Number}
 */
function humanReadableFloat(satoshis: number, precision: number): number {
  return parseFloat((satoshis / 10 ** precision).toFixed(precision));
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Trim market order prices
 * @param {string} price
 * @param {Number} precision
 * @returns {Number}
 */
function trimPrice(price: number | string, precision: number): string {
  return parseFloat(price as string).toFixed(precision);
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Convert date time string to time since string
 * @param {string} timestamp
 * @returns
 */
function getTimeSince(timestamp: string | number | Date): string {
  const now = new Date();
  const timeDiff = now.getTime() - new Date(timestamp).getTime();

  const days = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((timeDiff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((timeDiff / (1000 * 60)) % 60);

  let timeSince = "";
  if (days > 0) {
    timeSince += `${days}d `;
  }
  if (hours > 0 || days > 0) {
    timeSince += `${hours}h `;
  }
  timeSince += `${minutes}m`;

  return timeSince;
}

const permission_flags = {
  /** < an issuer-specified percentage of all market trades in this asset is paid to the issuer */
  charge_market_fee: 0x01,
  white_list: 0x02 /** < accounts must be whitelisted in order to hold this asset */,
  override_authority: 0x04 /** < issuer may transfer asset back to himself */,
  transfer_restricted: 0x08 /** < require the issuer to be one party to every transfer */,
  disable_force_settle: 0x10 /** < disable force settling */,
  /**
   * allow the bitasset issuer to force a global settling
   * this may be set in permissions, but not flags
   * */
  global_settle: 0x20,
  disable_confidential: 0x40 /** < allow the asset to be used with confidential transactions */,
  witness_fed_asset: 0x80 /** < allow the asset to be fed by witnesses */,
  committee_fed_asset: 0x100 /** < allow the asset to be fed by the committee */,
  lock_max_supply: 0x200, /// < the max supply of the asset can not be updated
  disable_new_supply: 0x400, /// < unable to create new supply for the asset
  disable_mcr_update: 0x800, /// < the bitasset owner can not update MCR, permission only
  disable_icr_update: 0x1000, /// < the bitasset owner can not update ICR, permission only
  disable_mssr_update: 0x2000, /// < the bitasset owner can not update MSSR, permission only
  disable_bsrm_update: 0x4000, /// < the bitasset owner can not update BSRM, permission only
  disable_collateral_bidding: 0x8000, /// < Can not bid collateral after a global settlement
};

const uia_permission_mask = [
  "charge_market_fee",
  "white_list",
  "override_authority",
  "transfer_restricted",
  "disable_confidential",
];

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Given flag mask, return an object with booleans indicating which flags are set
 * @param {number} mask
 * @returns Object
 */
function getFlagBooleans(mask: number): Record<string, boolean> {
  const booleans: Record<string, boolean> = {};

  for (let flag in permission_flags) {
    if (mask & permission_flags[flag as keyof typeof permission_flags]) {
      booleans[flag] = true;
    }
  }

  return booleans;
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Given form values return the asset flag value
 */
function getFlags(flagBooleans: Record<string, boolean>): number {
  const keys = Object.keys(permission_flags);

  let flags = 0;

  keys.forEach((key) => {
    if (flagBooleans[key] && key !== "global_settle") {
      flags += permission_flags[key as keyof typeof permission_flags];
    }
  });

  return flags;
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Given form values return the asset permissions value
 */
function getPermissions(
  flagBooleans: Record<string, boolean>,
  isBitAsset = false
): number {
  const permissions = isBitAsset
    ? Object.keys(permission_flags)
    : uia_permission_mask;
  let flags = 0;
  permissions.forEach((permission) => {
    if (flagBooleans[permission] && permission !== "global_settle") {
      flags += permission_flags[permission as keyof typeof permission_flags];
    }
  });

  if (isBitAsset && flagBooleans.global_settle) {
    flags += permission_flags.global_settle;
  }

  return flags;
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Delaying the execution of the function until the user stops typing
 * @param {function} func
 * @param {number} delay
 * @returns {function}
 */
function debounce<TFunc extends (...args: never[]) => void>(
  func: TFunc,
  delay: number
): (...args: Partial<Parameters<TFunc>>) => void {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  return (...args: Partial<Parameters<TFunc>>) => {
    if (timerId) clearTimeout(timerId);
    timerId = setTimeout(() => {
      func(...(args as Parameters<TFunc>));
    }, delay);
  };
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Checks the current order of the base and quote assets and returns a boolean identifying the order
 * @param {string} _baseID
 * @param {string} _quoteID
 * @returns {boolean}
 */
function isInvertedMarket(_baseID: string, _quoteID: string): boolean {
  const baseID = parseInt(_baseID.split(".")[2]!, 10);
  const quoteID = parseInt(_quoteID.split(".")[2]!, 10);
  return baseID > quoteID;
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Given an asset, return a regex to validate input amounts for that asset
 * @param {Object} asset
 * @returns {string}
 */
function assetAmountRegex(asset: { precision: number } | null | undefined): RegExp {
  if (!asset || !asset.hasOwnProperty("precision")) {
    // For non-asset cases, allow any number format
    return /^[0-9]*(?:\.[0-9]*)?$/;
  }

  if (asset.precision === 0) {
    return /^[0-9]*$/;
  }

  return new RegExp(`^[0-9]*(?:\\.[0-9]{0,${asset.precision}})?$`);
}

// @lat: [[lib#Formatting and chain helpers]]
/**
 * Split an array into chunks of the given size (pure, keeps tail).
 * Single canonical implementation — use everywhere instead of local forks.
 */
function chunkArray<T>(arr: T[], size: number): T[][] {
  if (!Array.isArray(arr) || !(size > 0)) return [];
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) {
    out.push(arr.slice(i, i + size));
  }
  return out;
}

export {
  chunkArray,
  debounce,
  blockchainFloat,
  copyToClipboard,
  humanReadableFloat,
  trimPrice,
  getTimeSince,
  getFlagBooleans,
  getFlags,
  getPermissions,
  isInvertedMarket,
  assetAmountRegex,
  permission_flags,
  uia_permission_mask,
};
