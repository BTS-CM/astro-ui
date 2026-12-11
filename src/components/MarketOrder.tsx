import React, {
  lazy,
  Suspense,
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
  useCallback,
} from "react";
import { useForm, Controller } from "react-hook-form";
import {
  CalendarIcon,
  LockOpen2Icon,
  LockClosedIcon,
} from "@radix-ui/react-icons";
import { format } from "date-fns";
import { useStore } from "@nanostores/react";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";
import { cn } from "@/lib/utils";
import {
  Check,
  Zap,
  XCircle,
  ArrowLeftRight,
  Wallet,
  ShieldOff,
  Repeat,
  Wand2,
} from "lucide-react";

import SectionHeader from "@/components/asset-form/SectionHeader.tsx";
import { Switch } from "@/components/ui/switch";

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldContent,
  FieldDescription,
  FieldError,
} from "@/components/ui/field";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Checkbox } from "@/components/ui/checkbox";
const Calendar = lazy(() => import("@/components/ui/calendar").then(m => ({ default: m.Calendar })));
import { ScrollArea } from "@/components/ui/scroll-area";
import { Toggle } from "@/components/ui/toggle";
import { Badge } from "@/components/ui/badge";

import { useInitCache } from "@/nanoeffects/Init.ts";
import { $currentUser } from "@/stores/users.ts";
import { $currentNodeUrl } from "@/stores/node.ts";

import {
  humanReadableFloat,
  trimPrice,
  blockchainFloat,
  debounce,
  assetAmountRegex,
} from "@/lib/common";

import { getAccountBalances } from "@/nanoeffects/UserBalances.ts";
import type { AccountBalanceAmount } from "@/nanoeffects/UserBalances.ts";
import { getObjects } from "@/nanoeffects/src/common.ts";
import type { LimitOrder } from "@/types/chain";

import { Avatar } from "./Avatar.tsx";

import DeepLinkDialog from "./common/DeepLinkDialog.tsx";
import ExternalLink from "./common/ExternalLink.tsx";

/** Asset summary entry from the asset snapshot collection. */
interface AssetSummary {
  id: string;
  symbol: string;
  precision: number;
}

/** Fee-schedule entry (`fees` content collection). */
interface FeeScheduleEntry {
  id: number;
  data?: Record<string, number>;
}

/** On-fill (BSIP-42) parameters attached to a limit order. */
interface OnFillParams {
  fee_asset_id?: string;
  spread_percent: number;
  size_percent: number;
  expiration_seconds: number;
  repeat: boolean;
}

/** `1.7.x` limit order object as returned by `get_objects`. */
interface LimitOrderObject extends LimitOrder {
  on_fill: [number, OnFillParams][];
}

/** Fields registered in this form. */
interface MarketOrderFormValues {
  account: string;
  price: number;
  amount: number;
  total: number;
  expiryType: string;
  expiry: Date | null;
  osoEnabled: boolean;
  spreadPercent: number;
  sizePercent: number;
  repeat: boolean;
}

/** `limit_order_update` operation built from the form. */
interface LimitOrderUpdateOperation {
  fee: { amount: number; asset_id: string };
  seller: string;
  order: string;
  new_price?: {
    base: { amount: number; asset_id: string };
    quote: { amount: number; asset_id: string };
  };
  new_expiration?: Date;
  on_fill?: [number, Omit<OnFillParams, "fee_asset_id"> & { fee_asset_id: string }][];
  extensions: unknown[];
  delta_amount_to_sell?: { amount: number; asset_id: string };
}

interface MarketOrderProps {
  _assetsBTS: AssetSummary[];
  _assetsTEST: AssetSummary[];
  _poolsBTS: unknown[];
  _poolsTEST: unknown[];
  _globalParamsBTS: FeeScheduleEntry[];
  _globalParamsTEST: FeeScheduleEntry[];
  /** Declared for call-site compatibility; not read here. */
  id?: unknown;
  filter?: unknown;
  precision?: unknown;
  delta_amount_to_sell?: unknown;
  seller?: unknown;
  symbol?: unknown;
}

type CurrentUser = ReturnType<typeof $currentUser.get>;

// @lat: [[ui-components#Trading and market components]]
function displayPrice(value: number | string | null | undefined): number | string | null | undefined {
  if (value == null || isNaN(Number(value))) return value;
  return parseFloat(Number(value).toFixed(8));
}

