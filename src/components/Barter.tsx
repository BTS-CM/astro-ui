import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
  useCallback,
} from "react";
import type {
  ComponentType,
  Dispatch,
  ReactElement,
  SetStateAction,
} from "react";
import type { ListProps, RowComponentProps } from "react-window";
import type { TFunction } from "i18next";
import type { FetcherValue } from "@nanostores/query";
import { useStore } from "@nanostores/react";
import { List } from "react-window";
import { CrossCircledIcon } from "@radix-ui/react-icons";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import {
  Repeat,
  Handshake,
  Shield,
  Send,
  UserPlus,
  Pencil,
  ArrowLeftRight,
  ArrowRight,
  AlertTriangle,
  PackageOpen,
  Zap,
} from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import SectionHeader from "@/components/asset-form/SectionHeader.tsx";

import { useInitCache } from "@/nanoeffects/Init.ts";
import { $currentUser } from "@/stores/users.ts";
import { $currentNodeUrl, $currentNodeChain } from "@/stores/node.ts";
import { createObjectStore } from "@/nanoeffects/Objects.ts";
import { createUserBalancesStore } from "@/nanoeffects/UserBalances.ts";
import { getObjects } from "@/nanoeffects/src/common";
import {
  blockchainFloat,
  humanReadableFloat,
  assetAmountRegex,
} from "@/lib/common";

import DeepLinkDialog from "./common/DeepLinkDialog.tsx";
import HoverInfo from "@/components/common/HoverInfo.tsx";
import AccountSearch from "./AccountSearch.tsx";
import AssetDropDown from "./Market/AssetDropDownCard.tsx";
import { Avatar } from "./Avatar.tsx";
import { Avatar as Av, AvatarFallback } from "@/components/ui/avatar";

// react-window v2 dropped the height/width props from its List types;
// they are still forwarded to the root div at runtime.
const ListAny = List as unknown as <RowProps extends object>(
  props: ListProps<RowProps> & { height?: number; width?: number | string }
) => ReactElement | null;

/** react-window v2 row contract, including `ariaAttributes`. */
type RowComponent<RowProps extends object> = (
  props: RowComponentProps<RowProps>
) => ReactElement | null;

/** Asset summary passed from the page's content collections. */
interface AssetSummary {
  id: string;
  symbol: string;
  precision: number;
  issuer: string;
}

/** Compressed market-search entry (`marketData` collection). */
interface MarketSearchAsset {
  id: string;
  s: string;
  u: string;
  p: number;
}

/** Fee-schedule entry (`fees` collection). */
interface FeeScheduleEntry {
  id: number;
  data: Record<string, number>;
}

/** One asset leg of an offer. */
interface OfferEntry {
  amount: string;
  asset: AssetSummary;
}

/** Asset legs keyed by asset id. */
type OfferMap = Record<string, OfferEntry>;

/** Account reference used by the counterparty/escrow pickers. */
interface AccountRef {
  id: string;
  name: string;
  username?: string;
}

/** Account balance row (`get_account_balances`). */
interface UsrBalance {
  asset_id: string;
  amount: string;
  [key: string]: unknown;
}

/** An offer whose amount exceeds the available balance. */
interface Shortfall {
  symbol: string;
  amount: string;
  balance: number;
}

/** Current user as stored in `$currentUser`. */
interface CurrentUser {
  username: string;
  id: string;
  chain: string;
  referrer: string;
}

/** One transaction operation tuple. */
type OperationTuple = [number, Record<string, unknown>];

interface BarterFromRowProps {
  fromAssets: OfferMap;
  onRemove: (assetId: string, party: string) => void;
  onEdit: (assetId: string, party: string) => void;
  t: TFunction;
}

interface BarterToRowProps {
  toAssets: OfferMap;
  onRemove: (assetId: string, party: string) => void;
  onEdit: (assetId: string, party: string) => void;
  t: TFunction;
}

const operationNumbers = {
  transfer: 0,
  proposal_create: 22,
};

const OFFER_ROW_HEIGHT = 60;
const OFFER_LIST_MAX_HEIGHT = 300;

// @lat: [[ui-components#Trading and market components]]
const getBalance = (
  balances: UsrBalance[] | null,
  assetId: string,
  precision: number
) => {
  if (!balances || !assetId) return 0;
  const balanceObj = balances.find((b) => b.asset_id === assetId);
  return balanceObj
    ? humanReadableFloat(balanceObj.amount as unknown as number, precision)
    : 0;
};

// @lat: [[ui-components#Trading and market components]]
const getListHeight = (count: number) => {
  if (!count) return 0;
  return Math.min(count * OFFER_ROW_HEIGHT, OFFER_LIST_MAX_HEIGHT);
};

// @lat: [[ui-components#Trading and market components]]
interface OfferRowActionsProps {
  symbol?: string;
  onEdit: () => void;
  onRemove: () => void;
  editLabel?: string;
  removeLabel?: string;
}

function OfferRowActions({ symbol, onEdit, onRemove, editLabel, removeLabel }: OfferRowActionsProps) {
  return (
    <div className="flex items-center justify-center gap-1">
      <Button
        onClick={onEdit}
        variant="ghost"
        size="icon"
        aria-label={editLabel || `Edit amount for ${symbol}`}
        title={editLabel || `Edit amount for ${symbol}`}
        className="h-8 w-8 text-muted-foreground/70 hover:text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] transition-colors"
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <Button
        onClick={onRemove}
        variant="ghost"
        size="icon"
        aria-label={removeLabel || `Remove ${symbol}`}
        title={removeLabel || `Remove ${symbol}`}
        className="h-8 w-8 text-muted-foreground/60 hover:text-[hsl(var(--accent-danger-fg))] hover:bg-[hsl(var(--accent-danger)/0.1)] transition-colors"
      >
        <CrossCircledIcon className="h-4 w-4" />
      </Button>
    </div>
  );
}

// @lat: [[ui-components#Trading and market components]]
function BarterFromRow({ index, style, fromAssets, onRemove, onEdit, t }: RowComponentProps<BarterFromRowProps>) {
  const item = Object.values(fromAssets)[index];
  if (!item) return null;
  const assetData = item.asset;
  return (
    <div style={{ ...style, paddingBottom: 8, overflow: "hidden" }} key={assetData.id}>
      <div className="h-full rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-[hsl(var(--accent-1)/0.04)] hover:bg-[hsl(var(--accent-1)/0.08)] transition-colors px-2 flex items-center">
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center w-full">
          <Input
            id={`amount-from-${assetData.id}`}
            type="text"
            inputMode="decimal"
            value={item.amount}
            disabled
            aria-label={`Amount of ${assetData?.symbol || assetData.id}`}
            className="!bg-card/40 border-border text-foreground font-mono tabular-nums h-9"
          />
          <Input
            id={`asset-from-${assetData.id}`}
            type="text"
            value={assetData?.symbol || ""}
            disabled
            aria-label="Asset symbol"
            className="!bg-card/40 border-border text-foreground h-9 truncate"
          />
          <OfferRowActions
            symbol={assetData?.symbol}
            onEdit={() => onEdit(assetData.id, "from")}
            onRemove={() => onRemove(assetData.id, "from")}
            editLabel={t ? t("Barter:editAsset") : undefined}
            removeLabel={t ? t("Barter:removeAsset") : undefined}
          />
        </div>
      </div>
    </div>
  );
}
const MemoBarterFromRow = React.memo(BarterFromRow);

