import React, { useState, useEffect, useMemo, useCallback, memo } from "react";
import { useForm, Controller } from "react-hook-form";
import { CalendarIcon } from "@radix-ui/react-icons";
import { format } from "date-fns";
import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { List, type ListProps, type RowComponentProps } from "react-window";
// react-window v2 dropped the v1-style `height`/`width` props, but they are
// still forwarded to the root element here, so widen the prop type locally.
type LegacyListProps<RowProps extends object> = ListProps<RowProps> & {
  height?: number | string;
  width?: number | string;
};
const ListAny = List as <RowProps extends object>(
  props: LegacyListProps<RowProps>
) => React.ReactElement;
import { useStore } from "@nanostores/react";
import {
  HandCoins,
  Coins,
  Percent,
  Clock,
  CalendarDays,
  ShieldCheck,
  Users,
  Zap,
  Trash2,
  Settings,
  Info,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";
import {
  humanReadableFloat,
  blockchainFloat,
  debounce,
  copyToClipboard,
  assetAmountRegex,
} from "@/lib/common.ts";
import { evaluateTradingPair } from "@/lib/market.ts";

import { createUserBalancesStore } from "@/nanoeffects/UserBalances.ts";
import { createObjectStore } from "@/nanoeffects/Objects.ts";
import { useInitCache } from "@/nanoeffects/Init.ts";

import { $currentUser } from "@/stores/users.ts";
import { $currentNodeUrl } from "@/stores/node.ts";
import type { Account, Asset, CreditOffer } from "@/types/chain";
import type { AccountBalanceAmount } from "@/nanoeffects/UserBalances.ts";

import { Card } from "@/components/ui/card";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldContent,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { Avatar } from "./Avatar.tsx";
import { Avatar as Av, AvatarFallback } from "@/components/ui/avatar";
import DeepLinkDialog from "./common/DeepLinkDialog.tsx";

/** Compressed market-list entry (`marketData` content collection). */
interface MarketSearchAsset {
  id: string;
  s: string;
  u: string;
  p: number;
}

/** Global parameter row (`_globalParamsBTS` / `_globalParamsTEST`). */
interface GlobalParam {
  id: number;
  data?: { fee?: number; [key: string]: unknown };
}

/** Props injected by the hosting Astro page. */
interface CreditOfferEditorProps {
  _assetsBTS?: Asset[];
  _assetsTEST?: Asset[];
  _marketSearchBTS?: MarketSearchAsset[];
  _marketSearchTEST?: MarketSearchAsset[];
  _globalParamsBTS?: GlobalParam[];
  _globalParamsTEST?: GlobalParam[];
  value?: unknown;
}

/** One accepted-collateral entry (asset id, symbol and price vs the lent asset). */
interface CollateralEntry {
  id: string | null;
  symbol: string;
  price: string | number;
  precision?: number | null;
  baseAmount?: number;
  quoteAmount?: number;
}

/** One pre-approved borrower entry. */
interface AllowedAccount {
  id: string;
  name: string;
  amount?: number | string;
}

/** Collateral picked in the picker, awaiting its price. */
interface PendingCollateral {
  symbol: string;
  id: string | null;
  precision: number | null;
}

/** Values held by the react-hook-form instance. */
interface CreditOfferFormValues {
  account: string;
  lendingAmount: string;
  minimumAmount: string;
}

/** `credit_offer_create` / `credit_offer_update` operation payload. */
interface CreditOfferOperation {
  owner_account: string;
  fee_rate: number;
  max_duration_seconds: number;
  min_deal_amount: number;
  enabled: boolean;
  auto_disable_time: Date | string | undefined;
  acceptable_collateral: [
    string | null,
    { base: { asset_id: string; amount: number }; quote: { asset_id: string | null; amount: number } },
  ][];
  acceptable_borrowers: [string, number][];
  extensions: [];
  asset_type?: string;
  balance?: number;
  offer_id?: string;
  delta_amount?: { amount: number; asset_id: string };
}

type CurrentUser = ReturnType<typeof $currentUser.get>;
type AssetPickerBalances = React.ComponentProps<typeof AssetDropDown>["balances"];
type AmountInput = string | number;

/** Row props for the accepted-collateral list. */
interface CollateralRowProps {
  acceptableCollateral: CollateralEntry[];
  assets: Asset[];
  t: TFunction;
  selectedAsset?: string;
  setAcceptableCollateral: React.Dispatch<React.SetStateAction<CollateralEntry[]>>;
}

/** Row props for the pre-approved borrowers list. */
interface ApprovedRowProps {
  allowedAccounts: AllowedAccount[];
  t: TFunction;
  foundAsset?: Asset;
  setAllowedAccounts: React.Dispatch<React.SetStateAction<AllowedAccount[]>>;
}

const CreditOfferEditorCollateralRow = memo(function CreditOfferEditorCollateralRow({ index, style, acceptableCollateral, assets, t, selectedAsset, setAcceptableCollateral }: RowComponentProps<CollateralRowProps>) {
  let res = acceptableCollateral[index];
  if (!res) return null;
  const _targetAsset = assets.find((x) => x.id === res.id);
  if (!_targetAsset) return null;
  let _updatedCollateral;
  const _priceNum = Number(res.price);
  const _displayPrice =
    Number.isFinite(_priceNum) && Number.isInteger(_targetAsset.precision)
      ? _priceNum.toFixed(_targetAsset.precision)
      : res.price;
  return (<div style={{ ...style, paddingLeft: "8px", paddingRight: "8px", paddingBottom: "8px", paddingTop: "4px", overflow: "hidden" }} key={`acard-${res.id}`}><Card className="rounded-xl border border-[hsl(var(--accent-1)/0.15)] bg-card/60 py-0 gap-0 h-full overflow-hidden justify-center"><div className="p-3 flex items-center gap-3"><span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[hsl(var(--accent-1)/0.3)]"> <Coins className="h-3.5 w-3.5" strokeWidth={2.25} /></span><div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">#{index + 1}: {_targetAsset.symbol}</div><div className="text-xs text-muted-foreground">{t("CreditOfferEditor:price")} <span className="font-mono">{_displayPrice}</span> {_targetAsset.symbol} / {selectedAsset ?? ""}</div></div><Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-[hsl(var(--accent-danger-fg))] hover:bg-[hsl(var(--accent-danger)/0.1)]" onClick={(event) => { event.preventDefault(); setAcceptableCollateral(acceptableCollateral.filter((_, i) => i !== index)); }}><Trash2 className="h-4 w-4" /></Button></div></Card></div>);
}) as unknown as (
  props: RowComponentProps<CollateralRowProps>
) => React.ReactElement | null;
const CreditOfferEditorApprovedRow = memo(function CreditOfferEditorApprovedRow({ index, style, allowedAccounts, t, foundAsset, setAllowedAccounts }: RowComponentProps<ApprovedRowProps>) {
  let res = allowedAccounts[index];
  if (!res) return null;
  return (<div style={{ ...style, paddingLeft: "8px", paddingRight: "8px", paddingBottom: "8px", paddingTop: "4px", overflow: "hidden" }} key={`acard-${res.id}`}><Card className="rounded-xl border border-[hsl(var(--accent-1)/0.15)] bg-card/60 py-0 gap-0 h-full overflow-hidden justify-center"><div className="p-3 flex items-center gap-3"><Avatar size={32} name={res.name} extra="Borrower" expression={{ eye: "normal", mouth: "open" }} colors={["#92A1C6", "#146A7C", "#F0AB3D", "#C271B4", "#C20D90"]} /><div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">#{index + 1}: {res.name}</div></div><Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-[hsl(var(--accent-danger-fg))] hover:bg-[hsl(var(--accent-danger)/0.1)]" onClick={(event) => { event.preventDefault(); setAllowedAccounts(allowedAccounts.filter((_, i) => i !== index)); }}><Trash2 className="h-4 w-4" /></Button></div></Card></div>);
}) as unknown as (
  props: RowComponentProps<ApprovedRowProps>
) => React.ReactElement | null;

import AssetDropDown from "./Market/AssetDropDownCard.tsx";
import AccountSearch from "./AccountSearch.tsx";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Calendar } from "@/components/ui/calendar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";

const repaymentPeriods: Record<string, number> = {
  "1hr": 60 * 60,
  "12hr": 12 * 60 * 60,
  "24hr": 24 * 60 * 60,
  "3d": 3 * 24 * 60 * 60,
  "7d": 7 * 24 * 60 * 60,
  "30d": 30 * 24 * 60 * 60,
  "90d": 90 * 24 * 60 * 60,
  "365d": 365 * 24 * 60 * 60,
  "730d": 730 * 24 * 60 * 60,
  "1825d": 1825 * 24 * 60 * 60,
};

// @lat: [[ui-components#DeFi components]]
function chunkArray<T>(array: T[], chunkSize: number): T[][] {
  let chunks: T[][] = [];
  for (let i = 0; i < array.length; i += chunkSize) {
    chunks.push(array.slice(i, i + chunkSize));
  }
  return chunks;
}

// @lat: [[ui-components#DeFi components]]
export default function CreditOfferEditor(properties: CreditOfferEditorProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const form = useForm<CreditOfferFormValues>({
    defaultValues: {
      account: "",
    },
  });
  const currentNodeUrl = useStore($currentNodeUrl);

  const [showDialog, setShowDialog] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<string | undefined>();
  const [lendingAmount, setLendingAmount] = useState<AmountInput>("");
  const [rate, setRate] = useState<AmountInput>(0);
  const [repayPeriod, setRepayPeriod] = useState("1hr");
  const [minimumBorowAmount, setMinimumBorowAmount] = useState<AmountInput>("");

  const [prevSelectedAsset, setPrevSelectedAsset] = useState<string | undefined>();
  useEffect(() => {
    if (selectedAsset && selectedAsset !== prevSelectedAsset) {
      if (prevSelectedAsset !== undefined) {
        setLendingAmount("");
        setMinimumBorowAmount("");
        form.setValue("lendingAmount", "");
        form.setValue("minimumAmount", "");
      }
      setPrevSelectedAsset(selectedAsset);
    }
  }, [selectedAsset, prevSelectedAsset]);
  const [expiration, setExpiration] = useState<Date | string | undefined>();
  const [allowedAccounts, setAllowedAccounts] = useState<AllowedAccount[]>([]);
  const [acceptableCollateral, setAcceptableCollateral] = useState<CollateralEntry[]>([]);

  const [targetUserDialogOpen, setTargetUserDialogOpen] = useState(false);

  const [pendingCollateral, setPendingCollateral] = useState<PendingCollateral | null>(null);
  const [collateralPrice, setCollateralPrice] = useState("");
  const [collateralPriceDialogOpen, setCollateralPriceDialogOpen] =
    useState(false);

  const debouncedSetRate = useCallback(
    debounce((input: string, mcr: number) => {
      const regex = /^[0-9]*\.?[0-9]*$/;
      if (regex.test(input)) {
        if ((input as unknown as number) >= 0 && (input as unknown as number) <= 100) {
          setRate(input);
        }
      }
    }, 25),
    [],
  );

  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    // Pre-existing quirk: the server snapshot returns `true`, not a user.
    () => true as unknown as CurrentUser,
  );
  useInitCache(usr && usr.chain ? usr.chain : "bitshares", []);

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

  const globalParams = useMemo(() => {
    if (_chain && (_globalParamsBTS || _globalParamsTEST)) {
      return _chain === "bitshares" ? _globalParamsBTS : _globalParamsTEST;
    }
    return [];
  }, [_globalParamsBTS, _globalParamsTEST, _chain]);

  const [fee, setFee] = useState(0);
  useEffect(() => {
    if (globalParams && globalParams.length) {
      const foundFee = globalParams.find((x) => x.id === 0);
      const finalFee = humanReadableFloat(foundFee?.data?.fee ?? 0, 5);
      setFee(finalFee);
    }
  }, [globalParams]);

  const [balanceCounter, setBalanceCoutner] = useState(0);
  const [balances, setBalances] = useState<AccountBalanceAmount[] | undefined>();
  const assetIdSet = useMemo(() => new Set((assets || []).map((x) => x.id)), [assets]);
  useEffect(() => {
    if (!(usr && usr.id)) return;
    let cancelled = false;
    const userBalancesStore = createUserBalancesStore<AccountBalanceAmount[]>([
      usr.chain,
      usr.id,
      currentNodeUrl || "",
    ]);

    const unsub = userBalancesStore.subscribe(({data, error, loading}) => {
      if (cancelled) return;
      if (data && !error && !loading) {
        const filteredData = data.filter((balance) =>
          assetIdSet.has(balance.asset_id),
        );
        setBalances(filteredData);
      }
    });

    return () => {
      cancelled = true;
      if (typeof unsub === "function") unsub();
    };
  }, [usr, currentNodeUrl, assetIdSet, balanceCounter]);

  const [foundAsset, setFoundAsset] = useState<Asset | undefined>();
  const found = useMemo(() => {
    if (selectedAsset) {
      return assets!.filter((asset) => asset.symbol === selectedAsset);
    }
    return [];
  }, [selectedAsset, assets]);

  useEffect(() => {
    if (found && found.length) {
      setFoundAsset(found[0]);
    }
  }, [found]);

  const [foundAssetBalance, setFoundAssetBalance] = useState(0);
  useEffect(() => {
    if (foundAsset && foundAsset.id && balances && balances.length) {
      const _balance = balances.find((x) => x.asset_id === foundAsset.id);
      if (!_balance) {
        setFoundAssetBalance(0);
        return;
      }
      const readableBalance = humanReadableFloat(
        _balance.amount as unknown as number,
        foundAsset.precision,
      );
      setFoundAssetBalance(readableBalance);
    } else {
      setFoundAssetBalance(0);
    }
  }, [foundAsset, balances]);

  const handleCollateralAssetSelect = useCallback(
    (symbol: string) => {
      if (!symbol) {
        return;
      }
      if (
        acceptableCollateral.some((x) => x.symbol === symbol) ||
        (foundAsset && symbol === foundAsset.symbol)
      ) {
        return;
      }
      const marketEntry = (marketSearch || []).find((a) => a.s === symbol);
      const assetEntry = (assets || []).find((a) => a.symbol === symbol);
      setPendingCollateral({
        symbol,
        id: marketEntry ? marketEntry.id : assetEntry ? assetEntry.id : null,
        precision:
          marketEntry && Number.isInteger(marketEntry.p)
            ? marketEntry.p
            : assetEntry && Number.isInteger(assetEntry.precision)
              ? assetEntry.precision
              : null,
      });
      setCollateralPrice("");
      setCollateralPriceDialogOpen(true);
    },
    [acceptableCollateral, foundAsset, marketSearch, assets],
  );

  const isCollateralPriceValid = useMemo(() => {
    if (!pendingCollateral || !collateralPrice) {
      return false;
    }
    const precisionArg =
      pendingCollateral && Number.isInteger(pendingCollateral.precision)
        ? { precision: pendingCollateral.precision as number }
        : null;
    if (!assetAmountRegex(precisionArg).test(collateralPrice)) {
      return false;
    }
    const parsed = parseFloat(collateralPrice);
    return Number.isFinite(parsed) && parsed > 0;
  }, [pendingCollateral, collateralPrice]);

  const confirmPendingCollateral = useCallback(() => {
    if (!pendingCollateral || !pendingCollateral.symbol || !isCollateralPriceValid) {
      return;
    }
    if (
      acceptableCollateral.some((x) => x.symbol === pendingCollateral.symbol)
    ) {
      setCollateralPriceDialogOpen(false);
      setPendingCollateral(null);
      setCollateralPrice("");
      return;
    }
    setAcceptableCollateral([
      ...acceptableCollateral,
      {
        symbol: pendingCollateral.symbol,
        price: collateralPrice,
        precision: pendingCollateral.precision,
        id: pendingCollateral.id,
      },
    ]);
    setCollateralPriceDialogOpen(false);
    setPendingCollateral(null);
    setCollateralPrice("");
  }, [
    pendingCollateral,
    collateralPrice,
    isCollateralPriceValid,
    acceptableCollateral,
  ]);

  const [offerID, setOfferID] = useState<string>();
  useEffect(() => {
    async function parseUrlParams() {
      if (typeof window === "undefined" || !window.location.search) return;
      const urlSearchParams = new URLSearchParams(window.location.search);
        const params = Object.fromEntries(urlSearchParams.entries());
        const _id = params && params.id ? params.id : null;
        const _assetSymbol =
          params && (params.asset || params.symbol)
            ? params.asset || params.symbol
            : null;

        if (_id && _id.length) {
          if (!_id.includes("1.21.")) {
            if (import.meta.env?.DEV) {
              console.warn("Invalid credit offer url parameter");
            }
            return;
          }
          setOfferID(_id);
        }

        if (!_id && _assetSymbol && _assetSymbol.length) {
          setSelectedAsset(_assetSymbol.toUpperCase());
        }
    }

    parseUrlParams();
  }, []);

  const [offerOwner, setOfferOwner] = useState<string>();
  const [offerOwnerName, setOfferOwnerName] = useState<string>();
  const [identityChunks, setIdentityChunks] = useState<Record<string, number>[][]>([]);
  const [offerJSON, setOfferJSON] = useState<CreditOffer>();

  // Edit mode: the offer already holds funds, so only the _difference_
  // between the form amount and the on-chain total needs wallet balance.
  // NOTE: these must stay below the offerID/offerJSON declarations above,
  // otherwise the dep arrays read them before initialization (TDZ crash).
  const offerTotalBalance = useMemo(() => {
    if (offerID && offerJSON && foundAsset) {
      return humanReadableFloat(offerJSON.total_balance as number, foundAsset.precision);
    }
    return 0;
  }, [offerID, offerJSON, foundAsset]);

  const lendingDelta = useMemo(() => {
    if (!offerID || !offerJSON || !foundAsset) {
      return null; // create mode has no delta concept
    }
    const target = parseFloat(lendingAmount as string);
    if (!Number.isFinite(target)) {
      return null; // empty/invalid input: don't flash a bogus delta
    }
    return parseFloat(
      (target - offerTotalBalance).toFixed(foundAsset.precision),
    );
  }, [offerID, offerJSON, foundAsset, lendingAmount, offerTotalBalance]);

  const isMinimumExceedsLending = useMemo(() => {
    const lend = parseFloat(lendingAmount as string);
    const min = parseFloat(minimumBorowAmount as string);
    return Number.isFinite(lend) && Number.isFinite(min) && min > lend;
  }, [lendingAmount, minimumBorowAmount]);

  // Let the user see what they typed, then snap the minimum back down to
  // the lending amount shortly after they stop typing (debounced).
  useEffect(() => {
    if (!isMinimumExceedsLending) {
      return;
    }
    const lend = parseFloat(lendingAmount as string);
    if (!Number.isFinite(lend)) {
      return;
    }
    const timeout = setTimeout(() => {
      setMinimumBorowAmount(lendingAmount);
      form.setValue("minimumAmount", lendingAmount as string);
    }, 800);
    return () => clearTimeout(timeout);
  }, [isMinimumExceedsLending, lendingAmount, minimumBorowAmount]);
  useEffect(() => {
    let unsub: (() => void) | undefined;

    if (offerOwner && usr && usr.chain) {
      const ownerDataStore = createObjectStore<Account[]>([
        usr.chain,
        JSON.stringify([offerOwner]),
        currentNodeUrl || null as unknown as string,
      ]);
      unsub = ownerDataStore.subscribe(({data, error, loading}) => {
        if (data && !error && !loading && data[0]) {
          setOfferOwnerName(data[0].name);
        }
      });
    }

    return () => {
      if (unsub) unsub();
    };
  }, [offerOwner, usr, currentNodeUrl]);
  useEffect(() => {
    let unsub: (() => void) | undefined;

    if (offerID && usr && usr.chain) {
      const offerDataStore = createObjectStore<CreditOffer[]>([
        usr.chain,
        JSON.stringify([offerID]),
        currentNodeUrl || null as unknown as string,
      ]);
      unsub = offerDataStore.subscribe(({data, error, loading}) => {
        if (data && !error && !loading) {
          const _data = data[0];
          const _lendingAsset = assets!.find((x) => x.id === _data.asset_type);

          setOfferJSON(_data);
          setOfferOwner(_data.owner_account);
          setSelectedAsset(_lendingAsset!.symbol);
          setLendingAmount(
            humanReadableFloat(_data.total_balance as number, _lendingAsset!.precision),
          );
          setRate(_data.fee_rate ? _data.fee_rate / 10000 : 0);
          setRepayPeriod(
            Object.keys(repaymentPeriods).reduce((a, b) =>
              Math.abs(repaymentPeriods[a] - _data.max_duration_seconds) <
              Math.abs(repaymentPeriods[b] - _data.max_duration_seconds)
                ? a
                : b,
            ),
          );
          setMinimumBorowAmount(
            humanReadableFloat(_data.min_deal_amount as number, _lendingAsset!.precision),
          );
          setExpiration(_data.auto_disable_time);

          setAcceptableCollateral(
            _data.acceptable_collateral.map((x) => {
              const _collateralAsset = assets!.find(
                (y) => y.id === x[1].quote.asset_id,
              );
              const _price =
                1 /
                (humanReadableFloat(x[1].base.amount as number, _lendingAsset!.precision) /
                  humanReadableFloat(
                    x[1].quote.amount as number,
                    _collateralAsset!.precision,
                  ));

              const evaluatedTradingPair = evaluateTradingPair(
                1 / _price,
                1,
                _lendingAsset!.precision,
                1,
                _collateralAsset!.precision,
              );

              return {
                id: x[0],
                symbol: _collateralAsset!.symbol,
                price: _price,
                baseAmount: evaluatedTradingPair.base,
                quoteAmount: evaluatedTradingPair.quote,
              };
            }),
          );

          if (_data.acceptable_borrowers) {
            setIdentityChunks(
              chunkArray(
                _data.acceptable_borrowers as unknown as Record<string, number>[],
                100
              )
            );
          }
        }
      });
    }

    return () => {
      if (unsub) unsub();
    };
  }, [offerID, usr, assets]);

  const [chunkIndex, setChunkIndex] = useState(0);
  useEffect(() => {
    let cancelled = false;
    let unsub: (() => void) | undefined;

    if (
      identityChunks &&
      usr &&
      usr.chain &&
      chunkIndex < identityChunks.length
    ) {
      const _identityBatch = identityChunks[chunkIndex];
      const _batchIDs = _identityBatch.flatMap(Object.keys);

      const usernameDataStore = createObjectStore<Account[]>([
        usr.chain,
        JSON.stringify(_batchIDs),
        currentNodeUrl || "",
      ]);
      // Pre-existing bug: `data` is an array, so `data.error`/`data.loading`
      // are always undefined; the intersection documents the legacy check.
      unsub = usernameDataStore.subscribe(
        ({ data }: { data?: Account[] & { error?: unknown; loading?: unknown } }) => {
        if (cancelled) return;
        if (data && !data.error && !data.loading) {
          const mapped = data.map((x, i) => ({
            name: x.name,
            id: x.id,
            amount: humanReadableFloat(
              _identityBatch[i].amount,
              foundAsset!.precision,
            ),
          }));
          setAllowedAccounts((prev) => [...(prev || []), ...mapped]);
          setChunkIndex((prevIndex) => prevIndex + 1);
        } else if (data && data.error) {
          // advance so a failed chunk can't wedge the loader in a resub loop
          setChunkIndex((prevIndex) => prevIndex + 1);
        }
      });
    }

    return () => {
      cancelled = true;
      if (unsub) unsub();
    };
  }, [identityChunks, chunkIndex, usr, currentNodeUrl, foundAsset]);

  const [transactionJSON, setTransactionJSON] = useState<CreditOfferOperation[]>();
  useEffect(() => {
    if (!foundAsset || !usr || !usr.id) {
      return;
    }
    const _operation: CreditOfferOperation = {
      owner_account: usr.id,
      fee_rate: parseInt(String((rate as number) * 10000)),
      max_duration_seconds: repaymentPeriods[repayPeriod],
      min_deal_amount: blockchainFloat(
        minimumBorowAmount as number,
        foundAsset.precision,
      ),
      enabled: true,
      auto_disable_time: expiration,
      acceptable_collateral: acceptableCollateral.map((x) => {
        let evaluatedTradingPair;
        if (x && (!x.baseAmount || !x.quoteAmount)) {
          evaluatedTradingPair = evaluateTradingPair(
            1 / (x.price as number),
            1,
            foundAsset.precision,
            1,
            x.precision as number,
          );
        }

        return [
          x.id,
          {
            base: {
              asset_id: foundAsset.id,
              amount: evaluatedTradingPair
                ? evaluatedTradingPair.base
                : x.baseAmount as number,
            },
            quote: {
              asset_id: x.id,
              amount: evaluatedTradingPair
                ? evaluatedTradingPair.quote
                : x.quoteAmount as number,
            },
          },
        ];
      }),
      acceptable_borrowers: allowedAccounts.map((x) => {
        return [x.id, blockchainFloat(x.amount as number, foundAsset.precision)];
      }),
      extensions: [],
    };

    const _lendingAmount = blockchainFloat(lendingAmount as number, foundAsset.precision);

    if (!offerID) {
      _operation["asset_type"] = foundAsset.id;
      _operation["balance"] = _lendingAmount;
      setTransactionJSON([_operation]);
      return;
    }

    _operation["offer_id"] = offerID;
    if (_lendingAmount !== offerJSON!.total_balance) {
      const absDiff = Math.abs(_lendingAmount - (offerJSON!.total_balance as number));
      _operation["delta_amount"] = {
        amount: _lendingAmount > (offerJSON!.total_balance as number) ? absDiff : -absDiff,
        asset_id: foundAsset.id,
      };
    }

    setTransactionJSON([_operation]);
  }, [
    usr,
    rate,
    repayPeriod,
    minimumBorowAmount,
    foundAsset,
    expiration,
    acceptableCollateral,
    allowedAccounts,
    lendingAmount,
    offerID,
    offerJSON,
  ]);

  const collateralRowProps = useMemo(() => ({ acceptableCollateral, assets, t, selectedAsset, setAcceptableCollateral }) as CollateralRowProps, [acceptableCollateral, assets, t, selectedAsset, setAcceptableCollateral]);
  const approvedRowProps = useMemo(() => ({ allowedAccounts, t, foundAsset, setAllowedAccounts }), [allowedAccounts, t, foundAsset, setAllowedAccounts]);
  return (
    <div className="container mx-auto mt-5 mb-5 max-w-4xl">
      <Card className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-2xl shadow-[color:hsl(var(--accent-1)/0.2)]">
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
          className="pointer-events-none absolute -bottom-20 -right-20 h-56 w-56 rounded-full bg-[hsl(var(--accent-1)/0.1)] blur-3xl"
        />

        <div className="relative p-5 sm:p-6">
          <div className="flex items-center gap-3 mb-5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[hsl(var(--accent-1)/0.4)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)]">
              <Coins className="h-4.5 w-4.5" strokeWidth={2.25} />
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">
                {!offerOwner
                  ? t("CreditOfferEditor:creatingNewOffer")
                  : t("CreditOfferEditor:editingExistingOffer")}
              </h2>
              <p className="text-xs text-muted-foreground/70 mt-0.5">
                {!offerOwner
                  ? t("CreditOfferEditor:creatingNewOfferDescription")
                  : t("CreditOfferEditor:editingExistingOfferDescription")}
              </p>
            </div>
          </div>

          <form
            onSubmit={form.handleSubmit(() => {
              if (isMinimumExceedsLending) {
                return;
              }
              setShowDialog(true);
            })}
          >
            <FieldGroup>
              {offerID ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div className="rounded-xl border border-border/60 bg-card/40 p-4">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 mb-2">
                      {t("CreditOfferEditor:offerOwner")}
                    </div>
                    <div className="flex items-center gap-2">
                      <Avatar
                        size={32}
                        name={offerOwnerName ?? offerOwner}
                        extra="Owner"
                        expression={{ eye: "normal", mouth: "open" }}
                        colors={["#92A1C6", "#146A7C", "#F0AB3D", "#C271B4", "#C20D90"]}
                      />
                      <Input
                        id={`offerOwner-${offerID ?? "new"}`}
                        disabled
                        readOnly
                        value={
                          offerOwner
                            ? offerOwnerName
                              ? `${offerOwnerName} (${offerOwner})`
                              : offerOwner
                            : ""
                        }
                        placeholder={offerOwner ?? "1.2.x"}
                        className="bg-card/60"
                      />
                    </div>
                  </div>
                  <div className="rounded-xl border border-border/60 bg-card/40 p-4">
                    <div className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70 mb-2">
                      {t("CreditOfferEditor:existingID")}
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        id={`offerId-${offerID ?? "new"}`}
                        disabled
                        placeholder={offerID}
                        className="bg-card/60"
                      />
                      <Dialog>
                        <DialogTrigger asChild>
                          <Button variant="outline" size="sm" className="border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)]">
                            JSON
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-[550px] !bg-card border border-border">
                          <DialogHeader>
                            <DialogTitle>
                              {t("CreditOfferEditor:existingCreditOfferJSON")}
                            </DialogTitle>
                            <DialogDescription className="text-muted-foreground">
                              {t("CreditOfferEditor:currentBlockchainData")}
                            </DialogDescription>
                          </DialogHeader>
                          <ScrollArea className="h-72 rounded-md border border-border bg-card/60">
                            <pre className="text-xs text-foreground/80 p-3">
                              {JSON.stringify(offerJSON, null, 2)}
                            </pre>
                          </ScrollArea>
                          <Button
                            variant="outline"
                            className="border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)]"
                            onClick={() => {
                              copyToClipboard(
                                JSON.stringify(offerJSON, null, 4),
                              );
                            }}
                          >
                            {t("DeepLinkDialog:tabsContent.copyOperationJSON")}
                          </Button>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent p-4 mb-4">
                <div className="flex items-center gap-2 mb-3">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                    <Coins className="h-3 w-3" strokeWidth={2.5} />
                  </span>
                  <span className="text-[11px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.9)] text-[hsl(var(--accent-1-fg))]">
                    {t("CreditOfferEditor:assetToLend")}
                  </span>
                </div>
                <div className="grid grid-cols-8 gap-2">
                  <div className="col-span-1 flex items-center justify-center">
                    {!selectedAsset || !foundAsset ? (
                      <Av>
                        <AvatarFallback className="bg-card/80 text-muted-foreground text-xs">?</AvatarFallback>
                      </Av>
                    ) : null}
                    {foundAsset ? (
                      <Av>
                        <AvatarFallback className="bg-card/80 text-foreground/70 text-xs">
                          {foundAsset.bitasset_data_id ? "MPA" : "UIA"}
                        </AvatarFallback>
                      </Av>
                    ) : null}
                  </div>
                  <div className="col-span-7 md:col-span-5">
                    {!selectedAsset || !foundAsset ? (
                      <Input
                        id={`targetAsset-${offerID ?? "new"}`}
                        disabled
                        placeholder="Bitshares asset (1.3.x)"
                        className="bg-card/40 border-border text-foreground placeholder:text-muted-foreground/60 mb-1 mt-1"
                      />
                    ) : (
                      <Input
                        id={`targetAsset-${offerID ?? "new"}`}
                        disabled
                        placeholder={`${foundAsset.symbol} (${foundAsset.id})`}
                        className="bg-card/40 border-border text-foreground placeholder:text-muted-foreground/60 mb-1 mt-1"
                      />
                    )}
                  </div>
                  {!offerID ? (
                    <div className="col-span-2 mt-1 ml-3">
                      <AssetDropDown
                        assetSymbol={selectedAsset ?? ""}
                        assetData={null}
                        storeCallback={setSelectedAsset}
                        otherAsset={null}
                        marketSearch={marketSearch}
                        type={null}
                        chain={usr.chain}
                        balances={balances as unknown as AssetPickerBalances}
                        initialMode="balances"
                        balancesOnly
                        triggerVariant="outline"
                        triggerClassName="w-auto border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)] hover:text-[hsl(var(--accent-1-fg))] hover:border-[hsl(var(--accent-1)/0.5)]"
                      />
                    </div>
                  ) : null}
                </div>
                {foundAsset &&
                  balances &&
                  !balances.map((x) => x.asset_id).includes(foundAsset.id) && (
                    <p className="text-xs text-[hsl(var(--accent-danger-fg))] mt-2">
                      {t("Transfer:noAssetInAccount", { username: usr.username })}
                    </p>
                  )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                        <HandCoins className="h-3 w-3" strokeWidth={2.5} />
                      </span>
                      <span className="text-[11px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.9)] text-[hsl(var(--accent-1-fg))]">
                        {t("CreditOfferEditor:amountToLend")}
                      </span>
                    </div>
                    {foundAsset ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          event!.preventDefault();
                          if (lendingDelta !== null && foundAsset) {
                            // Edit mode: max out at current offer total + wallet balance
                            const maxTopUp = parseFloat(
                              (
                                offerTotalBalance + (foundAssetBalance || 0)
                              ).toFixed(foundAsset.precision),
                            );
                            setLendingAmount(maxTopUp);
                            form.setValue("lendingAmount", maxTopUp as unknown as string);
                            return;
                          }
                          setLendingAmount(foundAssetBalance);
                          form.setValue("lendingAmount", foundAssetBalance as unknown as string);
                        }}
                        className="border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] text-[10px] font-semibold uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.2)] hover:border-[hsl(var(--accent-1)/0.5)]"
                      >
                        {t("LimitOrderCard:useBalance")}
                      </Button>
                    ) : null}
                  </div>
                  <Controller
                    name="lendingAmount"
                    control={form.control}
                    render={({ field }) => (
                      <Input
                        id={`lendingAmount-${offerID ?? "new"}`}
                        value={lendingAmount || ""}
                        placeholder={!foundAsset ? "0" : String(lendingAmount)}
                        disabled={!foundAsset}
                        className="bg-card/60 text-lg font-semibold"
                        onChange={(event) => {
                          const input = event.target.value;
                          const inputDecimals = !foundAsset
                            ? 2
                            : foundAsset.precision;
                          let regex = new RegExp(
                            `^[0-9]*\\.?[0-9]{0,${inputDecimals}}$`,
                          );
                          if (regex.test(input)) {
                            setLendingAmount(input);
                            field.onChange(input);
                          }
                        }}
                      />
                    )}
                  />
                  {offerID && lendingDelta !== null && foundAsset ? (
                    <p className="text-xs text-muted-foreground mt-2">
                      Delta:{" "}
                      {lendingDelta > 0 ? `+${lendingDelta}` : `${lendingDelta}`}{" "}
                      {foundAsset.symbol}
                    </p>
                  ) : null}
                  {(lendingDelta !== null
                    ? lendingDelta > 0 &&
                      lendingDelta > (foundAssetBalance || 0)
                    : (!foundAssetBalance && (lendingAmount as number) > 0) ||
                      (foundAssetBalance &&
                        foundAssetBalance < (lendingAmount as number)))
                      ? <p className="text-xs text-[hsl(var(--accent-danger-fg))] mt-2">
                          {t("Common:insufficient_funds")}
                        </p>
                      : null
                  }
                </div>

                <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                      <Percent className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    <span className="text-[11px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.9)] text-[hsl(var(--accent-1-fg))]">
                      {t("CreditOfferEditor:lendingRate")}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="flex-1">
                      <Input
                        value={`${rate} %`}
                        placeholder={`${rate} %`}
                        disabled
                        className="bg-card/60 text-lg font-semibold dark:text-[hsl(var(--accent-1-fg))]"
                      />
                    </div>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" className="border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)]">
                          {t("CreditOfferEditor:editLendingRate")}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent>
                        <Label>{t("CreditOfferEditor:newLendingRate")}</Label>{" "}
                        <Input
                          placeholder={String(rate)}
                          className="mb-2 mt-1"
                          onChange={(event) => {
                            const input = event.target.value;
                            const regex = /^[0-9]*\.?[0-9]{0,2}$/;
                            if (input && input.length && regex.test(input)) {
                              if ((input as unknown as number) >= 0.01 && (input as unknown as number) <= 100) {
                                setRate(input);
                              } else if ((input as unknown as number) > 100) {
                                setRate(100);
                              } else if ((input as unknown as number) < 0.01) {
                                setRate(0.01);
                              }
                            }
                          }}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  <Slider
                    className="mt-3"
                    key={`Slider${rate}`}
                    defaultValue={[rate as number]}
                    max={100}
                    min={1}
                    step={0.01}
                    onValueChange={(value) => {
                      debouncedSetRate(value[0] as unknown as string);
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                <div className="rounded-xl border border-border/60 bg-card/40 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Clock className="h-3.5 w-3.5 dark:text-[hsl(var(--accent-1-fg)/0.7)] text-[hsl(var(--accent-1-fg)/0.8)]" />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                      {t("CreditOfferEditor:repaymentPeriod")}
                    </span>
                  </div>
                  <Select
                    onValueChange={(selection) => {
                      setRepayPeriod(selection);
                    }}
                  >
                    <SelectTrigger className="w-full bg-card/60">
                      <SelectValue
                        placeholder={t("CreditOfferEditor:placeholder1hr")}
                      />
                    </SelectTrigger>
                    <SelectContent className="bg-card">
                      <SelectItem value="12hr">
                        {t("CreditOfferEditor:12hours")}
                      </SelectItem>
                      <SelectItem value="24hr">
                        {t("CreditOfferEditor:24hours")}
                      </SelectItem>
                      <SelectItem value="3d">
                        {t("CreditOfferEditor:3days")}
                      </SelectItem>
                      <SelectItem value="7d">
                        {t("CreditOfferEditor:7days")}
                      </SelectItem>
                      <SelectItem value="30d">
                        {t("CreditOfferEditor:30days")}
                      </SelectItem>
                      <SelectItem value="90d">
                        {t("CreditOfferEditor:90days")}
                      </SelectItem>
                      <SelectItem value="365d">
                        {t("CreditOfferEditor:365days")}
                      </SelectItem>
                      <SelectItem value="730d">
                        {t("CreditOfferEditor:730days")}
                      </SelectItem>
                      <SelectItem value="1825d">
                        {t("CreditOfferEditor:1825days")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground mt-2">
                    {t("CreditOfferEditor:maximumDuration")}
                  </p>
                </div>

                <div className="rounded-xl border border-border/60 bg-card/40 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Info className="h-3.5 w-3.5 dark:text-[hsl(var(--accent-1-fg)/0.7)] text-[hsl(var(--accent-1-fg)/0.8)]" />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                      {t("CreditOfferEditor:minimumAmount")}
                    </span>
                  </div>
                  <Input
                    id={`minimumAmount-${offerID ?? "new"}`}
                    value={minimumBorowAmount || ""}
                    placeholder={!foundAsset ? "0" : String(minimumBorowAmount)}
                    disabled={!foundAsset}
                    className="bg-card/60"
                    onKeyPress={(event) => {
                      if (
                        event.key === "." &&
                        (event.target as HTMLInputElement).value.includes(".")
                      ) {
                        event.preventDefault();
                      }
                      const regex = assetAmountRegex(foundAsset);
                      if (!regex.test(event.key)) {
                        event.preventDefault();
                      }
                    }}
                    onChange={(event) => {
                      const input = event.target.value;
                      const regex = assetAmountRegex(foundAsset);
                      if (!regex.test(input)) {
                        return;
                      }
                      if (input !== "" && !(parseFloat(input) > 0)) {
                        return;
                      }
                      // Allow temporarily exceeding the lending amount so the
                      // last typed digit registers; the snap-back effect above
                      // clamps it back down shortly after typing stops.
                      setMinimumBorowAmount(input);
                      form.setValue("minimumAmount", input);
                    }}
                  />
                  {isMinimumExceedsLending ? (
                    <p className="text-xs text-[hsl(var(--accent-danger-fg))] mt-2">
                      {t("CreditOfferEditor:minimumExceedsLending", {
                        defaultValue:
                          "Minimum amount cannot exceed the amount to lend.",
                      })}
                    </p>
                  ) : null}
                  <p className="text-[10px] text-muted-foreground mt-2">
                    {t("CreditOfferEditor:minimumBorrowableAmount")}
                  </p>
                </div>

                <div className="rounded-xl border border-border/60 bg-card/40 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <CalendarDays className="h-3.5 w-3.5 dark:text-[hsl(var(--accent-1-fg)/0.7)] text-[hsl(var(--accent-1-fg)/0.8)]" />
                    <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                      {t("CreditOfferEditor:expirationDate")}
                    </span>
                  </div>
                  <Dialog>
                    <DialogTrigger asChild>
                      <Button
                        variant={"outline"}
                        className={cn(
                          "w-full justify-start text-left font-normal bg-card/60",
                          !expiration && "text-muted-foreground",
                        )}
                      >
                        <CalendarIcon className="mr-2 h-4 w-4" />
                        {expiration ? (
                          format(expiration, "PPP")
                        ) : (
                          <span>
                            {t("LimitOrderCard:expiry.pickDate")}
                          </span>
                        )}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[350px] bg-card border border-border rounded-2xl p-0">
                      <Calendar
                        mode="single"
                        selected={expiration as Date | undefined}
                        onSelect={(e) => {
                          const parsedDate = new Date(e as Date);
                          const now = new Date();
                          if (parsedDate < now) {
                            setExpiration(
                              new Date(
                                Date.now() + 1 * 24 * 60 * 60 * 1000,
                              ),
                            );
                            return;
                          }
                          setExpiration(e);
                        }}
                        initialFocus
                      />
                    </DialogContent>
                  </Dialog>
                  <p className="text-[10px] text-muted-foreground mt-2">
                    {t("CreditOfferEditor:creditOfferEnds")}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                      <ShieldCheck className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    <span className="text-[11px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.9)] text-[hsl(var(--accent-1-fg))]">
                      {t("CreditOfferEditor:acceptedCollateral")}
                    </span>
                  </div>
                  <AssetDropDown
                    assetSymbol=""
                    storeCallback={handleCollateralAssetSelect}
                    otherAsset={
                      foundAsset && foundAsset.symbol ? foundAsset.symbol : ""
                    }
                    otherAssets={acceptableCollateral.map((x) => x.symbol)}
                    marketSearch={marketSearch}
                    chain={usr && usr.chain ? usr.chain : "bitshares"}
                    balances={balances as unknown as AssetPickerBalances}
                    triggerLabel={`+ ${t("AssetDropDownCard:addCollateral").replace(/^➕\s*/, "")}`}
                    triggerVariant="outline"
                    triggerClassName="w-auto border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)] hover:text-[hsl(var(--accent-1-fg))] hover:border-[hsl(var(--accent-1)/0.5)]"
                    autoWidth
                  />
                  <Dialog
                    open={collateralPriceDialogOpen}
                    onOpenChange={(open) => {
                      setCollateralPriceDialogOpen(open);
                      if (!open) {
                        setPendingCollateral(null);
                        setCollateralPrice("");
                      }
                    }}
                  >
                    <DialogContent className="sm:max-w-[425px] !bg-card border border-border">
                      <DialogHeader>
                        <DialogTitle>
                          {t("CreditOfferEditor:collateralPriceTitle", {
                            defaultValue: "Set collateral price",
                          })}
                        </DialogTitle>
                        <DialogDescription className="text-muted-foreground">
                          {pendingCollateral && pendingCollateral.symbol
                            ? t("CreditOfferEditor:collateralPriceDescription", {
                                symbol: pendingCollateral.symbol,
                                lendingAsset:
                                  foundAsset && foundAsset.symbol
                                    ? foundAsset.symbol
                                    : "",
                                defaultValue: `Provide the price for ${pendingCollateral.symbol}${foundAsset && foundAsset.symbol ? ` in ${foundAsset.symbol}` : ""}`,
                              })
                            : t("CreditOfferEditor:collateralPriceDescriptionFallback", {
                                defaultValue:
                                  "Provide the price for the selected collateral asset",
                              })}
                        </DialogDescription>
                      </DialogHeader>
                      <div className="grid gap-4 py-2">
                        <div className="grid gap-2">
                          <Label htmlFor="collateralPrice">
                            {pendingCollateral && pendingCollateral.symbol
                              ? t("CreditOfferEditor:collateralPriceLabel", {
                                  symbol: pendingCollateral.symbol,
                                  lendingAsset:
                                    foundAsset && foundAsset.symbol
                                      ? foundAsset.symbol
                                      : "",
                                  defaultValue: `Price (${pendingCollateral.symbol}${foundAsset && foundAsset.symbol ? ` / ${foundAsset.symbol}` : ""})`,
                                })
                              : t("CreditOfferEditor:collateralPriceLabelFallback", {
                                  defaultValue: "Price",
                                })}
                          </Label>
                          <Input
                            id="collateralPrice"
                            value={collateralPrice}
                            placeholder={t(
                              "CreditOfferEditor:collateralPricePlaceholder",
                              { defaultValue: "0.0" },
                            )}
                            onKeyPress={(event) => {
                              if (
                                event.key === "." &&
                                (event.target as HTMLInputElement).value.includes(".")
                              ) {
                                event.preventDefault();
                              }
                              const precisionArg =
                                pendingCollateral &&
                                Number.isInteger(pendingCollateral.precision)
                                  ? { precision: pendingCollateral.precision as number }
                                  : null;
                              const regex = assetAmountRegex(precisionArg);
                              if (!regex.test(event.key)) {
                                event.preventDefault();
                              }
                            }}
                            onChange={(event) => {
                              const input = event.target.value;
                              const precisionArg =
                                pendingCollateral &&
                                Number.isInteger(pendingCollateral.precision)
                                  ? { precision: pendingCollateral.precision as number }
                                  : null;
                              const regex = assetAmountRegex(precisionArg);
                              if (!regex.test(input)) {
                                return;
                              }
                              setCollateralPrice(input);
                            }}
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            setCollateralPriceDialogOpen(false);
                            setPendingCollateral(null);
                            setCollateralPrice("");
                          }}
                        >
                          {t("CreditOfferEditor:cancel", { defaultValue: "Cancel" })}
                        </Button>
                        <Button
                          type="button"
                          disabled={!isCollateralPriceValid}
                          onClick={confirmPendingCollateral}
                        >
                          {t("AssetDropDownCard:addAsset", {
                            defaultValue: "Add asset",
                          })}
                        </Button>
                      </div>
                    </DialogContent>
                  </Dialog>
                </div>
                <div className="rounded-lg border border-border/60 bg-card/40">
                  <div className="w-full overflow-hidden">
                    {acceptableCollateral.length > 0 ? (
                      <ListAny
                        rowComponent={CreditOfferEditorCollateralRow}
                        rowCount={acceptableCollateral.length}
                        rowHeight={76}
                        rowProps={collateralRowProps}
                        style={{ height: Math.min(380, acceptableCollateral.length * 76), width: "100%" }} />
                    ) : (
                      <div className="text-center py-8 text-muted-foreground text-sm">
                        {t("CreditOfferEditor:noCollateral")}
                      </div>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  {t("CreditOfferEditor:acceptedCollateralDescription")}
                </p>
              </div>

              <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.06)] to-transparent p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                      <Users className="h-3 w-3" strokeWidth={2.5} />
                    </span>
                    <span className="text-[11px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.9)] text-[hsl(var(--accent-1-fg))]">
                      {t("CreditOfferEditor:preApprovedUsers")}
                    </span>
                  </div>
                  <Dialog
                    open={targetUserDialogOpen}
                    onOpenChange={(open) => {
                      setTargetUserDialogOpen(open);
                    }}
                  >
                    <DialogTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)]"
                      >
                        + {t("CreditOfferEditor:addUser")}
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="sm:max-w-[375px] !bg-card border border-border">
                      <DialogHeader>
                        <DialogTitle>
                          {!usr || !usr.chain
                            ? t("Transfer:bitsharesAccountSearch")
                            : null}
                          {usr && usr.chain === "bitshares"
                            ? t("Transfer:bitsharesAccountSearchBTS")
                            : null}
                          {usr && usr.chain !== "bitshares"
                            ? t("Transfer:bitsharesAccountSearchTEST")
                            : null}
                        </DialogTitle>
                        <DialogDescription className="text-muted-foreground">
                          {t("Transfer:searchingForAccount")}
                        </DialogDescription>
                      </DialogHeader>
                      <AccountSearch
                        chain={usr && usr.chain ? usr.chain : "bitshares"}
                        excludedUsers={
                          usr && usr.username && usr.username.length
                            ? [usr]
                            : []
                        }
                        setChosenAccount={(_account: { name: string; id: string; amount?: number | string }) => {
                          if (
                            _account &&
                            !allowedAccounts.find(
                              (_usr) => _usr.id === _account.id,
                            )
                          ) {
                            _account.amount = minimumBorowAmount ?? 1;
                            setAllowedAccounts(
                              allowedAccounts && allowedAccounts.length
                                ? [...allowedAccounts, _account]
                                : [_account],
                            );
                          }
                          setTargetUserDialogOpen(false);
                        }}
                      />
                    </DialogContent>
                  </Dialog>
                </div>
                <div className="rounded-lg border border-border/60 bg-card/40">
                  <div className="w-full overflow-hidden">
                    {allowedAccounts.length > 0 ? (
                      <ListAny
                        rowComponent={CreditOfferEditorApprovedRow}
                        rowCount={allowedAccounts.length}
                        rowHeight={76}
                        rowProps={approvedRowProps}
                       style={{ height: Math.min(380, allowedAccounts.length * 76), width: "100%" }} />
                    ) : (
                        <div className="text-center py-8 text-muted-foreground text-sm">
                          {t("CreditOfferEditor:noPreApprovedBorrowers")}
                        </div>
                    )}
                  </div>
                </div>
                <p className="text-[10px] text-muted-foreground mt-2">
                  {t("CreditOfferEditor:limitBorrowers")}
                </p>
              </div>

              <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-[hsl(var(--accent-1)/0.05)] px-4 py-2.5 mb-4">
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <Zap className="h-3.5 w-3.5 shrink-0 dark:text-[hsl(var(--accent-1-fg)/0.8)] text-[hsl(var(--accent-1-fg))]" />
                    <span className="truncate text-[10px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.8)] text-[hsl(var(--accent-1-fg))]">
                      {t("CreditOfferEditor:networkFee")}
                    </span>
                  </span>
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={usr.id === usr.referrer ? t("LimitOrderCard:fee.ltmRebate", { rebate: 0.8 * fee }) : undefined}
                          className="ml-auto shrink-0 whitespace-nowrap text-right font-mono text-sm tabular-nums dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] cursor-default"
                        >
                          {fee ? fee.toFixed(5) : "0.00000"}
                          <span className="text-muted-foreground"> BTS</span>
                        </button>
                      </TooltipTrigger>
                      {usr.id === usr.referrer ? (
                        <TooltipContent side="top" className="max-w-[240px]">
                          {t("LimitOrderCard:fee.ltmRebate", { rebate: 0.8 * fee })}
                        </TooltipContent>
                      ) : null}
                    </Tooltip>
                  </TooltipProvider>
                </div>
              </div>

              <Button
                type="submit"
                disabled={isMinimumExceedsLending}
                className="w-full h-14 rounded-2xl font-semibold text-[hsl(var(--accent-1-gradFg))] bg-gradient-to-r from-[hsl(var(--accent-1))] via-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] hover:from-[hsl(var(--accent-1))] hover:via-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] shadow-[0_8px_30px_-4px_rgba(139,92,246,0.6)] hover:shadow-[0_12px_40px_-4px_rgba(139,92,246,0.8)] active:scale-[0.99] transition-all flex items-center justify-center gap-2 text-base"
              >
              <HandCoins className="h-4.5 w-4.5" strokeWidth={2.25} />
                {t("CreditOfferEditor:submit")}
              </Button>
            </FieldGroup>
          </form>
        </div>
      </Card>

      {transactionJSON && showDialog ? (
        <DeepLinkDialog
          trxJSON={transactionJSON ?? []}
          operationNames={[
            !offerID ? "credit_offer_create" : "credit_offer_update",
          ]}
          username={usr.username}
          usrChain={usr.chain}
          userID={usr.id}
          dismissCallback={setShowDialog}
          headerText={
            !offerID
              ? t("CreditOfferEditor:creatingCreditOffer", {
                  lendingAmount,
                  symbol: foundAsset!.symbol,
                })
              : t("CreditOfferEditor:updatingCreditOffer", { offerID })
          }
        />
      ) : null}

      <Card className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-2xl shadow-[color:hsl(var(--accent-danger)/0.1)] mt-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-danger)/0.4)] to-transparent"
        />
        <div className="relative p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-3">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-[hsl(var(--accent-danger)/0.15)] border border-[hsl(var(--accent-danger)/0.3)] text-[hsl(var(--accent-danger-fg))]">
              <Info className="h-3 w-3" strokeWidth={2.5} />
            </span>
            <h3 className="text-sm font-semibold text-foreground">
              {t("CreditOfferEditor:risksTitle")}
            </h3>
          </div>
          <p className="text-sm text-muted-foreground mb-3">
            {t("CreditOfferEditor:risksDescription")}
          </p>
          <ul className="space-y-2">
            <li className="text-sm text-muted-foreground">
              {t("CreditOfferEditor:risksPoint1")}
            </li>
            <li className="text-sm text-muted-foreground">
              {t("CreditOfferEditor:risksPoint2")}
            </li>
            <li className="text-sm text-muted-foreground">
              {t("CreditOfferEditor:risksPoint3")}
            </li>
            <li className="text-sm text-muted-foreground">
              {t("CreditOfferEditor:risksPoint4")}
            </li>
            <li className="text-sm text-muted-foreground">
              {t("CreditOfferEditor:risksPoint5")}
            </li>
            <li className="text-sm text-muted-foreground">
              {t("CreditOfferEditor:risksPoint6")}
            </li>
          </ul>
        </div>
      </Card>
    </div>
  );
}