// @lat: [[ui-components#Trading and market components]]
export default function MarketOrder(properties: MarketOrderProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const form = useForm<MarketOrderFormValues>({
    defaultValues: {
      account: "",
      price: 0,
      amount: 0,
      total: 0,
      expiryType: "1hr",
      expiry: null,
      osoEnabled: false,
      spreadPercent: 1,
      sizePercent: 100,
      repeat: false,
    },
  });
  const currentNodeUrl = useStore($currentNodeUrl);

  const [quoteAsset, setQuoteAsset] = useState<AssetSummary>();
  const [baseAsset, setBaseAsset] = useState<AssetSummary>();
  const [existingQuoteAmount, setExistingQuoteAmount] = useState(0);
  const [existingBaseAmount, setExistingBaseAmount] = useState(0);
  const [existingPrice, setExistingPrice] = useState(0);
  const [existingExpiry, setExistingExpiry] = useState<string>();

  const [priceLock, setPriceLock] = useState("locked");
  const [amountLock, setAmountLock] = useState("locked");
  const [totalLock, setTotalLock] = useState("locked");
  const [expirationLock, setExpirationLock] = useState("locked");

  const [cancelDialog, setCancelDialog] = useState(false); // limit_order_cancel prompt
  const [showDialog, setShowDialog] = useState(false); // limit_order_update prompt

  const [amount, setAmount] = useState(0.0);
  const [price, setPrice] = useState(0.0);
  const [total, setTotal] = useState(0);

  const [expiryType, setExpiryType] = useState("1hr");
  const [expiry, setExpiry] = useState<Date | string | undefined>(() => {
    const now = new Date();
    const oneHour = 60 * 60 * 1000;
    return new Date(now.getTime() + oneHour);
  });
  const [date, setDate] = useState(
    new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  ); // Solely for the calendar component to display a date string

  useEffect(() => {
    if (expiryType === "specific" && date) {
      setExpiry(date);
    }
  }, [expiryType, date]);

  const [inputChars, setInputChars] = useState(0);

  const [osoEnabled, setOSOEnabled] = useState(false);
  const [spreadPercent, setSpreadPercent] = useState(1);
  const [sizePercent, setSizePercent] = useState(100);
  const [expirationSeconds, setExpirationSeconds] = useState(1000000);
  const [repeat, setRepeat] = useState(false);

  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    // Pre-existing quirk: the server snapshot returns `true`, not a user.
    () => true as unknown as CurrentUser
  );

  const {
    _assetsBTS,
    _assetsTEST,
    _poolsBTS,
    _poolsTEST,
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

  const globalParams = useMemo(() => {
    if (_chain && (_globalParamsBTS || _globalParamsTEST)) {
      return _chain === "bitshares" ? _globalParamsBTS : _globalParamsTEST;
    }
    return [];
  }, [_globalParamsBTS, _globalParamsTEST, _chain]);

  const [fee, setFee] = useState(0);
  const [cancelFee, setCancelFee] = useState(0);
  useEffect(() => {
    if (globalParams && globalParams.length) {
      const foundFee = globalParams.find((x) => x.id === 77);
      if (foundFee && foundFee.data && foundFee.data.fee) {
        setFee(humanReadableFloat(foundFee.data.fee, 5));
      }
      const foundCancelFee = globalParams.find((x) => x.id === 2);
      if (foundCancelFee && foundCancelFee.data && foundCancelFee.data.fee) {
        setCancelFee(humanReadableFloat(foundCancelFee.data.fee, 5));
      }
    }
  }, [globalParams]);

  const [limitOrderID, setLimitOrderID] = useState<string>();
  useEffect(() => {
    async function parseUrlAssets() {
      const urlSearchParams = new URLSearchParams(window.location.search);
      const params = Object.fromEntries(urlSearchParams.entries());
      const id = params.id;

      if (!id || !id.includes("1.7.")) {
        return;
      }

      return { id };
    }

    if (usr && usr.chain && window.location.search) {
      (parseUrlAssets() as Promise<{ id: string }>).then(({ id }) => {
        setLimitOrderID(id);
      });
    }
  }, [usr]);

  const [currentLimitOrder, setCurrentLimitOrder] = useState<LimitOrderObject>();
  useEffect(() => {
    let cancelled = false;

    async function loadLimitOrder() {
      if (!(limitOrderID && usr && usr.chain)) return;

      try {
        const res = await getObjects<LimitOrderObject>(
          usr.chain,
          [limitOrderID],
          currentNodeUrl || null
        );
        if (cancelled || !res || !res.length) return;

        const _data = res[0];
        if (!_data) return;

        setCurrentLimitOrder(_data);

        const foundQuoteAsset = assets.find(
          (x) => x.id === _data.sell_price.quote.asset_id
        );
        const foundBaseAsset = assets.find(
          (x) => x.id === _data.sell_price.base.asset_id
        );
        setQuoteAsset(foundQuoteAsset);
        setBaseAsset(foundBaseAsset);

        if (!(foundQuoteAsset && foundBaseAsset)) return;

        const _quoteAmount = humanReadableFloat(
          _data.sell_price.quote.amount as number,
          foundQuoteAsset.precision
        );
        const _baseAmount = humanReadableFloat(
          _data.sell_price.base.amount as number,
          foundBaseAsset.precision
        );
        setExistingQuoteAmount(_quoteAmount);
        setExistingBaseAmount(_baseAmount);
        setExistingPrice(
          _quoteAmount > 0 ? _baseAmount / _quoteAmount : 0
        );
        setExistingExpiry(_data.expiration);

        setAmount(_baseAmount);
        setTotal(_quoteAmount);

        setPrice(
          _quoteAmount > 0 ? _baseAmount / _quoteAmount : 0
        );

        const onFillContents =
          _data.on_fill && _data.on_fill.length ? _data.on_fill[0][1] : null;

        // Sync RHF with derived values
        form.reset({
          account:
            usr && usr.id === _data.seller
              ? `${usr.username} (${usr.id})`
              : _data.seller,
          price: _quoteAmount > 0 ? _baseAmount / _quoteAmount : 0,
          amount: _baseAmount,
          total: _quoteAmount,
          expiryType: "1hr",
          expiry: new Date(_data.expiration),
          osoEnabled: !!(_data.on_fill && _data.on_fill.length),
          spreadPercent: onFillContents
            ? onFillContents.spread_percent / 100
            : 1,
          sizePercent: onFillContents ? onFillContents.size_percent / 100 : 100,
          repeat: onFillContents ? onFillContents.repeat : false,
        });

        if (onFillContents) {
          setOSOEnabled(true);
          setSpreadPercent(onFillContents.spread_percent / 100);
          setSizePercent(onFillContents.size_percent / 100);
          setExpirationSeconds(onFillContents.expiration_seconds);
          setRepeat(onFillContents.repeat);
        }
      } catch (e) {
        console.log({ e });
      }
    }

    loadLimitOrder();

    return () => {
      cancelled = true;
    };
  }, [limitOrderID, usr, assets, currentNodeUrl]);

  const [balances, setBalances] = useState<AccountBalanceAmount[]>();
  const [quoteBalance, setQuoteBalance] = useState(0);
  const [baseBalance, setBaseBalance] = useState(0);
  useEffect(() => {
    let cancelled = false;

    async function loadBalances() {
      if (!(usr && usr.id && currentLimitOrder && baseAsset && quoteAsset)) {
        return;
      }

      try {
        const data = await getAccountBalances(
          usr.chain,
          usr.id,
          currentNodeUrl || null
        );

        if (cancelled || !data) return;

        const filteredData = data.filter((balance) =>
          assets.find((x) => x.id === balance.asset_id)
        );

        setBalances(filteredData);

        const foundBase = filteredData.find((x) => x.asset_id === baseAsset.id);
        const foundQuote = filteredData.find(
          (x) => x.asset_id === quoteAsset.id
        );

        setBaseBalance(
          foundBase
            ? humanReadableFloat(foundBase.amount as unknown as number, baseAsset.precision)
            : 0
        );
        setQuoteBalance(
          foundQuote
            ? humanReadableFloat(foundQuote.amount as unknown as number, quoteAsset.precision)
            : 0
        );
      } catch (error) {
        console.log({ error });
      }
    }

    loadBalances();

    return () => {
      cancelled = true;
    };
  }, [usr, currentLimitOrder, baseAsset, quoteAsset, assets, currentNodeUrl]);

  const debouncedSetSpreadPercent = useCallback(
    debounce((input: string | number, mcr: number) => {
      const regex = /^[0-9]*\.?[0-9]*$/;
      if (regex.test(input as string)) {
        if ((input as number) >= 0 && (input as number) <= 100) {
          setSpreadPercent(input as number);
          setInputChars(inputChars + 1);
        }
      }
    }, 25),
    []
  );

  const debouncedSetSizePercent = useCallback(
    debounce((input: string | number, mcr: number) => {
      const regex = /^[0-9]*\.?[0-9]*$/;
      if (regex.test(input as string)) {
        if ((input as number) >= 0 && (input as number) <= 100) {
          setSizePercent(input as number);
          setInputChars(inputChars + 1);
        }
      }
    }, 25),
    []
  );

  const operationContents = useMemo(() => {
    if (usr && usr.id && limitOrderID && baseAsset && quoteAsset) {
      const baseOperation: LimitOrderUpdateOperation = {
        fee: {
          amount: 0,
          asset_id: "1.3.0",
        },
        seller: usr.id,
        order: limitOrderID,
        new_price:
          priceLock === "editable"
            ? {
                base: {
                  amount: blockchainFloat(amount, baseAsset.precision),
                  asset_id: baseAsset.id,
                },
                quote: {
                  amount: blockchainFloat(total, quoteAsset.precision),
                  asset_id: quoteAsset.id,
                },
              }
            : undefined,
        new_expiration: expirationLock === "editable" ? date : undefined,
        on_fill: osoEnabled
          ? [
              [
                0,
                {
                  fee_asset_id: "1.3.0",
                  spread_percent: spreadPercent ? spreadPercent * 100 : 0,
                  size_percent: sizePercent ? sizePercent * 100 : 0,
                  expiration_seconds: 1000000000,
                  repeat: repeat,
                },
              ],
            ]
          : undefined,
        extensions: [],
      };

      if (amountLock === "editable") {
        const deltaAmount = parseFloat(amount - existingBaseAmount as unknown as string);
        if (
          (deltaAmount && deltaAmount < 0) ||
          (deltaAmount && deltaAmount > 0)
        ) {
          baseOperation.delta_amount_to_sell = {
            amount: blockchainFloat(deltaAmount, baseAsset.precision),
            asset_id: baseAsset.id,
          };
        }
      } else {
        baseOperation.delta_amount_to_sell = undefined;
      }

      return baseOperation;
    }
  }, [
    usr,
    limitOrderID,
    existingBaseAmount,
    total,
    baseAsset,
    expiry,
    osoEnabled,
    spreadPercent,
    sizePercent,
    repeat,
  ]);

  return (
    <>
      <div className="container mx-auto mt-5 mb-5 w-full md:w-3/4 lg:w-1/2">
        <div className="grid grid-cols-1 gap-3">
          <Card>
            <CardHeader className="pb-0 mb-0 relative overflow-hidden">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.7)] to-transparent"
              />
              <CardTitle className="mb-2">
                <span className="grid grid-cols-2 items-center">
                  <span className="col-span-1 flex items-center gap-2.5 text-left text-foreground">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.12)] text-[hsl(var(--accent-1-fg))]">
                      <ArrowLeftRight className="h-4 w-4" />
                    </span>
                    <span className="text-base sm:text-lg font-semibold leading-tight">
                      {t("MarketOrder:updatingLimitOrder", { limitOrderID })}
                    </span>
                  </span>
                  <span className="text-right">
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1.5 rounded-lg border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.08)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.16)] hover:border-[hsl(var(--accent-1)/0.5)] transition-colors"
                        >
                          <Wallet className="h-3.5 w-3.5" />
                          {t("MarketOrder:viewExistingLimitOrderDataButton")}
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="sm:max-w-[600px] bg-card border border-border text-foreground/85">
                        <DialogHeader>
                          <DialogTitle>
                            {t("MarketOrder:existingLimitOrderDataTitle")}
                          </DialogTitle>
                          <DialogDescription className="text-muted-foreground">
                            {t("MarketOrder:existingLimitOrderDataDescription")}
                          </DialogDescription>
                        </DialogHeader>
                        <div className="grid grid-cols-1">
                          <div className="col-span-1">
                            <ScrollArea className="h-72 rounded-md border border-border text-sm bg-card/60">
                              <pre className="text-foreground/70 text-xs p-3">
                                {JSON.stringify(currentLimitOrder, null, 2)}
                              </pre>
                            </ScrollArea>
                          </div>
                          <div className="col-span-1 text-left mt-5">
                            {t("MarketOrder:viewObjectOnbitsharesInfo")}
                          </div>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </span>
                </span>
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                {t("MarketOrder:bitsharesDexSupportDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="text-foreground/80">
              <form>
                <FieldGroup className="gap-4">
                  <Field>
                    <FieldLabel className="text-foreground/80">
                      {t("MarketOrder:limitOrderOwnerLabel")}
                    </FieldLabel>
                    <FieldContent>
                      <div className="grid grid-cols-8 gap-2">
                        <div className="col-span-1 flex items-center justify-center">
                          {currentLimitOrder && usr ? (
                            <Avatar
                              size={40}
                              key={`Avatar_${
                                usr.id === currentLimitOrder.seller
                                  ? "loggedIn"
                                  : "loggedOut"
                              }`}
                              name={
                                usr.id === currentLimitOrder.seller
                                  ? usr.username
                                  : currentLimitOrder.seller.replace(".", "_")
                              }
                              extra="Sender"
                              expression={{
                                eye:
                                  usr.id === currentLimitOrder.seller
                                    ? "normal"
                                    : "sleepy",
                                mouth:
                                  usr.id === currentLimitOrder.seller
                                    ? "open"
                                    : "unhappy",
                              }}
                              colors={[
                                "#92A1C6",
                                "#146A7C",
                                "#F0AB3D",
                                "#C271B4",
                                "#C20D90",
                              ]}
                            />
                          ) : null}
                        </div>
                        <div className="col-span-4">
                          {usr && currentLimitOrder ? (
                            <Input
                              disabled
                              placeholder={t(
                                "MarketOrder:bitsharesAccountPlaceholder"
                              )}
                              className="mb-1 mt-1 bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                              value={
                                usr && usr.id === currentLimitOrder.seller
                                  ? `${usr.username} (${usr.id})`
                                  : currentLimitOrder.seller
                              }
                            />
                          ) : null}
                        </div>
                      </div>
                    </FieldContent>
                    <FieldDescription className="text-muted-foreground">
                      {t("MarketOrder:limitOrderOwnerDescription")}
                    </FieldDescription>
                    {currentLimitOrder &&
                    usr &&
                    usr.id !== currentLimitOrder.seller ? (
                      <FieldError>
                        {t("MarketOrder:limitOrderOwnerWarning")}
                      </FieldError>
                    ) : null}
                  </Field>

                  <Field>
                    <FieldContent>
                      <span className="grid grid-cols-12 mt-4 text-xs">
                        <span className="col-span-1">
                          <TooltipProvider delayDuration={300}><Tooltip>
                            <TooltipTrigger asChild>
                                <Toggle
                                  variant="outline"
                                  className="border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] hover:border-[hsl(var(--accent-1)/0.5)]"
                                  onClick={() => {
                                    if (priceLock === "editable") {
                                      setPriceLock("locked");
                                      setPrice(existingPrice);
                                      if (amountLock === "locked") {
                                        setTotalLock("locked");
                                        setTotal(existingQuoteAmount);
                                      }
                                    } else {
                                      setPriceLock("editable");
                                      setTotalLock("editable");
                                    }
                                  }}
                                >
                                {priceLock === "editable" ? (
                                  <LockOpen2Icon className="h-4 w-4" />
                                ) : (
                                  <LockClosedIcon className="h-4 w-4" />
                                )}
                              </Toggle>
                            </TooltipTrigger>
                            <TooltipContent side="top"
                              className="w-40 text-sm text-center pt-1 pb-1 bg-card border border-border text-foreground/85"
                            >
                              {priceLock === "editable"
                                ? t("MarketOrder:editingThePrice")
                                : t("MarketOrder:priceIsLocked")}
                            </TooltipContent>
                            </Tooltip>
                            </TooltipProvider>
                        </span>
                        <span className="col-span-10">
                          <FieldLabel className="text-foreground/80">
                            {priceLock === "editable"
                              ? t("MarketOrder:updatingThePrice")
                              : t("MarketOrder:wantToChangeThePrice")}
                          </FieldLabel>
                          <FieldDescription className="text-muted-foreground">
                            {priceLock === "editable"
                              ? t("MarketOrder:existingPriceDescription", {
                                  existingPrice: displayPrice(existingPrice),
                                  quoteAssetSymbol: baseAsset
                                    ? baseAsset.symbol
                                    : "?",
                                  baseAssetSymbol: quoteAsset
                                    ? quoteAsset.symbol
                                    : "?",
                                })
                              : t("MarketOrder:clickToUnlockDescription")}
                          </FieldDescription>
                        </span>
                      </span>
                    </FieldContent>
                  </Field>

                  {priceLock === "editable" && quoteAsset && baseAsset ? (
                    <FieldContent>
                      <span className="grid grid-cols-12 mt-3">
                        <span className="col-span-1"></span>
                        <span className="col-span-7">
                          <Input
                            {...({ label: t("MarketOrder:priceLabel") } as { label: string })}
                            placeholder={`${displayPrice(price)} ${baseAsset.symbol}/${quoteAsset.symbol}`}
                            disabled
                            readOnly
                          />
                        </span>
                        <span className="col-span-4 ml-3 text-center">
                          <Popover>
                            <PopoverTrigger asChild>
                                <Button
                                  className="w-full border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] hover:border-[hsl(var(--accent-1)/0.5)]"
                                  onClick={() => event!.preventDefault()}
                                  variant="outline"
                                >
                                  {t("MarketOrder:setNewPriceButton")}
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="bg-card border border-border">
                              <Label>
                                {t("MarketOrder:provideNewPriceLabel")}
                              </Label>
                              <Controller
                                control={form.control}
                                name="price"
                                render={({ field }) => (
                                  <Input
                                    placeholder={displayPrice(price) as string | undefined}
                                    className="mb-2 mt-1 bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                                    onChange={(event) => {
                                      const input = event.target.value;
                                      const regex = /^[0-9,]*\.?[0-9]*$/;
                                      if (
                                        input &&
                                        input.length &&
                                        regex.test(input)
                                      ) {
                                        const parsedInput = parseFloat(
                                          input.replaceAll(",", "")
                                        );
                                        if (!isNaN(parsedInput)) {
                                          setPrice(parsedInput);
                                          field.onChange(parsedInput);
                                          if (parsedInput > 0) {
                                            if (
                                              amount > 0 &&
                                              totalLock === "editable"
                                            ) {
                                              const newTotal = parseFloat(
                                                (
                                                  amount / parsedInput
                                                ).toFixed(quoteAsset.precision)
                                              );
                                              setTotal(newTotal);
                                              form.setValue("total", newTotal);
                                            } else if (
                                              total > 0 &&
                                              amountLock === "editable"
                                            ) {
                                              const newAmount = parseFloat(
                                                (
                                                  total * parsedInput
                                                ).toFixed(baseAsset.precision)
                                              );
                                              setAmount(newAmount);
                                              form.setValue(
                                                "amount",
                                                newAmount
                                              );
                                            }
                                          }
                                          setInputChars((c) => c + 1);
                                        }
                                      }
                                    }}
                                  />
                                )}
                                      />
                                  </PopoverContent>
                          </Popover>
                        </span>
                      </span>
                    </FieldContent>
                  ) : null}

                  <Field>
                    <FieldContent>
                      <span className="grid grid-cols-12 mt-4 text-xs">
                        <span className="col-span-1">
                          <TooltipProvider delayDuration={300}><Tooltip>
                            <TooltipTrigger asChild>
                                <Toggle
                                  variant="outline"
                                  className="border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] hover:border-[hsl(var(--accent-1)/0.5)]"
                                  onClick={() => {
                                    if (amountLock === "editable") {
                                      setAmountLock("locked");
                                      if (priceLock === "locked") {
                                        setTotalLock("locked");
                                      }
                                    } else {
                                      setAmountLock("editable");
                                      setTotalLock("editable");
                                    }
                                  }}
                                >
                                {amountLock === "editable" ? (
                                  <LockOpen2Icon className="h-4 w-4" />
                                ) : (
                                  <LockClosedIcon className="h-4 w-4" />
                                )}
                              </Toggle>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="w-40 text-sm text-center pt-1 pb-1 bg-card border border-border text-foreground/85">
                              {amountLock === "editable"
                                ? t("MarketOrder:editingAmountBeingSold")
                                : t("MarketOrder:amountLocked")}
                            </TooltipContent>
                            </Tooltip>
                            </TooltipProvider>
                        </span>
                        <span className="col-span-11">
                          <FieldLabel className="text-foreground/80">
                            {amountLock === "editable"
                              ? t("MarketOrder:updatingAmountBeingSold", {
                                  baseAssetSymbol: baseAsset
                                    ? baseAsset.symbol
                                    : "?",
                                })
                              : t("MarketOrder:wantToUpdateAmountBeingSold", {
                                  baseAssetSymbol: baseAsset
                                    ? baseAsset.symbol
                                    : "?",
                                })}
                          </FieldLabel>
                          <FieldDescription className="text-muted-foreground">
                            {amountLock === "editable"
                              ? t("MarketOrder:existingAmountBeingSold", {
                                  existingBaseAmount: existingBaseAmount,
                                  baseAssetSymbol: baseAsset
                                    ? baseAsset.symbol
                                    : "?",
                                })
                              : t("MarketOrder:clickToUnlockAmount")}
                          </FieldDescription>
                        </span>
                      </span>
                    </FieldContent>
                    {amountLock === "editable" ? (
                      <FieldContent>
                        <span className="grid grid-cols-12">
                          <span className="col-span-1"></span>
                          <span className="col-span-7">
                            <Input
                              {...({ label: t("MarketOrder:amountLabel") } as { label: string })}
                              placeholder={`${amount} ${
                                baseAsset ? baseAsset.symbol : "?"
                              }`}
                              disabled
                              readOnly
                            />
                          </span>
                          <span className="col-span-4 ml-3 text-center">
                            <Popover>
                              <PopoverTrigger asChild>
                                  <Button
                                    className="w-full border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] hover:border-[hsl(var(--accent-1)/0.5)]"
                                    onClick={() => event!.preventDefault()}
                                    variant="outline"
                                  >
                                    {t("MarketOrder:setNewSellAmountButton")}
                                  </Button>
                              </PopoverTrigger>
                              <PopoverContent className="bg-card border border-border">
                                <Label>
                                  {t("MarketOrder:provideNewAmountLabel")}
                                </Label>
                                <Controller
                                  control={form.control}
                                  name="amount"
                                  render={({ field }) => (
                                    <Input
                                    placeholder={amount as unknown as string}
                                    className="mb-2 bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                                      onChange={(event) => {
                                        const input = event.target.value;
                                        const regex = /^[0-9,]*\.?[0-9]*$/;
                                        if (
                                          input &&
                                          input.length &&
                                          regex.test(input)
                                        ) {
                                          const parsedInput = parseFloat(
                                            input.replaceAll(",", "")
                                          );
                                          if (!isNaN(parsedInput)) {
                                            const fixed = parseFloat(
                                              parsedInput.toFixed(
                                                baseAsset!.precision
                                              )
                                            );
                                            setAmount(fixed);
                                            field.onChange(fixed);
                                            if (totalLock === "editable") {
                                              if (price > 0) {
                                                const newTotal = parseFloat(
                                                  (
                                                    parsedInput / price
                                                  ).toFixed(quoteAsset!.precision)
                                                );
                                                setTotal(newTotal);
                                                form.setValue("total", newTotal);
                                              }
                                            } else if (
                                              priceLock === "editable" &&
                                              total > 0
                                            ) {
                                              const newPrice = parseFloat(
                                                (
                                                  parsedInput / total
                                                ).toFixed(8)
                                              );
                                              setPrice(newPrice);
                                              form.setValue("price", newPrice);
                                            }
                                            setInputChars((c) => c + 1);
                                          }
                                        }
                                      }}
                                    />
                                  )}
                                />
                              </PopoverContent>
                            </Popover>
                          </span>
                        </span>
                      </FieldContent>
                    ) : null}
                  </Field>

                  <Field>
                    <FieldContent>
                      <span className="grid grid-cols-12 mt-4 text-xs">
                        <span className="col-span-1">
                          <TooltipProvider delayDuration={300}><Tooltip>
                            <TooltipTrigger asChild>
                                <Toggle
                                  variant="outline"
                                  className="border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] hover:border-[hsl(var(--accent-1)/0.5)]"
                                  onClick={() => {
                                    if (totalLock === "editable") {
                                      setTotalLock("locked");
                                      setTotal(existingQuoteAmount);
                                      setAmountLock("locked");
                                      setAmount(existingBaseAmount);
                                      setPriceLock("locked");
                                      setPrice(existingPrice);
                                    } else {
                                      setTotalLock("editable");
                                      setAmountLock("editable");
                                    }
                                  }}
                                >
                                {totalLock === "editable" ? (
                                  <LockOpen2Icon className="h-4 w-4" />
                                ) : (
                                  <LockClosedIcon className="h-4 w-4" />
                                )}
                              </Toggle>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="w-40 text-sm text-center pt-1 pb-1 bg-card border border-border text-foreground/85">
                              {totalLock === "editable"
                                ? t("MarketOrder:editingTotalAmountBeingSold")
                                : t("MarketOrder:totalAmountLocked")}
                            </TooltipContent>
                            </Tooltip>
                            </TooltipProvider>
                        </span>
                        <span className="col-span-11">
                          <FieldLabel className="text-foreground/80">
                            {amountLock === "editable" ||
                            totalLock === "editable"
                              ? t("MarketOrder:updatingTotalAmountBeingBought")
                              : t(
                                  "MarketOrder:wantToUpdateTotalAmountBeingBought",
                                  {
                                    quoteAssetSymbol: quoteAsset
                                      ? quoteAsset.symbol
                                      : "?",
                                  }
                                )}
                          </FieldLabel>
                          <FieldDescription className="text-muted-foreground">
                            {totalLock === "editable"
                              ? t(
                                  "MarketOrder:existingTotalAmountBeingBought",
                                  {
                                    existingQuoteAmount: existingQuoteAmount,
                                    quoteAssetSymbol: quoteAsset
                                      ? quoteAsset.symbol
                                      : "?",
                                  }
                                )
                              : t("MarketOrder:clickToUnlockTotalAmount", {
                                  quoteAssetSymbol: quoteAsset
                                    ? quoteAsset.symbol
                                    : "?",
                                })}
                          </FieldDescription>
                        </span>
                      </span>
                    </FieldContent>
                    {totalLock === "editable" && baseAsset && quoteAsset ? (
                      <FieldContent>
                        <span className="grid grid-cols-12">
                          <span className="col-span-1"></span>
                          <span className="col-span-7">
                            <Input
                              {...({ label: t("MarketOrder:totalLabel") } as { label: string })}
                              placeholder={`${total} ${
                                quoteAsset ? quoteAsset.symbol : "?"
                              }`}
                              disabled
                              readOnly
                            />
                          </span>
                          <span className="col-span-4 ml-3 text-center">
                            <Popover>
                              <PopoverTrigger asChild>
                                  <Button
                                    className="w-full border border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.12)] hover:border-[hsl(var(--accent-1)/0.5)]"
                                    onClick={() => event!.preventDefault()}
                                    variant="outline"
                                  >
                                    {t("MarketOrder:setNewTotalAmountButton")}
                                  </Button>
                              </PopoverTrigger>
                              <PopoverContent className="bg-card border border-border">
                                <Label>
                                  {t("MarketOrder:provideNewTotalLabel")}
                                </Label>
                                <Controller
                                  control={form.control}
                                  name="total"
                                  render={({ field }) => (
                                    <Input
                                      placeholder={total as unknown as string}
                                      className="mb-2 mt-1 bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                                      onChange={(event) => {
                                        const input = event.target.value;
                                        const regex = /^[0-9,]*\.?[0-9]*$/;
                                        if (
                                          input &&
                                          input.length &&
                                          regex.test(input)
                                        ) {
                                          const parsedFloat = parseFloat(
                                            input.replaceAll(",", "")
                                          );
                                          if (!isNaN(parsedFloat)) {
                                            const fixed = parseFloat(
                                              parsedFloat.toFixed(
                                                quoteAsset.precision
                                              )
                                            );
                                            setTotal(fixed);
                                            field.onChange(fixed);
                                            if (amountLock === "editable") {
                                              if (price > 0) {
                                                const newAmount = parseFloat(
                                                  (parsedFloat * price).toFixed(
                                                    baseAsset.precision
                                                  )
                                                );
                                                setAmount(newAmount);
                                                form.setValue(
                                                  "amount",
                                                  newAmount
                                                );
                                              }
                                            } else if (
                                              priceLock === "editable" &&
                                              parsedFloat > 0 &&
                                              amount > 0
                                            ) {
                                              const newPrice = parseFloat(
                                                (
                                                  amount / parsedFloat
                                                ).toFixed(8)
                                              );
                                              setPrice(newPrice);
                                              form.setValue("price", newPrice);
                                            }
                                            setInputChars((c) => c + 1);
                                          }
                                        }
                                      }}
                                    />
                                  )}
                                />
                              </PopoverContent>
                            </Popover>
                          </span>
                        </span>
                      </FieldContent>
                    ) : null}
                  </Field>

                  <Field>
                    <FieldContent>
                      <span className="grid grid-cols-12 mt-4 text-sm">
                        <span className="col-span-1">
                          <TooltipProvider delayDuration={300}><Tooltip>
                            <TooltipTrigger asChild>
                                <Toggle
                                  variant="outline"
                                  className="border border-[hsl(var(--accent-2)/0.3)] text-[hsl(var(--accent-2-fg))] hover:bg-[hsl(var(--accent-2)/0.12)] hover:border-[hsl(var(--accent-2)/0.5)]"
                                  onClick={() => {
                                    if (expirationLock === "editable") {
                                      setExpirationLock("locked");
                                      setDate(new Date(existingExpiry as string));
                                    } else {
                                      setExpirationLock("editable");
                                    }
                                  }}
                                >
                                {expirationLock === "editable" ? (
                                  <LockOpen2Icon className="h-4 w-4" />
                                ) : (
                                  <LockClosedIcon className="h-4 w-4" />
                                )}
                              </Toggle>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="w-40 text-sm text-center pt-1 pb-1 bg-card border border-border text-foreground/85">
                              {expirationLock === "editable"
                                ? t("MarketOrder:editingExpiration")
                                : t("MarketOrder:expirationLocked")}
                            </TooltipContent>
                            </Tooltip>
                            </TooltipProvider>
                        </span>
                        <span className="col-span-11">
                          <FieldLabel className="text-foreground/80">
                            {expirationLock === "editable"
                              ? t("MarketOrder:updatingExpiration")
                              : t("MarketOrder:wantToUpdateExpiration")}
                          </FieldLabel>
                          <FieldDescription className="text-muted-foreground">
                            {expirationLock === "editable"
                              ? t("MarketOrder:existingExpiration", {
                                  existingExpiration:
                                    currentLimitOrder!.expiration.replace(
                                      "T",
                                      " "
                                    ),
                                })
                              : t("MarketOrder:clickToUnlockExpiration")}
                          </FieldDescription>
                        </span>
                      </span>
                    </FieldContent>
                    {expirationLock === "editable" ? (
                      <>
                        <FieldContent>
                          <span className="grid grid-cols-12">
                            <span className="col-span-1"></span>
                            <span className="col-span-7">
                              <Select
                                onValueChange={(selectedExpiry) => {
                                  setExpiryType(selectedExpiry);
                                  form.setValue("expiryType", selectedExpiry);
                                  const oneHour = 60 * 60 * 1000;
                                  const oneDay = 24 * oneHour;
                                  if (selectedExpiry !== "specific") {
                                    const now = new Date();
                                    let expiryDate;
                                    if (selectedExpiry === "1hr") {
                                      expiryDate = new Date(
                                        now.getTime() + oneHour
                                      );
                                    } else if (selectedExpiry === "12hr") {
                                      const duration = oneHour * 12;
                                      expiryDate = new Date(
                                        now.getTime() + duration
                                      );
                                    } else if (selectedExpiry === "24hr") {
                                      const duration = oneDay;
                                      expiryDate = new Date(
                                        now.getTime() + duration
                                      );
                                    } else if (selectedExpiry === "7d") {
                                      const duration = oneDay * 7;
                                      expiryDate = new Date(
                                        now.getTime() + duration
                                      );
                                    } else if (selectedExpiry === "30d") {
                                      const duration = oneDay * 30;
                                      expiryDate = new Date(
                                        now.getTime() + duration
                                      );
                                    }

                                    if (expiryDate) {
                                      setDate(expiryDate);
                                      form.setValue("expiry", expiryDate as Date);
                                    }
                                    setExpiry(selectedExpiry);
                                  } else if (selectedExpiry === "specific") {
                                    // Setting a default date expiry
                                    setExpiry(undefined);
                                    form.setValue("expiry", null);
                                  }
                                  setInputChars(inputChars + 1);
                                }}
                              >
                                <SelectTrigger className="mb-3">
                                  <SelectValue placeholder="1hr" />
                                </SelectTrigger>
                                <SelectContent className="bg-card/80 backdrop-blur-xl border border-[hsl(var(--accent-1)/0.2)]">
                                  <SelectItem value="1hr">
                                    {t("MarketOrder:oneHour")}
                                  </SelectItem>
                                  <SelectItem value="12hr">
                                    {t("MarketOrder:twelveHours")}
                                  </SelectItem>
                                  <SelectItem value="24hr">
                                    {t("MarketOrder:twentyFourHours")}
                                  </SelectItem>
                                  <SelectItem value="7d">
                                    {t("MarketOrder:sevenDays")}
                                  </SelectItem>
                                  <SelectItem value="30d">
                                    {t("MarketOrder:thirtyDays")}
                                  </SelectItem>
                                  <SelectItem value="specific">
                                    {t("MarketOrder:specificDate")}
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </span>
                            <span className="col-span-4 text-center ml-3">
                              {expiryType === "specific" ? (
                                <Dialog>
                                  <DialogTrigger asChild>
                                    <Button
                                      variant={"outline"}
                                      className={cn(
                                        "w-full justify-start text-left font-normal border text-foreground/80 hover:bg-accent/50",
                                        !date && "text-muted-foreground"
                                      )}
                                    >
                                      <CalendarIcon className="mr-2 h-4 w-4" />
                                      {date ? (
                                        format(date, "PPP")
                                      ) : (
                                        <span>
                                          {t("MarketOrder:pickADate")}
                                        </span>
                                      )}
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent className="sm:max-w-[350px] bg-card border border-border rounded-2xl p-0">
                                    <Suspense fallback={<div className="h-[300px] w-[280px] bg-muted animate-pulse rounded" />}>
                                      <Calendar
                                      mode="single"
                                      selected={date}
                                      onSelect={(e) => {
                                        const parsedDate = new Date(e as Date);
                                        const now = new Date();
                                        if (parsedDate < now) {
                                          //console.log("Not a valid date");
                                          setDate(
                                            new Date(
                                              Date.now() +
                                                1 * 24 * 60 * 60 * 1000
                                            )
                                          );
                                          return;
                                        }
                                        //console.log("Setting expiry date");
                                        setDate(e as Date);
                                        form.setValue("expiry", new Date(e as Date));
                                      }}
                                      initialFocus
                                    />
                                    </Suspense>
                                  </DialogContent>
                                </Dialog>
                              ) : null}
                            </span>
                            <span className="col-span-1"></span>
                            <span className="col-span-11">
                              <FieldDescription className="text-muted-foreground">
                                {expiryType !== "specific"
                                  ? t("MarketOrder:limitOrderExpiry", {
                                      expiryType: expiryType,
                                    })
                                  : null}
                              </FieldDescription>
                            </span>
                          </span>
                        </FieldContent>
                      </>
                    ) : null}
                  </Field>

                  <Separator className="mb-2 mt-2" />

                  <Card
                    className={cn(
                      "overflow-hidden border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-black/20 transition-colors",
                      osoEnabled
                        ? "ring-1 ring-[hsl(var(--accent-3)/0.3)]"
                        : ""
                    )}
                  >
                    <SectionHeader
                      {...({
                        icon: Repeat,
                        title: t("MarketOrder:enableOso"),
                        description: t("MarketOrder:osoSectionDescription"),
                        optional: true,
                        right: 
                        <Switch
                          checked={osoEnabled}
                          onCheckedChange={(checked) => {
                            setOSOEnabled(checked);
                            setInputChars(inputChars + 1);
                            form.setValue("osoEnabled", checked);
                          }}
                          className="mt-1 shrink-0 data-[state=checked]:bg-[hsl(var(--accent-3))] data-[state=unchecked]:bg-input dark:data-[state=unchecked]:bg-white/[0.12] [&>span]:bg-white"
                        />
                      } as React.ComponentProps<typeof SectionHeader>)}
                    />
                    {osoEnabled ? (
                      <CardContent className="space-y-5 p-6">
                        <div className="flex items-center gap-2 rounded-lg border border-[hsl(var(--accent-3)/0.2)] bg-[hsl(var(--accent-3)/0.06)] px-3 py-2 text-xs text-[hsl(var(--accent-3-fg))]">
                          <Wand2 className="h-3.5 w-3.5 shrink-0" />
                          {t("MarketOrder:autoOsoActive")}
                        </div>
                        <Field>
                          <FieldLabel className="text-sm">
                            {t("MarketOrder:spreadPercentLabel")}
                          </FieldLabel>
                        <FieldDescription>
                          {t("MarketOrder:spreadPercentDescription")}
                        </FieldDescription>
                        <FieldContent>
                          <span className="grid grid-cols-12">
                            <span className="col-span-9">
                              <Input
                                {...({ label: t("MarketOrder:spreadPercentInput") } as { label: string })}
                                placeholder={spreadPercent as unknown as string}
                                disabled
                                readOnly
                                className="bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                              />
                              <Slider
                                className="mt-3"
                                defaultValue={[spreadPercent]}
                                max={100}
                                min={1}
                                step={0.01}
                                onValueChange={(value) => {
                                  debouncedSetSpreadPercent(value[0]);
                                  form.setValue("spreadPercent", value[0]);
                                }}
                              />
                            </span>

                            <span className="col-span-3 ml-3 text-center">
                              <Popover>
                                <PopoverTrigger asChild>
                                  <span
                                    onClick={() => {
                                      event!.preventDefault();
                                    }}
                                    className="inline-block border border-border rounded pl-4 pb-1 pr-4 text-lg cursor-pointer"
                                  >
                                    <Label className="text-foreground/80">
                                      {t("MarketOrder:editSpreadLabel")}
                                    </Label>
                                  </span>
                                </PopoverTrigger>
                                <PopoverContent className="bg-card border border-border">
                                  <Label className="text-foreground/80">
                                    {t(
                                      "MarketOrder:provideNewSpreadPercentLabel"
                                    )}
                                  </Label>
                                  <Input
                                    placeholder={spreadPercent as unknown as string}
                                    className="mb-2 mt-1 bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                                    onChange={(event) => {
                                      const input = event.target.value;
                                      const regex = /^[0-9]*\.?[0-9]*$/;
                                      if (
                                        input &&
                                        input.length &&
                                        regex.test(input)
                                      ) {
                                        if ((input as unknown as number) >= 1 && (input as unknown as number) <= 100) {
                                          setSpreadPercent(input as unknown as number);
                                          setInputChars(inputChars + 1);
                                          form.setValue(
                                            "spreadPercent",
                                            Number(input)
                                          );
                                        }
                                      }
                                    }}
                                  />
                                </PopoverContent>
                              </Popover>
                            </span>
                          </span>
                        </FieldContent>
                      </Field>
                      <Field>
                        <FieldLabel className="text-sm">
                          {t("MarketOrder:sizePercentLabel")}
                        </FieldLabel>
                        <FieldDescription>
                          {t("MarketOrder:sizePercentDescription")}
                        </FieldDescription>
                        <FieldContent>
                          <span className="grid grid-cols-12">
                            <span className="col-span-9">
                              <Input
                                {...({ label: t("MarketOrder:sizePercentLabel") } as { label: string })}
                                placeholder={sizePercent as unknown as string}
                                disabled
                                readOnly
                                className="bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                              />
                              <Slider
                                className="mt-3"
                                defaultValue={[sizePercent]}
                                max={100}
                                min={0}
                                step={0.01}
                                onValueChange={(value) => {
                                  debouncedSetSizePercent(value[0]);
                                  form.setValue("sizePercent", value[0]);
                                }}
                              />
                            </span>

                            <span className="col-span-3 ml-3 text-center">
                              <Popover>
                                <PopoverTrigger asChild>
                                  <span
                                    onClick={() => {
                                      event!.preventDefault();
                                    }}
                                    className="inline-block border border-border rounded pl-4 pb-1 pr-4 text-lg cursor-pointer"
                                  >
                                    <Label className="text-foreground/80">
                                      {t("MarketOrder:editSizeLabel")}
                                    </Label>
                                  </span>
                                </PopoverTrigger>
                                <PopoverContent className="bg-card border border-border">
                                  <Label className="text-foreground/80">
                                    {t(
                                      "MarketOrder:provideNewSizePercentLabel"
                                    )}
                                  </Label>
                                  <Input
                                    placeholder={sizePercent as unknown as string}
                                    className="mb-2 mt-1 bg-card/60 border-[hsl(var(--accent-1)/0.2)] text-foreground placeholder:text-muted-foreground"
                                    onChange={(event) => {
                                      const input = event.target.value;
                                      const regex = /^[0-9]*\.?[0-9]*$/;
                                      if (
                                        input &&
                                        input.length &&
                                        regex.test(input)
                                      ) {
                                        if ((input as unknown as number) >= 0 && (input as unknown as number) <= 100) {
                                          setSizePercent(input as unknown as number);
                                          setInputChars(inputChars + 1);
                                          form.setValue(
                                            "sizePercent",
                                            Number(input)
                                          );
                                        }
                                      }
                                    }}
                                  />
                                </PopoverContent>
                              </Popover>
                            </span>
                          </span>
                        </FieldContent>
                      </Field>

                      <Field>
                        <FieldLabel className="text-sm">
                          {t("MarketOrder:setOsoRepeatLabel")}
                        </FieldLabel>
                        <FieldDescription>
                          {t("MarketOrder:osoRepeatDescription")}
                        </FieldDescription>
                        <FieldContent>
                          <div className="flex items-center space-x-2">
                            <Checkbox
                              id="terms2"
                              checked={repeat}
                              onClick={() => {
                                setRepeat(!repeat);
                                setInputChars(inputChars + 1);
                                form.setValue("repeat", !repeat);
                              }}
                            />
                            <label
                              htmlFor="terms2"
                              className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
                            >
                              {repeat
                                ? t("MarketOrder:osoConfiguredToRepeat")
                                : t("MarketOrder:osoConfiguredNotToRepeat")}
                            </label>
                          </div>
                        </FieldContent>
                      </Field>
                      </CardContent>
                    ) : null}
                  </Card>

                  <Separator className="mt-1" />

                  <Field>
                    <FieldContent>
                      <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-[hsl(var(--accent-1)/0.06)] px-3 py-2">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[10px] font-medium uppercase tracking-wider dark:text-[hsl(var(--accent-1-fg)/0.8)] text-[hsl(var(--accent-1-fg))] inline-flex items-center gap-1">
                            <Zap className="h-3 w-3" strokeWidth={2.5} />
                            {t("MarketOrder:networkFeeLabel")}
                          </div>
                          <div className="font-mono text-sm tabular-nums dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                            {fee ? fee.toFixed(5) : "0.00000"} {usr.chain === "bitshares" ? "BTS" : "TEST"}
                          </div>
                        </div>
                        {usr.id === usr.referrer ? (
                          <div className="text-[11px] dark:text-[hsl(var(--accent-1-fg)/0.6)] text-[hsl(var(--accent-1-fg)/0.8)] mt-0.5 text-right">
                            {t("MarketOrder:rebateMessage", { rebate: trimPrice(fee * 0.8, 5) })}
                          </div>
                        ) : null}
                      </div>
                    </FieldContent>
                  </Field>

                  <Button
                    className="mt-2 mb-1 w-full h-12 gap-2 bg-gradient-to-r from-[hsl(var(--accent-1))] via-[hsl(var(--accent-1))] to-[hsl(var(--accent-danger))] text-foreground font-semibold shadow-lg shadow-[color:hsl(var(--accent-1)/0.3)] hover:brightness-110 active:scale-[0.99] transition-all"
                    onClick={(event) => {
                      setShowDialog(true);
                      event!.preventDefault();
                    }}
                  >
                    <Zap className="h-4 w-4" />
                    {t("MarketOrder:submitLimitOrderChangesButton")}
                  </Button>
                </FieldGroup>
              </form>
              {showDialog ? (
                <DeepLinkDialog
                  operationNames={["limit_order_update"]}
                  username={usr.username}
                  usrChain={usr.chain}
                  userID={usr.id}
                  dismissCallback={setShowDialog}
                  key={`limit_order_update_${limitOrderID}`}
                  headerText={t("MarketOrder:updatingLimitOrderHeader", {
                    limitOrderID: limitOrderID,
                  })}
                  trxJSON={[operationContents]}
                />
              ) : null}
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 mt-3 gap-5">
            <Card className="bg-card/60 backdrop-blur-xl border border-border">
              <CardHeader className="pb-0">
                <CardTitle>
                  {quoteAsset ? quoteAsset.symbol : "?"} (
                  {quoteAsset ? quoteAsset.id : "1.3.x"})
                  {t("MarketOrder:balance")}
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  {t("MarketOrder:limitOrderQuoteAsset")}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-foreground/80">
                {quoteBalance} {quoteAsset ? quoteAsset.symbol : "?"}
              </CardContent>
            </Card>
            <Card className="bg-card/60 backdrop-blur-xl border border-border">
              <CardHeader className="pb-0">
                <CardTitle>
                  {baseAsset ? baseAsset.symbol : "?"} (
                  {baseAsset ? baseAsset.id : "1.3.x"})
                  {t("MarketOrder:balance")}
                </CardTitle>
                <CardDescription className="text-muted-foreground">
                  {t("MarketOrder:limitOrderBaseAsset")}
                </CardDescription>
              </CardHeader>
              <CardContent className="text-foreground/80">
                {baseBalance} {baseAsset ? baseAsset.symbol : "?"}
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-2 gap-5 mt-1">
            <div className="col-span-1">
              <a
                href={`/dex.html?market=${
                  quoteAsset ? quoteAsset.symbol : "?"
                }_${baseAsset ? baseAsset.symbol : "?"}`}
              >
                <Card className="bg-card/60 backdrop-blur-xl border-[hsl(var(--accent-2)/0.2)] hover:border-[hsl(var(--accent-2)/0.4)] transition-colors">
                  <CardHeader>
                    <CardTitle className="dark:text-[hsl(var(--accent-2-fg))] text-[hsl(var(--accent-2-fg))]">{t("MarketOrder:tradeOnDexTitle")}</CardTitle>
                    <CardDescription className="text-muted-foreground">
                      {t("MarketOrder:market")}{" "}
                      {quoteAsset ? quoteAsset.symbol : "?"}/
                      {baseAsset ? baseAsset.symbol : "?"}
                      <br />
                      {t("MarketOrder:createNewLimitOrder")}
                      <br />
                      {t("MarketOrder:seekAdditionalMarketData")}
                    </CardDescription>
                  </CardHeader>
                </Card>
              </a>
            </div>
            <div className="col-span-1">
              <Card
                className="mb-3 bg-card/60 backdrop-blur-xl border-[hsl(var(--accent-danger)/0.2)] hover:border-[hsl(var(--accent-danger)/0.4)] cursor-pointer transition-colors"
                onClick={() => {
                  setCancelDialog(true);
                }}
              >
                <CardHeader>
                  <CardTitle className="text-[hsl(var(--accent-danger-fg))]">
                    {t("MarketOrder:cancelLimitOrderTitle")}
                  </CardTitle>
                  <CardDescription className="text-muted-foreground">
                    {t("MarketOrder:cancelLimitOrderDescription", {
                      limitOrderID: limitOrderID,
                    })}
                  </CardDescription>
                  <div className="flex items-center gap-1.5 mt-2 text-xs">
                    <Zap className="h-3 w-3 text-[hsl(var(--accent-danger-fg))]" strokeWidth={2.5} />
                    <span className="font-mono text-[hsl(var(--accent-danger-fg))]">{cancelFee ? cancelFee.toFixed(5) : "0.00000"} BTS</span>
                    <span className="text-muted-foreground">fee</span>
                  </div>
                </CardHeader>
              </Card>

              {cancelDialog ? (
                <DeepLinkDialog
                  operationNames={["limit_order_cancel"]}
                  username={usr.username}
                  usrChain={usr.chain}
                  userID={usr.id}
                  dismissCallback={setCancelDialog}
                  key={`CancellingLimitOrder_${limitOrderID}`}
                  headerText={t("MarketOrder:cancellingLimitOrderHeader", {
                    limitOrderID: limitOrderID,
                  })}
                  trxJSON={[
                    {
                      fee_paying_account: usr.id,
                      order: limitOrderID,
                      extensions: [],
                    },
                  ]}
                />
              ) : null}
            </div>
          </div>
        </div>

      </div>
    </>
  );
}