// @lat: [[ui-components#Trading and market components]]
function BarterToRow({ index, style, toAssets, onRemove, onEdit, t }: RowComponentProps<BarterToRowProps>) {
  const item = Object.values(toAssets)[index];
  if (!item) return null;
  const assetData = item.asset;
  return (
    <div style={{ ...style, paddingBottom: 8, overflow: "hidden" }} key={assetData.id}>
      <div className="h-full rounded-xl border border-[hsl(var(--accent-2)/0.25)] bg-[hsl(var(--accent-2)/0.05)] hover:bg-[hsl(var(--accent-2)/0.09)] transition-colors px-2 flex items-center">
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center w-full">
          <Input
            id={`amount-to-${assetData.id}`}
            type="text"
            inputMode="decimal"
            value={item.amount}
            disabled
            aria-label={`Amount of ${assetData?.symbol || assetData.id}`}
            className="!bg-card/40 border-border text-foreground font-mono tabular-nums h-9"
          />
          <Input
            id={`asset-to-${assetData.id}`}
            type="text"
            value={assetData?.symbol || ""}
            disabled
            aria-label="Asset symbol"
            className="!bg-card/40 border-border text-foreground h-9 truncate"
          />
          <OfferRowActions
            symbol={assetData?.symbol}
            onEdit={() => onEdit(assetData.id, "to")}
            onRemove={() => onRemove(assetData.id, "to")}
            editLabel={t ? t("Barter:editAsset") : undefined}
            removeLabel={t ? t("Barter:removeAsset") : undefined}
          />
        </div>
      </div>
    </div>
  );
}
const MemoBarterToRow = React.memo(BarterToRow);

// @lat: [[ui-components#Trading and market components]]
interface OfferEmptyStateProps {
  icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  hint?: string;
  accent: string;
}

