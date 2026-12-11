// The contract of the preload bridge (`window.electron`), shared by the
// Electron main process (src/preload.ts) and the renderer.

export interface BlindAccountInfo {
  label: string;
  chain: string;
  publicKey: string;
  wif: string;
  brainKey: string | null;
}

export interface BlindAccountFromBrainKeyArgs {
  label: string;
  chain: string;
  brainKey: string;
  sequence?: number;
}

export interface BlindAccountFromWifArgs {
  label: string;
  chain: string;
  wif: string;
}

export interface BlindEncryptArgs {
  plaintext: string;
  password: string;
}

export interface BlindDecryptArgs {
  encrypted: string;
  password: string;
  validateWif?: boolean;
}

export interface BlockRequestArgs {
  url?: string;
  chain?: string;
}

export interface PingResult {
  ok: boolean;
  ms?: number;
  error?: string;
}

/** One row of the `/openexplorer/top_markets` REST response. */
export interface TopMarketRow {
  pair: string;
  nb_operations: number;
  [key: string]: unknown;
}

/** Block pushed to the renderer by the main-process block poller. */
export interface BlockResponse {
  block: number;
  timestamp?: string;
  transactions?: unknown[];
  [key: string]: unknown;
}

/** Query accepted by the openexplorer account-history endpoint. */
export interface AccountHistoryQuery {
  chain: string;
  accountID: string;
  from?: number;
  size?: number;
  from_date?: string;
  to_date?: string;
  sort_by?: string;
  type?: string;
  agg_field?: string;
}

/** Keys derived from account name + role + password in the main process. */
export interface DerivedPasswordKeys {
  owner: string;
  active: string;
  memo: string;
}

export interface ElectronBridge {
  // Misc
  openURL: (target: string) => Promise<void>;
  notify: (msg: string) => Promise<void>;
  setWindowTitle: (title: string) => Promise<void>;
  setTrayTooltip: (tooltip: string) => Promise<void>;
  setNotificationTitle: (title: string) => Promise<void>;
  setMenuLabels: (labels: Record<string, string>) => Promise<void>;
  registerFaucetAccount: (args: {
    chain: string;
    bodyParameters: string;
  }) => Promise<unknown>;
  genKey: () => Promise<string>;
  genAccount: (args: unknown) => Promise<unknown>;
  generatePasswordKeys: (args: {
    accountName: string;
    password: string;
    chain: string;
  }) => Promise<DerivedPasswordKeys | { success: false; error?: string }>;
  // Blind (stealth) account crypto, executed in the main process
  blindSuggestBrainKey: () => Promise<string>;
  blindAccountFromBrainKey: (
    args: BlindAccountFromBrainKeyArgs
  ) => Promise<BlindAccountInfo>;
  blindAccountFromWif: (args: BlindAccountFromWifArgs) => Promise<BlindAccountInfo>;
  blindEncrypt: (args: BlindEncryptArgs) => Promise<string>;
  blindDecrypt: (args: BlindDecryptArgs) => Promise<string>;
  // Block polling (testnet only; mainnet uses renderer subscriptions)
  requestBlocks: (args: BlockRequestArgs) => Promise<void>;
  onBlockResponse: (func: (data: BlockResponse) => void) => void;
  stopBlocks: () => Promise<void>;
  // REST queries
  fetchTopMarkets: (args: { chain: string }) => Promise<TopMarketRow[] | null>;
  fetchAccountHistory: (args: AccountHistoryQuery) => Promise<unknown>;
  // API queries
  generateDeepLink: (args: unknown) => Promise<string | null>;
  generateTotpDeepLink: (args: unknown) => Promise<string | null>;
  generateQRContents: (args: unknown) => Promise<unknown>;
  calculateOperationFees: (args: unknown) => Promise<number | null>;
  ping: (url: string) => Promise<PingResult>;
}

declare global {
  interface Window {
    electron?: ElectronBridge;
  }
}