function OfferEmptyState({ icon: Icon, title, hint, accent }: OfferEmptyStateProps) {
  const border =
    accent === "2"
      ? "border-[hsl(var(--accent-2)/0.25)]"
      : "border-[hsl(var(--accent-1)/0.25)]";
  const iconBg =
    accent === "2"
      ? "bg-[hsl(var(--accent-2)/0.12)] border-[hsl(var(--accent-2)/0.3)] text-[hsl(var(--accent-2-fg))]"
      : "bg-[hsl(var(--accent-1)/0.12)] border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))]";
  return (
    <div
      className={`rounded-lg border border-dashed ${border} bg-card/20 px-4 py-6 text-center`}
    >
      <span
        className={`mx-auto mb-2 inline-flex h-9 w-9 items-center justify-center rounded-xl border ${iconBg}`}
      >
        <Icon className="h-4 w-4" strokeWidth={2} />
      </span>
      <p className="text-sm font-medium text-foreground/80">{title}</p>
      {hint ? (
        <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground leading-relaxed">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface BarterProps {
  asset?: unknown;
  id?: unknown;
  name?: unknown;
  filter?: unknown;
  amount?: unknown;
  party?: unknown;
  length?: unknown;
  _assetsBTS: AssetSummary[];
  _assetsTEST: AssetSummary[];
  _marketSearchBTS: MarketSearchAsset[];
  _marketSearchTEST: MarketSearchAsset[];
  _globalParamsBTS: FeeScheduleEntry[];
  _globalParamsTEST: FeeScheduleEntry[];
}

// @lat: [[ui-components#Trading and market components]]
export default function Barter(properties: BarterProps) {
  const { t } = useTranslation(locale.get(), { i18n: i18nInstance });
  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    () => true as unknown as CurrentUser
  );
  const currentNodeUrl = useStore($currentNodeUrl);
  const currentNodeChain = useStore($currentNodeChain);

  const {
    _assetsBTS,
    _assetsTEST,
    _marketSearchBTS,
    _marketSearchTEST,
    _globalParamsBTS,
    _globalParamsTEST,
  } = properties;

  const _chain = useMemo(() => {
    if (usr && usr.chain) {
      return usr.chain;
    }
    return "bitshares";
  }, [usr]);

  useInitCache(_chain ?? "bitshares", []);

  const assets = useMemo(() => {
    if (_chain && (_assetsBTS || _assetsTEST)) {
      return _chain === "bitshares" ? _assetsBTS : _assetsTEST;
    }
    return [];
  }, [_assetsBTS, _assetsTEST, _chain]);

  const marketSearch = useMemo(() => {
    if (_chain && (_marketSearchBTS || _marketSearchTEST)) {
      return _chain === "bitshares" ? _marketSearchBTS : _marketSearchTEST;
    }
    return [];
  }, [_marketSearchBTS, _marketSearchTEST, _chain]);

  const [toAccount, setToAccount] = useState<AccountRef | null>(null);
  const [fromAssets, setFromAssets] = useState<OfferMap>({});
  const [toAssets, setToAssets] = useState<OfferMap>({});

  // Giving and receiving the same asset is nonsensical: each side's picker
  // excludes the other side's symbols, and submit is blocked while any
  // symbol appears on both sides (e.g. pre-existing entries).
  const fromSymbols = useMemo(
    () => (fromAssets ? Object.values(fromAssets).map((e) => e?.asset?.symbol).filter(Boolean) : []),
    [fromAssets]
  );
  const toSymbols = useMemo(
    () => (toAssets ? Object.values(toAssets).map((e) => e?.asset?.symbol).filter(Boolean) : []),
    [toAssets]
  );
  const duplicateAssetSymbols = useMemo(() => {
    if (!fromSymbols.length || !toSymbols.length) return [];
    const toSet = new Set(toSymbols);
    return [...new Set(fromSymbols.filter((s) => toSet.has(s)))];
  }, [fromSymbols, toSymbols]);

  const [showEscrow, setShowEscrow] = useState(false);
  const [escrowAccount, setEscrowAccount] = useState<AccountRef | null>(null);
  const [sendToEscrowFirst, setSendToEscrowFirst] = useState(false);
  const [escrowPayment, setEscrowPayment] = useState<string | number>(0);

  const [fromBalances, setFromBalances] = useState<UsrBalance[] | null>(null);
  const [toBalances, setToBalances] = useState<UsrBalance[] | null>(null);

  const [showDialog, setShowDialog] = useState(false);
  const [targetUserDialogOpen, setTargetUserDialogOpen] = useState(false);
  const [escrowUserDialogOpen, setEscrowUserDialogOpen] = useState(false);

  // Amount edit dialog: re-launches the amount entry for an added asset.
  const [editingAsset, setEditingAsset] = useState<{
    party: "from" | "to";
    id: string;
    asset: AssetSummary;
  } | null>(null); // { party, id, asset }
  const [editAmountInput, setEditAmountInput] = useState("");
  const [editAmountError, setEditAmountError] = useState("");

  const [proposalFee, setProposalFee] = useState(0);
  const [transferFee, setTransferFee] = useState(0);
  const [urlPrefilled, setUrlPrefilled] = useState(false);
  const globalParams = useMemo(() => {
    if (_chain && (_globalParamsBTS || _globalParamsTEST)) {
      return _chain === "bitshares" ? _globalParamsBTS : _globalParamsTEST;
    }
    return [];
  }, [_globalParamsBTS, _globalParamsTEST, _chain]);

  useEffect(() => {
    if (globalParams && globalParams.length) {
      const proposalFeeObj = globalParams.find((x) => x.id === 22);
      const transferFeeObj = globalParams.find((x) => x.id === 0);
      setProposalFee(
        proposalFeeObj ? humanReadableFloat(proposalFeeObj.data.fee, 5) : 0
      );
      setTransferFee(
        transferFeeObj ? humanReadableFloat(transferFeeObj.data.fee, 5) : 0
      );
    }
  }, [globalParams]);

  // URL prefill (?from= ?to= ?counterparty= ?escrow= ?escrowFee= ?first=),
  // e.g. from a trollbox barter attachment's "proceed" link. Applies once,
  // only to empty fields, so manual input is never clobbered. Asset legs
  // are "1.3.x:humanAmount" pairs; escrow fee is a BTS human amount.
  useEffect(() => {
    if (urlPrefilled || !assets || !assets.length) {
      return undefined;
    }
    let params;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      setUrlPrefilled(true);
      return undefined;
    }
    const fromParam = params.get("from");
    const toParam = params.get("to");
    const counterpartyParam = params.get("counterparty");
    const escrowParam = params.get("escrow");
    if (!fromParam && !toParam && !counterpartyParam && !escrowParam) {
      setUrlPrefilled(true);
      return undefined;
    }

    const parseLeg = (param: string | null): OfferMap => {
      const out: OfferMap = {};
      if (!param) {
        return out;
      }
      for (const part of param.split(",")) {
        const sep = part.lastIndexOf(":");
        if (sep === -1) {
          continue;
        }
        const id = part.slice(0, sep);
        const amount = part.slice(sep + 1);
        if (!/^1\.3\.\d+$/.test(id)) {
          continue;
        }
        const asset = assets.find((a) => a && a.id === id);
        if (!asset) {
          continue;
        }
        if (
          typeof amount !== "string" ||
          !assetAmountRegex({ precision: asset.precision }).test(amount) ||
          !(parseFloat(amount) > 0)
        ) {
          continue;
        }
        out[id] = { amount, asset };
      }
      return out;
    };

    const fromLeg = parseLeg(fromParam);
    const toLeg = parseLeg(toParam);
    if (Object.keys(fromLeg).length) {
      setFromAssets((prev) =>
        Object.keys(prev || {}).length ? prev : fromLeg
      );
    }
    if (Object.keys(toLeg).length) {
      setToAssets((prev) =>
        Object.keys(prev || {}).length ? prev : toLeg
      );
    }

    const escrowValid = /^1\.2\.\d+$/.test(escrowParam || "");
    if (escrowValid) {
      setShowEscrow(true);
      const fee = params.get("escrowFee");
      if (
        typeof fee === "string" &&
        assetAmountRegex({ precision: 5 }).test(fee) &&
        parseFloat(fee) > 0
      ) {
        setEscrowPayment((prev) =>
          prev && parseFloat(prev as string) > 0 ? prev : fee
        );
      }
      const first = params.get("first");
      if (first === "self" || first === "counterparty") {
        setSendToEscrowFirst(first === "self");
      }
    }

    const counterpartyValid = /^1\.2\.\d+$/.test(counterpartyParam || "");
    if (counterpartyValid) {
      // Fill the counterparty account immediately with the id as a name
      // fallback; the resolver effect below upgrades it to the live name
      // once the user's chain + node are known (they rehydrate after
      // first render on fresh page loads).
      setToAccount((prev) =>
        prev ? prev : { id: counterpartyParam as string, name: counterpartyParam as string }
      );
    }
    if (escrowValid) {
      setEscrowAccount((prev) =>
        prev ? prev : { id: escrowParam as string, name: escrowParam as string }
      );
    }
    setUrlPrefilled(true);
    return undefined;
  }, [assets, urlPrefilled]);

  // Node URL matching the active chain. The node store rehydrates after
  // first render (and may belong to the other chain), so a mismatched URL
  // must never be used for lookups — null falls back to this chain's default.
  const accountNodeUrl =
    currentNodeChain === _chain && currentNodeUrl ? currentNodeUrl : null;

  // Resolve display names for prefilled counterparty/escrow accounts.
  // Separate from the one-shot prefill above so it retries as the chain
  // and node become known. Only upgrades id-as-name placeholders, so
  // manually picked accounts are never clobbered.
  const toAccountId = toAccount && toAccount.id;
  const toAccountName = toAccount && toAccount.name;
  const escrowAccountId = escrowAccount && escrowAccount.id;
  const escrowAccountName = escrowAccount && escrowAccount.name;
  useEffect(() => {
    const targets: {
      id: string;
      set: Dispatch<SetStateAction<AccountRef | null>>;
    }[] = [];
    if (toAccountId && toAccountName === toAccountId) {
      targets.push({ id: toAccountId, set: setToAccount });
    }
    if (
      showEscrow &&
      escrowAccountId &&
      escrowAccountName === escrowAccountId
    ) {
      targets.push({ id: escrowAccountId, set: setEscrowAccount });
    }
    if (!targets.length) {
      return undefined;
    }
    let cancelled = false;
    getObjects(_chain, [...new Set(targets.map((t) => t.id))], accountNodeUrl)
      .then((accounts) => {
        if (cancelled) {
          return;
        }
        const byId: Record<string, string> = {};
        for (const a of accounts || []) {
          if (a && a.id && typeof a.name === "string" && a.name) {
            byId[a.id] = a.name;
          }
        }
        for (const t of targets) {
          if (byId[t.id]) {
            t.set((prev) =>
              prev && prev.id === t.id && prev.name !== byId[t.id]
                ? { id: t.id, name: byId[t.id] }
                : prev
            );
          }
        }
      })
      .catch(() => {
        // id fallbacks stay; user can still pick accounts manually
      });
    return () => {
      cancelled = true;
    };
  }, [
    toAccountId,
    toAccountName,
    escrowAccountId,
    escrowAccountName,
    showEscrow,
    _chain,
    accountNodeUrl,
  ]);

  useEffect(() => {
    async function fetchFromBalances() {
      if (usr && usr.id && currentNodeUrl && assets && assets.length) {
        const userBalancesStore = createUserBalancesStore([
          usr.chain,
          usr.id,
          currentNodeUrl,
        ]);

        userBalancesStore.subscribe(({ data, error, loading }: FetcherValue<unknown>) => {
          if (data && !error && !loading) {
            const filteredData = (data as UsrBalance[]).filter((balance) =>
              assets.find((x) => x.id === balance.asset_id)
            );
            setFromBalances(filteredData);
          } else if (error) {
            console.error("Error fetching current user balances:", error);
          }
        });
      }
    }

    fetchFromBalances();
  }, [usr, assets, currentNodeUrl]);

  useEffect(() => {
    async function fetchToBalances() {
      if (toAccount && toAccount.id && currentNodeUrl && assets && assets.length) {
        const userBalancesStore = createUserBalancesStore([
          usr.chain,
          toAccount.id,
          currentNodeUrl,
        ]);
        userBalancesStore.subscribe(({ data, error, loading }: FetcherValue<unknown>) => {
          if (data && !error && !loading) {
            const filteredData = (data as UsrBalance[]).filter((balance) =>
              assets.find((x) => x.id === balance.asset_id)
            );
            setToBalances(filteredData);
          } else if (error) {
            console.error("Error fetching counterparty balances:", error);
          }
        });
      } else {
        setToBalances(null);
      }
    }

    fetchToBalances();
  }, [toAccount, assets, currentNodeUrl]);

  const fromCount = useMemo(
    () => (fromAssets ? Object.keys(fromAssets).length : 0),
    [fromAssets]
  );
  const toCount = useMemo(
    () => (toAssets ? Object.keys(toAssets).length : 0),
    [toAssets]
  );
  const fromListHeight = useMemo(() => getListHeight(fromCount), [fromCount]);
  const toListHeight = useMemo(() => getListHeight(toCount), [toCount]);
  const feeAssetSymbol = _chain === "bitshares" ? "BTS" : "TEST";

  const yourShortfalls = useMemo((): Shortfall[] => {
    if (!fromAssets || !fromCount) return [];
    if (!fromBalances) return [];
    return Object.values(fromAssets)
      .map((item) => {
        const assetData = item && item.asset;
        if (!assetData) return null;
        const balance = getBalance(fromBalances, assetData.id, assetData.precision);
        const wanted = parseFloat(item.amount);
        if (Number.isFinite(wanted) && wanted > balance) {
          return { symbol: assetData.symbol, amount: item.amount, balance };
        }
        return null;
      })
      .filter(Boolean) as Shortfall[];
  }, [fromAssets, fromCount, fromBalances]);

  const theirShortfalls = useMemo((): Shortfall[] => {
    if (!toAssets || !toCount) return [];
    if (!toBalances) return [];
    return Object.values(toAssets)
      .map((item) => {
        const assetData = item && item.asset;
        if (!assetData) return null;
        const balance = getBalance(toBalances, assetData.id, assetData.precision);
        const wanted = parseFloat(item.amount);
        if (Number.isFinite(wanted) && wanted > balance) {
          return { symbol: assetData.symbol, amount: item.amount, balance };
        }
        return null;
      })
      .filter(Boolean) as Shortfall[];
  }, [toAssets, toCount, toBalances]);

  const isEscrowValid = useMemo(() => {
    if (!showEscrow) return true;
    return !!(escrowAccount && escrowAccount.id);
  }, [showEscrow, escrowAccount]);

  const escrowConflictsCounterparty = useMemo(() => {
    if (!showEscrow || !escrowAccount || !toAccount) return false;
    return escrowAccount.id === toAccount.id;
  }, [showEscrow, escrowAccount, toAccount]);

  const escrowIsSelf = useMemo(() => {
    if (!showEscrow || !escrowAccount || !usr) return false;
    return escrowAccount.id === usr.id;
  }, [showEscrow, escrowAccount, usr]);

  const canSubmit = useMemo(
    () =>
      usr &&
      toAccount &&
      fromAssets &&
      Object.keys(fromAssets).length &&
      toAssets &&
      Object.keys(toAssets).length &&
      isEscrowValid &&
      !escrowConflictsCounterparty &&
      !escrowIsSelf &&
      !duplicateAssetSymbols.length &&
      !yourShortfalls.length &&
      !theirShortfalls.length,
    [
      usr,
      toAccount,
      fromAssets,
      toAssets,
      isEscrowValid,
      escrowConflictsCounterparty,
      escrowIsSelf,
      duplicateAssetSymbols,
      yourShortfalls,
      theirShortfalls,
    ]
  );

  const disabledReasons = useMemo(() => {
    const reasons: string[] = [];
    if (!usr) reasons.push(t("Barter:errorNoUser"));
    if (!toAccount) reasons.push(t("Barter:errorNoCounterparty"));
    if (!fromCount) reasons.push(t("Barter:errorInvalidYourOffer"));
    if (!toCount) reasons.push(t("Barter:errorInvalidTheirOffer"));
    if (showEscrow && !(escrowAccount && escrowAccount.id)) {
      reasons.push(t("Barter:errorInvalidEscrow"));
    }
    if (escrowConflictsCounterparty) {
      reasons.push(t("Barter:errorEscrowIsCounterparty"));
    }
    if (escrowIsSelf) {
      reasons.push(t("Barter:errorEscrowIsYou"));
    }
    if (yourShortfalls.length || theirShortfalls.length) {
      reasons.push(t("Barter:errorInsufficientBalance"));
    }
    if (duplicateAssetSymbols.length) {
      reasons.push(
        `${t("Barter:errorSameAssetBothSides")}${
          duplicateAssetSymbols.length === 1
            ? `: ${duplicateAssetSymbols[0]}`
            : `: ${duplicateAssetSymbols.join(", ")}`
        }`
      );
    }
    return reasons;
  }, [
    usr,
    toAccount,
    fromCount,
    toCount,
    showEscrow,
    escrowAccount,
    escrowConflictsCounterparty,
    escrowIsSelf,
    yourShortfalls,
    theirShortfalls,
    duplicateAssetSymbols,
    t,
  ]);

  const proposalOperations = useMemo(() => {
    if (!canSubmit) return null;

    let ops: OperationTuple[] = [];

    if (showEscrow && (escrowPayment as number) > 0 && escrowAccount) {
      ops.push([
        operationNumbers.transfer,
        {
          fee: { amount: 0, asset_id: "1.3.0" },
          from: usr.id,
          to: escrowAccount.id,
          amount: {
            amount: Math.floor(blockchainFloat(escrowPayment as number, 5)),
            asset_id: "1.3.0",
          },
          extensions: {},
        },
      ]);
    }

    Object.values(fromAssets).forEach((item) => {
      const assetData = item.asset;
      if (!assetData) return;

      const to =
        showEscrow && sendToEscrowFirst ? escrowAccount!.id : toAccount!.id;

      ops.push([
        operationNumbers.transfer,
        {
          fee: { amount: 0, asset_id: "1.3.0" },
          from: usr.id,
          to: to,
          amount: {
            amount: Math.floor(
              blockchainFloat(item.amount as unknown as number, assetData.precision)
            ),
            asset_id: assetData.id,
          },
          extensions: {},
        },
      ]);
    });

    Object.values(toAssets).forEach((item) => {
      const assetData = item.asset;
      if (!assetData) return;

      const from = toAccount!.id;
      const receiver =
        showEscrow && !sendToEscrowFirst ? escrowAccount!.id : usr.id;

      ops.push([
        operationNumbers.transfer,
        {
          fee: { amount: 0, asset_id: "1.3.0" },
          from: from,
          to: receiver,
          amount: {
            amount: Math.floor(
              blockchainFloat(item.amount as unknown as number, assetData.precision)
            ),
            asset_id: assetData.id,
          },
          extensions: {},
        },
      ]);
    });

    if (showEscrow && !sendToEscrowFirst && escrowAccount) {
      ops.push([
        operationNumbers.transfer,
        {
          fee: { amount: 0, asset_id: "1.3.0" },
          from: escrowAccount.id,
          to: usr.id,
          amount: { amount: 1, asset_id: "1.3.0" },
          extensions: {},
        },
      ]);
    }

    const proposalExpiration = new Date();
    proposalExpiration.setDate(proposalExpiration.getDate() + 7);

    const _finalJSON = [
      {
        fee: { amount: 0, asset_id: "1.3.0" },
        fee_paying_account:
          showEscrow && sendToEscrowFirst ? escrowAccount!.id : toAccount!.id,
        expiration_time: proposalExpiration.toISOString().slice(0, 19),
        proposed_ops: ops.map((op) => ({ op: op })),
        review_period_seconds: 3600,
        extensions: {},
      },
    ];

    return _finalJSON;
  }, [
    canSubmit,
    usr,
    toAccount,
    fromAssets,
    toAssets,
    showEscrow,
    sendToEscrowFirst,
    escrowAccount,
    escrowPayment,
    assets,
  ]);

  const handleRemoveAsset = useCallback((assetId: string, party: string) => {
    if (party === "from") {
      setFromAssets((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
    } else {
      setToAssets((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
    }
  }, []);

  const handleClearParty = useCallback((party: string) => {
    if (party === "from") {
      setFromAssets({});
    } else {
      setToAssets({});
    }
  }, []);

  const handleEditOpen = useCallback(
    (assetId: string, party: string) => {
      const source = party === "from" ? fromAssets : toAssets;
      const entry = source ? source[assetId] : null;
      if (!entry || !entry.asset) return;
      setEditingAsset({ party: party as "from" | "to", id: assetId, asset: entry.asset });
      setEditAmountInput(String(entry.amount ?? ""));
      setEditAmountError("");
    },
    [fromAssets, toAssets]
  );

  const editingBalance = useMemo(() => {
    if (!editingAsset) return 0;
    const balances = editingAsset.party === "from" ? fromBalances : toBalances;
    return getBalance(balances, editingAsset.id, editingAsset.asset.precision);
  }, [editingAsset, fromBalances, toBalances]);

  const handleEditSave = useCallback(() => {
    if (!editingAsset) return;
    const precision = editingAsset.asset.precision;
    const regex = assetAmountRegex({ precision });
    if (!regex.test(editAmountInput) || !(parseFloat(editAmountInput) > 0)) {
      setEditAmountError(t("Barter:invalidAmount"));
      return;
    }
    const next = { amount: editAmountInput, asset: editingAsset.asset };
    if (editingAsset.party === "from") {
      setFromAssets((prev) => ({ ...prev, [editingAsset.id]: next }));
    } else {
      setToAssets((prev) => ({ ...prev, [editingAsset.id]: next }));
    }
    setEditingAsset(null);
    setEditAmountInput("");
    setEditAmountError("");
  }, [editingAsset, editAmountInput, t]);

  const fromRowProps = useMemo(
    () => ({ fromAssets, onRemove: handleRemoveAsset, onEdit: handleEditOpen, t }),
    [fromAssets, handleRemoveAsset, handleEditOpen, t]
  );
  const toRowProps = useMemo(
    () => ({ toAssets, onRemove: handleRemoveAsset, onEdit: handleEditOpen, t }),
    [toAssets, handleRemoveAsset, handleEditOpen, t]
  );

  const fromList = useMemo(
    () => (fromAssets ? Object.values(fromAssets) : []),
    [fromAssets]
  );
  const toList = useMemo(
    () => (toAssets ? Object.values(toAssets) : []),
    [toAssets]
  );

  const canAddFrom = !!(fromBalances && fromBalances.length);
  const canAddTo = !!(toAccount && toBalances && toBalances.length);

  // Picking an asset opens the amount dialog; saving writes the entry.
  // Symbols already offered on the opposite side are rejected (the pickers
  // exclude them, this guards any other entry path).
  const handlePickFromSymbol = useCallback(
    (symbol: string) => {
      if (toSymbols.includes(symbol)) return;
      const found = (assets || []).find((a) => a.symbol === symbol);
      if (!found) return;
      setEditingAsset({ party: "from", id: found.id, asset: found });
      setEditAmountInput("");
      setEditAmountError("");
    },
    [assets, toSymbols]
  );

  const handlePickToSymbol = useCallback(
    (symbol: string) => {
      if (fromSymbols.includes(symbol)) return;
      const found = (assets || []).find((a) => a.symbol === symbol);
      if (!found) return;
      setEditingAsset({ party: "to", id: found.id, asset: found });
      setEditAmountInput("");
      setEditAmountError("");
    },
    [assets, fromSymbols]
  );

  // ─── Step 1: Counterparty ─────────────────────────────────────────
  const CounterpartyCard = (
    <Card className="overflow-hidden border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-black/20">
      <SectionHeader
        {...({
          icon: UserPlus,
          step: 1,
          title: t("Barter:counterparty"),
          description: t("Barter:counterpartyDescription"),
        } as React.ComponentProps<typeof SectionHeader>)}
      />
      <CardContent className="p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex flex-1 items-center gap-3 min-w-0">
            <div className="flex-shrink-0">
              {toAccount ? (
                <Avatar
                  size={40}
                  name={toAccount.name}
                  extra="BarterTo"
                  expression={{ eye: "normal", mouth: "open" }}
                  colors={[
                    "#146A7C",
                    "#F0AB3D",
                    "#C271B4",
                    "#C20D90",
                    "#92A1C6",
                  ]}
                />
              ) : (
                <Av className="h-10 w-10">
                  <AvatarFallback>?</AvatarFallback>
                </Av>
              )}
            </div>
            <Input
              disabled
              placeholder={t("Barter:recipientPlaceholder")}
              value={
                toAccount ? `${toAccount.name} (${toAccount.id})` : ""
              }
              aria-label={t("Barter:counterparty")}
              className="flex-1 min-w-0 !bg-card/40 border-border text-foreground"
              readOnly
            />
          </div>
          <Dialog
            open={targetUserDialogOpen}
            onOpenChange={setTargetUserDialogOpen}
          >
            <DialogTrigger asChild>
              <Button
                variant="outline"
                className="shrink-0 border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.2)] hover:border-[hsl(var(--accent-1)/0.5)]"
              >
                {toAccount
                  ? t("Barter:changeRecipient")
                  : t("Barter:selectRecipient")}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[375px] !bg-card border border-border text-foreground/85 rounded-2xl">
              <DialogHeader>
                <DialogTitle>
                  {t("Transfer:bitsharesAccountSearch")}
                </DialogTitle>
                <DialogDescription className="text-muted-foreground">
                  {t("Transfer:searchingForAccount")}
                </DialogDescription>
              </DialogHeader>
              <AccountSearch
                chain={_chain}
                excludedUsers={usr ? [usr] : []}
                setChosenAccount={(acc) => {
                  setToAccount(acc);
                  setTargetUserDialogOpen(false);
                }}
              />
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );

  // ─── Step 2 panels ────────────────────────────────────────────────
  const yourOfferAddControl = canAddFrom ? (
    <AssetDropDown
      assetSymbol=""
      assetData={null}
      storeCallback={handlePickFromSymbol}
      otherAssets={[...new Set([...fromSymbols, ...toSymbols])]}
      marketSearch={marketSearch}
      type={null}
      chain={_chain}
      balances={fromBalances}
      initialMode="balances"
      balancesOnly
      size="small"
      autoWidth
      triggerLabel={t("Barter:addAsset")}
      triggerVariant="outline"
    />
  ) : (
    <Button
      variant="outline"
      size="sm"
      disabled
      title={t("Barter:noBalancesHint")}
      className="h-7 opacity-60"
    >
      {t("Barter:addAsset")}
    </Button>
  );

  const theirOfferAddControl = canAddTo ? (
    <AssetDropDown
      assetSymbol=""
      assetData={null}
      storeCallback={handlePickToSymbol}
      otherAssets={[...new Set([...toSymbols, ...fromSymbols])]}
      marketSearch={marketSearch}
      type={null}
      chain={_chain}
      balances={toBalances}
      initialMode="balances"
      balancesOnly
      size="small"
      autoWidth
      triggerLabel={t("Barter:addAsset")}
      triggerVariant="outline"
    />
  ) : (
    <Button
      variant="outline"
      size="sm"
      disabled
      title={
        !toAccount
          ? t("Barter:selectCounterpartyFirst")
          : t("Barter:noBalancesHint")
      }
      className="h-7 opacity-60"
    >
      {t("Barter:addAsset")}
    </Button>
  );

  const YourOfferPanel = (
    <div className="rounded-xl border border-[hsl(var(--accent-1)/0.25)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.07)] to-transparent p-4 flex flex-col min-h-[220px]">
      <div className="flex items-start justify-between gap-2 mb-3">
        <h3 className="text-base font-semibold text-foreground flex items-center gap-2 min-w-0">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))]">
            <Send className="h-3 w-3" strokeWidth={2.5} />
          </span>
          <span className="truncate">
            {t("Barter:yourOffer")} ({usr?.username || "…"})
          </span>
          {fromCount > 0 ? (
            <Badge
              variant="secondary"
              className="shrink-0 bg-[hsl(var(--accent-1)/0.15)] text-[hsl(var(--accent-1-fg))] border-[hsl(var(--accent-1)/0.3)]"
            >
              {fromCount}
            </Badge>
          ) : null}
        </h3>
        <div className="flex shrink-0 items-center gap-2">
          {fromCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleClearParty("from")}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-[hsl(var(--accent-danger-fg))]"
            >
              {t("Barter:clearAll")}
            </Button>
          ) : null}
          {yourOfferAddControl}
        </div>
      </div>
      {fromCount > 0 ? (
        <>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-2 py-1.5 bg-[hsl(var(--accent-1)/0.07)] border border-[hsl(var(--accent-1)/0.2)] mb-2 rounded-md text-xs font-semibold uppercase tracking-wider text-foreground/60">
            <div>{t("Barter:amount")}</div>
            <div>{t("Barter:asset")}</div>
            <div className="w-[72px]" />
          </div>
          <div
            className="rounded-lg border border-[hsl(var(--accent-1)/0.12)] bg-card/30 overflow-hidden"
            style={{ height: fromListHeight }}
          >
            <ListAny<BarterFromRowProps>
              height={fromListHeight}
              rowComponent={MemoBarterFromRow as unknown as RowComponent<BarterFromRowProps>}
              width="100%"
              rowCount={fromCount}
              rowHeight={OFFER_ROW_HEIGHT}
              rowProps={fromRowProps}
            />
          </div>
        </>
      ) : (
        <OfferEmptyState
          icon={PackageOpen}
          accent="1"
          title={t("Barter:noAssetsYet")}
          hint={t("Barter:yourOfferEmptyHint")}
        />
      )}
      {!canAddFrom && !fromCount ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("Barter:noBalancesHint")}
        </p>
      ) : null}
      {escrowIsSelf ? (
        <div className="mt-3 rounded-lg border border-[hsl(var(--accent-danger)/0.3)] bg-[hsl(var(--accent-danger)/0.07)] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--accent-danger-fg))]">
            <AlertTriangle className="h-3.5 w-3.5" />
            {t("Barter:useEscrow")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Barter:errorEscrowIsYou")}
          </p>
        </div>
      ) : null}
      {yourShortfalls.length > 0 ? (
        <div className="mt-3 rounded-lg border border-[hsl(var(--accent-danger)/0.3)] bg-[hsl(var(--accent-danger)/0.07)] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--accent-danger-fg))]">
            <AlertTriangle className="h-3.5 w-3.5" />
            {t("Barter:balanceWarningTitle")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Barter:yourBalanceWarning")}
          </p>
          <ul className="mt-1 space-y-0.5 text-xs font-mono text-foreground/85">
            {yourShortfalls.map((s) => (
              <li key={s.symbol}>
                {s.amount} {s.symbol} ({t("Barter:balance", { balance: s.balance, symbol: s.symbol })})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );

  const TheirOfferPanel = (
    <div className="rounded-xl border border-[hsl(var(--accent-2)/0.25)] bg-gradient-to-br from-[hsl(var(--accent-2)/0.07)] to-transparent p-4 flex flex-col min-h-[220px]">
      <div className="flex items-start justify-between gap-2 mb-3">
        <h3 className="text-base font-semibold text-foreground flex items-center gap-2 min-w-0">
          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--accent-2)/0.15)] border border-[hsl(var(--accent-2)/0.3)] text-[hsl(var(--accent-2-fg))]">
            <Send className="h-3 w-3" strokeWidth={2.5} />
          </span>
          <span className="truncate">
            {t("Barter:theirOffer", { name: toAccount?.name || "…" })}
          </span>
          {toCount > 0 ? (
            <Badge
              variant="secondary"
              className="shrink-0 bg-[hsl(var(--accent-2)/0.15)] text-[hsl(var(--accent-2-fg))] border-[hsl(var(--accent-2)/0.3)]"
            >
              {toCount}
            </Badge>
          ) : null}
        </h3>
        <div className="flex shrink-0 items-center gap-2">
          {toCount > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleClearParty("to")}
              className="h-7 px-2 text-xs text-muted-foreground hover:text-[hsl(var(--accent-danger-fg))]"
            >
              {t("Barter:clearAll")}
            </Button>
          ) : null}
          {theirOfferAddControl}
        </div>
      </div>
      {toCount > 0 ? (
        <>
          <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-2 py-1.5 mb-2 bg-[hsl(var(--accent-2)/0.07)] border border-[hsl(var(--accent-2)/0.2)] rounded-md text-xs font-semibold uppercase tracking-wider text-foreground/60">
            <div>{t("Barter:amount")}</div>
            <div>{t("Barter:asset")}</div>
            <div className="w-[72px]" />
          </div>
          <div
            className="rounded-lg border border-[hsl(var(--accent-2)/0.12)] bg-card/30 overflow-hidden"
            style={{ height: toListHeight }}
          >
            <ListAny<BarterToRowProps>
              height={toListHeight}
              rowComponent={MemoBarterToRow as unknown as RowComponent<BarterToRowProps>}
              width="100%"
              rowCount={toCount}
              rowHeight={OFFER_ROW_HEIGHT}
              rowProps={toRowProps}
            />
          </div>
        </>
      ) : (
        <OfferEmptyState
          icon={PackageOpen}
          accent="2"
          title={t("Barter:noAssetsYet")}
          hint={t("Barter:theirOfferEmptyHint", { name: toAccount?.name || "…" })}
        />
      )}
      {toAccount && !canAddTo && !toCount ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {t("Barter:noBalancesHint")}
        </p>
      ) : null}
      {theirShortfalls.length > 0 ? (
        <div className="mt-3 rounded-lg border border-[hsl(var(--accent-danger)/0.3)] bg-[hsl(var(--accent-danger)/0.07)] p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--accent-danger-fg))]">
            <AlertTriangle className="h-3.5 w-3.5" />
            {t("Barter:balanceWarningTitle")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Barter:theirBalanceWarning", { name: toAccount?.name || "…" })}
          </p>
          <ul className="mt-1 space-y-0.5 text-xs font-mono text-foreground/85">
            {theirShortfalls.map((s) => (
              <li key={s.symbol}>
                {s.amount} {s.symbol} ({t("Barter:balance", { balance: s.balance, symbol: s.symbol })})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );

  const OffersCard = (
    <Card className="overflow-hidden border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-black/20">
      <SectionHeader
        {...(({} as Partial<React.ComponentProps<typeof SectionHeader>>))}
        icon={ArrowLeftRight}
        step={2}
        title={t("Barter:offersTitle")}
        description={t("Barter:offersDescription")}
      />
      <CardContent className="p-5 sm:p-6">
        {!toAccount ? (
          <div className="rounded-xl border border-dashed border-border bg-card/30 px-4 py-8 text-center">
            <span className="mx-auto mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.12)] text-[hsl(var(--accent-1-fg))]">
              <UserPlus className="h-4 w-4" />
            </span>
            <p className="text-sm font-medium text-foreground/85">
              {t("Barter:selectCounterpartyFirst")}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground leading-relaxed">
              {t("Barter:counterpartyDescription")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            {YourOfferPanel}
            {TheirOfferPanel}
          </div>
        )}
      </CardContent>
    </Card>
  );

  // ─── Step 3: Escrow (Optional, Switch pattern like create-asset pages) ──
  const EscrowCard = (
    <Card
      className={
        "overflow-hidden border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-black/20 transition-colors " +
        (showEscrow ? "ring-1 ring-[hsl(var(--accent-1)/0.35)]" : "")
      }
    >
      <SectionHeader
        {...(({} as Partial<React.ComponentProps<typeof SectionHeader>>))}
        icon={Shield}
        step={3}
        optional
        title={t("Barter:useEscrow")}
        description={t("Barter:escrowDescription")}
        right={
          <div className="flex items-center gap-2">
            {showEscrow ? (
              <Badge className="bg-[hsl(var(--accent-1)/0.15)] text-[hsl(var(--accent-1-fg))] border-[hsl(var(--accent-1)/0.35)] hover:bg-[hsl(var(--accent-1)/0.2)]">
                {t("Barter:on")}
              </Badge>
            ) : (
              <Badge variant="outline" className="text-muted-foreground">
                {t("Barter:off")}
              </Badge>
            )}
            <Switch
              checked={showEscrow}
              onCheckedChange={setShowEscrow}
              aria-label={t("Barter:useEscrow")}
              className="shrink-0 data-[state=checked]:bg-[hsl(var(--accent-1))] data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-white/[0.12] [&>span]:bg-white"
            />
          </div>
        }
      />
      {showEscrow ? (
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="space-y-2 min-w-0">
              <Label className="text-foreground/80">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[hsl(var(--accent-1-fg))]">
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))]">
                    <Shield className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                  {t("Barter:escrowAgent")}
                </span>
              </Label>
              <div className="flex flex-col gap-3 min-[480px]:flex-row min-[480px]:items-center">
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <div className="flex-shrink-0">
                    {escrowAccount ? (
                      <Avatar
                        size={40}
                        name={escrowAccount.name}
                        extra="Escrow"
                        expression={{ eye: "normal", mouth: "open" }}
                        colors={[
                          "#F0AB3D",
                          "#C271B4",
                          "#C20D90",
                          "#92A1C6",
                          "#146A7C",
                        ]}
                      />
                    ) : (
                      <Av className="h-10 w-10">
                        <AvatarFallback>?</AvatarFallback>
                      </Av>
                    )}
                  </div>
                  <Input
                    disabled
                    placeholder={t("Barter:escrowAgentPlaceholder")}
                    value={
                      escrowAccount
                        ? `${escrowAccount.name} (${escrowAccount.id})`
                        : ""
                    }
                    aria-label={t("Barter:escrowAgent")}
                    className="flex-1 min-w-0 !bg-card/40 border-border text-foreground"
                    readOnly
                  />
                </div>
                <Dialog
                  open={escrowUserDialogOpen}
                  onOpenChange={setEscrowUserDialogOpen}
                >
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      className="shrink-0 border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.2)] hover:border-[hsl(var(--accent-1)/0.5)]"
                    >
                      {escrowAccount
                        ? t("Barter:changeAgent")
                        : t("Barter:selectAgent")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[375px] !bg-card border border-border text-foreground/85 rounded-2xl">
                    <DialogHeader>
                      <DialogTitle>
                        {t("Transfer:bitsharesAccountSearch")}
                      </DialogTitle>
                      <DialogDescription className="text-muted-foreground">
                        {t("Transfer:searchingForAccount")}
                      </DialogDescription>
                    </DialogHeader>
                    <AccountSearch
                      chain={_chain}
                      excludedUsers={
                        usr && toAccount
                          ? [usr, toAccount as unknown as { username: string; id: string }]
                          : usr
                          ? [usr]
                          : []
                      }
                      setChosenAccount={(acc) => {
                        setEscrowAccount(acc);
                        setEscrowUserDialogOpen(false);
                      }}
                    />
                  </DialogContent>
                </Dialog>
              </div>
              {escrowConflictsCounterparty ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-[hsl(var(--accent-danger-fg))]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t("Barter:errorEscrowIsCounterparty")}
                </p>
              ) : null}
              {escrowIsSelf ? (
                <p className="flex items-center gap-1.5 text-xs font-medium text-[hsl(var(--accent-danger-fg))]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  {t("Barter:errorEscrowIsYou")}
                </p>
              ) : null}
            </div>

            <div className="space-y-2 min-w-0">
              <HoverInfo
                content={t("Barter:escrowPaymentInfo")}
                header={t("Barter:escrowPayment")}
              />
              <div className="relative">
                <Input
                  id="escrow-payment"
                  type="text"
                  inputMode="decimal"
                  value={escrowPayment}
                  onChange={(e) => {
                    const input = e.target.value;
                    const regex = assetAmountRegex({ precision: 5 });
                    if (regex.test(input)) {
                      setEscrowPayment(input);
                    }
                  }}
                  aria-label={t("Barter:escrowPayment")}
                  className="!bg-card/40 border-border text-foreground font-mono tabular-nums pr-16"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md border border-border bg-card/60 px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                  {feeAssetSymbol}
                </span>
              </div>
            </div>
          </div>

          <div
            className={`rounded-xl border p-3 transition-colors ${
              sendToEscrowFirst
                ? "border-[hsl(var(--accent-1)/0.45)] bg-[hsl(var(--accent-1)/0.08)] ring-1 ring-[hsl(var(--accent-1)/0.3)]"
                : "border-[hsl(var(--accent-1)/0.2)] bg-[hsl(var(--accent-1)/0.04)]"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                {t("Barter:sendToEscrowFirst")}
                {sendToEscrowFirst ? (
                  <Badge className="bg-[hsl(var(--accent-1)/0.15)] text-[hsl(var(--accent-1-fg))] border-[hsl(var(--accent-1)/0.35)] hover:bg-[hsl(var(--accent-1)/0.2)]">
                    {t("Barter:on")}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-muted-foreground">
                    {t("Barter:off")}
                  </Badge>
                )}
              </p>
              <Switch
                checked={sendToEscrowFirst}
                onCheckedChange={setSendToEscrowFirst}
                aria-label={t("Barter:sendToEscrowFirst")}
                className="shrink-0 data-[state=checked]:bg-[hsl(var(--accent-1))] data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-white/[0.12] [&>span]:bg-white"
              />
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground leading-relaxed">
              {t("Barter:sendToEscrowFirstInfo")}
            </p>
            <div aria-live="polite" className="mt-2.5 space-y-1.5">
              <p
                className={`text-xs font-medium leading-relaxed ${
                  sendToEscrowFirst
                    ? "text-[hsl(var(--accent-1-fg))]"
                    : "text-muted-foreground"
                }`}
              >
                {sendToEscrowFirst
                  ? t("Barter:escrowFlowYouFirst", {
                      name: toAccount?.name || "…",
                    })
                  : t("Barter:escrowFlowCounterpartyFirst", {
                      name: toAccount?.name || "…",
                    })}
              </p>
              <div className="flex flex-col gap-1.5 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--accent-1)/0.2)] text-[10px] font-bold text-[hsl(var(--accent-1-fg))]">
                    1
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${
                      sendToEscrowFirst
                        ? "border-[hsl(var(--accent-1)/0.5)] bg-[hsl(var(--accent-1)/0.15)] text-foreground"
                        : "border-border bg-card/50 text-muted-foreground"
                    }`}
                  >
                    {sendToEscrowFirst
                      ? usr?.username || "…"
                      : toAccount?.name || "…"}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${
                      sendToEscrowFirst
                        ? "border-[hsl(var(--accent-1)/0.5)] bg-[hsl(var(--accent-1)/0.15)] text-foreground"
                        : "border-border bg-card/50 text-muted-foreground"
                    }`}
                  >
                    {escrowAccount?.name || t("Barter:escrowAgent")}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
                    {t("Barter:escrowFlowFirst")}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-card/60 border border-border text-[10px] font-bold text-muted-foreground">
                    2
                  </span>
                  <span className="inline-flex items-center rounded-md border border-border bg-card/50 px-2 py-0.5 text-muted-foreground">
                    {sendToEscrowFirst
                      ? toAccount?.name || "…"
                      : usr?.username || "…"}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                  <span className="inline-flex items-center rounded-md border border-border bg-card/50 px-2 py-0.5 text-muted-foreground">
                    {sendToEscrowFirst
                      ? usr?.username || "…"
                      : toAccount?.name || "…"}
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground/70">
                    {t("Barter:escrowFlowThen")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      ) : (
        <CardContent className="p-5 sm:p-6">
          <p className="text-sm text-muted-foreground leading-relaxed">
            {t("Barter:escrowOffHint")}
          </p>
        </CardContent>
      )}
    </Card>
  );

  // ─── Step 4: Review & Propose ───────────────────────────────────────
  const chipList = (items: OfferEntry[]) =>
    items.length ? (
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item.asset.id}
            className="inline-flex items-center gap-1 rounded-md border border-border bg-card/60 px-2 py-1 font-mono text-xs tabular-nums text-foreground/85"
          >
            {item.amount} {item.asset.symbol}
          </span>
        ))}
      </div>
    ) : (
      <span className="text-xs text-muted-foreground/60">—</span>
    );

  const ReviewCard = (
    <Card className="overflow-hidden border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-black/20">
      <SectionHeader
        {...(({} as Partial<React.ComponentProps<typeof SectionHeader>>))}
        icon={Zap}
        step={4}
        title={t("Barter:reviewTitle")}
        description={t("Barter:reviewDescription")}
      />
      <CardContent className="space-y-4 p-5 sm:p-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="rounded-lg border border-[hsl(var(--accent-1)/0.2)] bg-[hsl(var(--accent-1)/0.04)] p-3">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 mb-1.5">
              {t("Barter:youGive")}
            </div>
            {chipList(fromList)}
          </div>
          <div className="rounded-lg border border-[hsl(var(--accent-2)/0.2)] bg-[hsl(var(--accent-2)/0.04)] p-3">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 mb-1.5">
              {t("Barter:theyGive", { name: toAccount?.name || "…" })}
            </div>
            {chipList(toList)}
          </div>
          <div className="rounded-lg border border-border/60 bg-card/40 p-3">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 mb-1.5">
              {t("Barter:escrowSummary")}
            </div>
            <div className="text-sm text-foreground/85">
              {showEscrow && escrowAccount ? (
                <span className="font-mono text-xs">
                  {escrowAccount.name} ({escrowAccount.id})
                  {(escrowPayment as number) > 0
                    ? ` · ${escrowPayment} ${feeAssetSymbol}`
                    : ""}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  {t("Barter:noEscrow")}
                </span>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-border/60 bg-card/40 p-3">
            <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 mb-1.5">
              {t("Barter:feeSummary")}
            </div>
            <div className="font-mono text-xs tabular-nums text-foreground/85">
              {proposalFee} / {transferFee} {feeAssetSymbol}
            </div>
          </div>
        </div>

        {!canSubmit && disabledReasons.length > 0 ? (
          <div className="rounded-lg border border-[hsl(var(--accent-warning)/0.3)] bg-[hsl(var(--accent-warning)/0.07)] p-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[hsl(var(--accent-warning-fg))]">
              <AlertTriangle className="h-3.5 w-3.5" />
              {t("Barter:whatIsMissing")}
            </p>
            <ul className="mt-1.5 space-y-1 text-xs text-muted-foreground leading-relaxed list-disc list-inside">
              {disabledReasons.map((reason, i) => (
                <li key={`${reason}-${i}`}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="space-y-2">
          <button
            onClick={() => setShowDialog(true)}
            disabled={!canSubmit}
            className={`w-full h-14 rounded-2xl font-semibold transition-all flex items-center justify-center gap-2 text-base group ${
              canSubmit
                ? "text-[hsl(var(--accent-1-gradFg))] bg-gradient-to-r from-[hsl(var(--accent-1))] via-[hsl(var(--accent-2))] to-[hsl(var(--accent-1))] shadow-[0_8px_32px_-12px_rgba(16,185,129,0.7)] hover:shadow-[0_12px_40px_-12px_rgba(16,185,129,0.9)] hover:from-[hsl(var(--accent-1))] hover:via-[hsl(var(--accent-2))] hover:to-[hsl(var(--accent-1))]"
                : "text-muted-foreground bg-card/60 border border-border/40 dark:border-white/5 cursor-not-allowed"
            }`}
          >
            <Repeat
              className="h-4 w-4 group-hover:scale-110 transition-transform"
              strokeWidth={2.5}
            />
            {t("Barter:proposeTrade")}
          </button>
          {!canSubmit ? (
            <p className="text-center text-xs text-muted-foreground">
              {t("Barter:disabledHint")}
            </p>
          ) : (
            <p className="text-center text-xs text-muted-foreground">
              {t("Barter:finalSummary")}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );

  // ─── Main Render ─────────────────────────────────────────────────
  return (
    <>
      <div className="container mx-auto mt-5 mb-5">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-2xl shadow-[color:hsl(var(--accent-1)/0.2)]">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.7)] to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -left-20 h-56 w-56 rounded-full bg-[hsl(var(--accent-1)/0.1)] blur-3xl"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -right-20 h-56 w-56 rounded-full bg-[hsl(var(--accent-2)/0.1)] blur-3xl"
          />
          <div className="relative p-5 sm:p-6">
            <div className="flex items-center gap-3 mb-6">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[hsl(var(--accent-1)/0.4)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)]">
                <Handshake className="h-4.5 w-4.5" strokeWidth={2.25} />
              </span>
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">
                  {t("Barter:title")}
                </h2>
                <p className="text-xs text-muted-foreground/70 mt-0.5">
                  {t("Barter:description")}
                </p>
              </div>
            </div>

            <div className="space-y-6">
              {CounterpartyCard}
              {OffersCard}
              {EscrowCard}
              {ReviewCard}
            </div>
          </div>
        </div>
      </div>

      {editingAsset && (
        <Dialog
          open={!!editingAsset}
          onOpenChange={(open) => {
            if (!open) {
              setEditingAsset(null);
              setEditAmountInput("");
              setEditAmountError("");
            }
          }}
        >
          <DialogContent className="sm:max-w-[400px] !bg-card border border-border text-foreground/85 rounded-2xl">
            <DialogHeader>
              <DialogTitle>
                {t("Barter:editAmount", { asset: editingAsset.asset.symbol })}
              </DialogTitle>
              <DialogDescription className="text-muted-foreground">
                {t("Barter:editAmountDescription", {
                  balance: editingBalance,
                  symbol: editingAsset.asset.symbol,
                })}
              </DialogDescription>
            </DialogHeader>
            <div className="flex gap-2">
              <Input
                type="text"
                inputMode="decimal"
                value={editAmountInput}
                onChange={(e) => {
                  const input = e.target.value;
                  if (
                    assetAmountRegex({ precision: editingAsset.asset.precision }).test(
                      input
                    )
                  ) {
                    setEditAmountInput(input);
                    setEditAmountError("");
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleEditSave();
                }}
                aria-label={t("Barter:amount")}
                autoFocus
                className="!bg-card/40 border-border text-foreground font-mono tabular-nums"
              />
              <Button
                variant="outline"
                onClick={() => {
                  setEditAmountInput(String(editingBalance));
                  setEditAmountError("");
                }}
              >
                {t("Barter:useMax")}
              </Button>
            </div>
            {editAmountError ? (
              <p className="flex items-center gap-1.5 text-xs font-medium text-[hsl(var(--accent-danger-fg))]">
                <AlertTriangle className="h-3.5 w-3.5" />
                {editAmountError}
              </p>
            ) : null}
            {parseFloat(editAmountInput) > editingBalance ? (
              <p className="flex items-center gap-1.5 text-xs text-[hsl(var(--accent-warning-fg))]">
                <AlertTriangle className="h-3.5 w-3.5" />
                {t("Barter:insufficientBalance")}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setEditingAsset(null);
                  setEditAmountInput("");
                  setEditAmountError("");
                }}
              >
                {t("Barter:cancel")}
              </Button>
              <Button
                onClick={handleEditSave}
                disabled={
                  !editAmountInput || !(parseFloat(editAmountInput) > 0)
                }
              >
                {t("Barter:save")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {showDialog && canSubmit && usr && proposalOperations && (
        <DeepLinkDialog
          operationNames={["proposal_create"]}
          username={usr.username}
          usrChain={_chain}
          userID={usr.id}
          dismissCallback={() => setShowDialog(false)}
          key={`Barter_${usr.id}_${toAccount?.id || ""}`}
          headerText={t("Barter:deeplinkHeader", {
            from: usr.username,
            to: toAccount?.name,
          })}
          trxJSON={proposalOperations}
        />
      )}
    </>
  );
}
