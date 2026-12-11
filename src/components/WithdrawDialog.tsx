import React, { useState, useEffect, useMemo } from "react";
import { useForm, Controller } from "react-hook-form";

import { CalendarIcon } from "@radix-ui/react-icons";
import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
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
import HoverInfo from "@/components/common/HoverInfo.tsx";

import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  Avatar as Av,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Calendar } from "@/components/ui/calendar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { humanReadableFloat, trimPrice, blockchainFloat, assetAmountRegex } from "@/lib/common";
import { cn } from "@/lib/utils";

import { Avatar } from "./Avatar.tsx";
import AccountSearch from "./AccountSearch.tsx";

import DeepLinkDialog from "./common/DeepLinkDialog.tsx";
import AssetDropDown from "./Market/AssetDropDownCard.tsx";

import { Shield, ShieldCheck, Clock, CalendarDays, Coins, User, AlertTriangle, Info, Zap } from "lucide-react";

/** Asset summary entry from the `allAssets` content collection. */
interface AssetSummary {
  id: string;
  symbol: string;
  precision: number;
  bitasset_data_id?: string;
  [key: string]: unknown;
}

/** Account balance entry (`get_account_balances`). */
interface BalanceEntry {
  asset_id: string;
  amount: number;
  [key: string]: unknown;
}

/** Compressed market-list entry from the `marketData` content collection. */
interface MarketSearchAsset {
  id: string;
  s: string;
  u: string;
  p: number;
}

/** One fee-schedule entry (`fees.json` -> `{ id, data }` pairs). */
interface FeeScheduleEntry {
  id: number | string;
  data: { fee: number; [key: string]: unknown };
  [key: string]: unknown;
}

/** Account chosen via `AccountSearch`. */
interface ChosenAccount {
  id: string;
  name?: string;
}

interface CurrentUser {
  username: string;
  id: string;
  chain: string;
  referrer: string;
}

interface WithdrawDialogProps {
  usr: CurrentUser;
  assets: AssetSummary[];
  marketSearch?: MarketSearchAsset[];
  balances?: BalanceEntry[] | null;
  globalParams?: FeeScheduleEntry[];
  showDialog: boolean;
  setShowDialog: (open: boolean) => void;
  mode: "create" | "edit";
  _existingWithdrawPermissionID?: string;
  _targetUser?: ChosenAccount | null;
  _selectedAsset?: string | null;
  _transferAmount?: string | number | null;
  _withdrawalPeriodSec?: number;
  _periodsUntilExpiration?: number | string;
  _expiration?: string;
}

interface WithdrawFormValues {
  targetAccount: string;
  targetAsset: string;
  amountAvailable: string;
  withdrawAmount: string | number;
  withdrawalPeriodSec: number;
  periodsUntilExpiration: number;
  periodStartTime: string;
}

// @lat: [[ui-components#Account and wallet components]]
// Info icon with a hover tooltip, used in labels so helper text doesn't
// take up vertical space in the dialog.
function FieldInfoTip({ text }: { text?: React.ReactNode }) {
  if (!text) return null;
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex items-center justify-center rounded-full text-muted-foreground/60 hover:text-foreground transition-colors cursor-help shrink-0">
            <Info className="h-3.5 w-3.5" />
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" className="max-w-xs bg-card border-border text-foreground text-xs">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const hoursToSeconds: Record<string, number> = {
  "1hr": 3600,
  "6hrs": 21600,
  "12hrs": 43200,
  "24hrs": 86400,
  "7d": 604800,
  "14d": 1209600,
  "30d": 2592000,
  "6m": 15552000,
  "12m": 31104000,
};

// @lat: [[ui-components#Account and wallet components]]
export default function WithdrawPermissions(properties: WithdrawDialogProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const form = useForm<WithdrawFormValues>({
    defaultValues: {
      targetAccount: "",
      targetAsset: "",
      amountAvailable: "",
      withdrawAmount: 0,
      withdrawalPeriodSec: 3600,
      periodsUntilExpiration: 1,
      periodStartTime: "",
    },
  });

  const {
    // creating
    usr,
    assets,
    marketSearch,
    balances,
    globalParams,
    showDialog,
    setShowDialog,
    // state
    mode,
    // editing
    _existingWithdrawPermissionID,
    _targetUser,
    _selectedAsset,
    _transferAmount,
    _withdrawalPeriodSec,
    _periodsUntilExpiration,
    _expiration,
  } = properties;

  const [targetUser, setTargetUser] = useState(_targetUser || null);
  const [selectedAsset, setSelectedAsset] = useState(_selectedAsset || null);
  const [transferAmount, setTransferAmount] = useState<string | number | null>(
    _transferAmount || null
  );
  const [withdrawalPeriodSec, setWithdrawalPeriodSec] = useState(
    _withdrawalPeriodSec || 1
  );
  const [periodsUntilExpiration, setPeriodsUntilExpiration] = useState(
    _periodsUntilExpiration ? Math.round(_periodsUntilExpiration as number) : 1
  );

  useEffect(() => {
    if (mode && mode === "edit") {
      setTargetUser(_targetUser!);
      setSelectedAsset(_selectedAsset!);
      setTransferAmount(_transferAmount!);
      setWithdrawalPeriodSec(_withdrawalPeriodSec!);
      setPeriodsUntilExpiration(Math.round(_periodsUntilExpiration as number));
    }
  }, [
    mode,
    _targetUser,
    _selectedAsset,
    _transferAmount,
    _withdrawalPeriodSec,
    _periodsUntilExpiration,
  ]);

  const [openCreateWithdrawPermission, setOpenCreateWithdrawPermission] =
    useState(false); // deeplinkdialog create permission
  const [openEditWithdrawPermission, setOpenEditWithdrawPermission] =
    useState(false); // deeplinkdialog edit permission

  const [foundAsset, setFoundAsset] = useState<AssetSummary>();
  const found = useMemo(() => {
    if (selectedAsset) {
      return assets.filter((asset) => asset.symbol === selectedAsset);
    }
    return [];
  }, [selectedAsset, assets]);

  useEffect(() => {
    if (found && found.length) {
      setFoundAsset(found[0]);
    }
  }, [found]);

  const availableBalance = useMemo(() => {
    if (!foundAsset || !balances) {
      return null;
    }
    const entry = balances.find((x) => x.asset_id === foundAsset.id);
    return entry ? humanReadableFloat(entry.amount, foundAsset.precision) : 0;
  }, [foundAsset, balances]);

  // Network fee: withdraw_permission_create (25) / withdraw_permission_update (26)
  const fee = useMemo(() => {
    if (globalParams && globalParams.length) {
      const opId = mode === "edit" ? 26 : 25;
      const foundFee = globalParams.find(
        (x) => x.id === opId || x.id === String(opId)
      );
      return foundFee ? humanReadableFloat(foundFee.data.fee, 5) : 0;
    }
    return 0;
  }, [globalParams, mode]);

  // Enforce the chosen asset's precision if the asset is switched while an
  // amount with too many decimals is already entered.
  useEffect(() => {
    if (!foundAsset || typeof transferAmount !== "string") {
      return;
    }
    const parts = transferAmount.split(".");
    if (parts[1] && parts[1].length > foundAsset.precision) {
      const truncated =
        foundAsset.precision === 0
          ? parts[0]
          : `${parts[0]}.${parts[1].slice(0, foundAsset.precision)}`;
      setTransferAmount(truncated);
      form.setValue("withdrawAmount", truncated);
    }
  }, [foundAsset, transferAmount, form]);

  // Snap an over-balance amount back to the max after a moment (create only).
  useEffect(() => {
    if (mode === "edit") {
      return undefined;
    }
    const amount = parseFloat(transferAmount as string);
    if (
      !foundAsset ||
      availableBalance == null ||
      !(amount > 0) ||
      !(amount > parseFloat(availableBalance as unknown as string))
    ) {
      return undefined;
    }
    const timer = setTimeout(() => {
      const max = String(parseFloat(availableBalance as unknown as string));
      setTransferAmount(max);
      form.setValue("withdrawAmount", max);
    }, 800);
    return () => clearTimeout(timer);
  }, [mode, foundAsset, availableBalance, transferAmount, form]);

  const [targetUserDialogOpen, setTargetUserDialogOpen] = useState(false);

  useEffect(() => {
    if (targetUser) {
      // close dialog on target account selection
      setTargetUserDialogOpen(false);
    }
  }, [targetUser]);

  // Proposal dialog state
  const [expiryType, setExpiryType] = useState("now");

  const [expiry, setExpiry] = useState<Date | undefined>(() => {
    if (mode === "edit") {
      return new Date(_expiration!);
    }
    const now = new Date();
    const oneHour = 60 * 60 * 1000;
    return new Date(now.getTime() + oneHour);
  });

  const [date, setDate] = useState<Date | undefined>(
    mode === "edit"
      ? new Date(_expiration!)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  ); // Solely for the calendar component to display a date string

  useEffect(() => {
    if (expiryType === "specific" && date) {
      setExpiry(date);
    }
  }, [expiryType, date]);

  const periodStartTime = useMemo(() => {
    if (!expiry) {
      return null;
    }

    const secondsSinceEpoch = Math.floor(expiry.getTime() / 1000);
    return secondsSinceEpoch;
  }, [expiry]);

  return (
    <Dialog
      open={showDialog}
      onOpenChange={(open) => {
        setShowDialog(open);
      }}
    >
      <DialogTrigger asChild>
        <Button variant="default" size="icon" className="mr-2 w-full">
          {mode === "edit"
            ? t("WithdrawPermissions:edit_permission")
            : t("WithdrawPermissions:create_permission")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[750px] bg-card">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit"
              ? t("WithdrawDialog:editing")
              : t("WithdrawPermissions:create_permission_title")}
          </DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? t("WithdrawDialog:editingDescription")
              : t("WithdrawPermissions:create_permission_description")}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-3">
          <form
            onSubmit={form.handleSubmit(() => {
              if (mode === "edit") {
                setOpenEditWithdrawPermission(true);
              } else {
                setOpenCreateWithdrawPermission(true);
              }
            })}
          >
            <FieldGroup>
              <Controller
                name="targetAccount"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <HoverInfo
                      content={
                        !targetUser || !targetUser.name
                          ? t("WithdrawPermissions:targetAccountDescription")
                          : t(
                              "WithdrawPermissions:targetAccountDescriptionWithName",
                              {
                                name: targetUser.name,
                              }
                            )
                      }
                      header={t("WithdrawPermissions:targetAccount")}
                    />
                    <div className="grid grid-cols-8 mt-4">
                      <div className="col-span-1 flex items-center justify-center">
                        {targetUser && targetUser.name ? (
                          <Avatar
                            size={40}
                            name={targetUser.name}
                            extra="Target"
                            expression={{
                              eye: "normal",
                              mouth: "open",
                            }}
                            colors={[
                              "#92A1C6",
                              "#146A7C",
                              "#F0AB3D",
                              "#C271B4",
                              "#C20D90",
                            ]}
                          />
                        ) : (
                          <Av>
                            <AvatarFallback>?</AvatarFallback>
                          </Av>
                        )}
                      </div>
                      <div className="col-span-5">
                        <Input
                          {...field}
                          disabled
                          placeholder={
                            targetUser && targetUser.name
                              ? `${targetUser.name} (${targetUser.id})`
                              : "Bitshares account (1.2.x)"
                          }
                          className="mb-1 mt-1"
                        />
                      </div>
                      <div className="col-span-2">
                        {mode === "create" ? (
                          <Dialog
                            open={targetUserDialogOpen}
                            onOpenChange={(open) => {
                              setTargetUserDialogOpen(open);
                            }}
                          >
                            <DialogTrigger asChild>
                              <Button variant="outline" className="ml-3 mt-1">
                                {targetUser
                                  ? t("Transfer:changeTarget")
                                  : t("Transfer:provideTarget")}
                              </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[375px] bg-card">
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
                                <DialogDescription>
                                  {t("Transfer:searchingForAccount")}
                                </DialogDescription>
                              </DialogHeader>
                              <AccountSearch
                                chain={
                                  usr && usr.chain ? usr.chain : "bitshares"
                                }
                                excludedUsers={
                                  usr && usr.username && usr.username.length
                                    ? [usr]
                                    : []
                                }
                                setChosenAccount={setTargetUser}
                              />
                            </DialogContent>
                          </Dialog>
                        ) : (
                          <Button
                            disabled
                            variant="outline"
                            className="ml-3 mt-1"
                          >
                            {t("Transfer:changeTarget")}
                          </Button>
                        )}
                      </div>
                    </div>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />

              <Controller
                name="targetAsset"
                control={form.control}
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid}>
                    <HoverInfo
                      content={t(
                        "WithdrawPermissions:limitedAssetsToWithdraw_description"
                      )}
                      header={t("WithdrawPermissions:limitedAssetsToWithdraw")}
                    />
                    <div className="grid grid-cols-8 mt-4">
                      <div className="col-span-1 ml-5">
                        {!selectedAsset || !foundAsset ? (
                          <Av>
                            <AvatarFallback>?</AvatarFallback>
                          </Av>
                        ) : null}
                        {foundAsset ? (
                          <Av>
                            <AvatarFallback>
                              <div className="text-sm">
                                {foundAsset.bitasset_data_id ? "MPA" : "UIA"}
                              </div>
                            </AvatarFallback>
                          </Av>
                        ) : null}
                      </div>
                      <div className="col-span-5">
                        {!selectedAsset || !foundAsset ? (
                          <Input
                            {...field}
                            disabled
                            placeholder="Bitshares asset (1.3.x)"
                            className="mb-1 mt-1"
                          />
                        ) : null}
                        {foundAsset ? (
                          <Input
                            {...field}
                            disabled
                            placeholder={`${foundAsset.symbol} (${foundAsset.id})`}
                            className="mb-1 mt-1"
                          />
                        ) : null}
                      </div>
                      <div className="col-span-2 mt-1 ml-3">
                        <AssetDropDown
                          assetSymbol={selectedAsset ?? ""}
                          assetData={null}
                          storeCallback={setSelectedAsset}
                          otherAsset={null}
                          marketSearch={marketSearch}
                          type={null}
                          chain={usr && usr.chain ? usr.chain : "bitshares"}
                          balances={balances}
                          initialMode="balances"
                          balancesOnly
                        />
                      </div>
                    </div>
                    <FieldError>
                      {foundAsset &&
                      balances &&
                      !balances.map((x) => x.asset_id).includes(foundAsset.id)
                        ? t("Transfer:noAssetInAccount", {
                            username: usr.username,
                          })
                        : null}
                    </FieldError>
                    {fieldState.invalid && (
                      <FieldError errors={[fieldState.error]} />
                    )}
                  </Field>
                )}
              />

              <div className="grid grid-cols-2 gap-3">
                {selectedAsset && targetUser ? (
                  <Controller
                    name="amountAvailable"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <HoverInfo
                          header={t("WithdrawDialog:amountAvailable")}
                          content={t(
                            "WithdrawDialog:amountAvailableDescription"
                          )}
                        />
                        <Input
                          {...field}
                          disabled
                          value={
                            foundAsset &&
                            balances &&
                            balances.find((x) => x.asset_id === foundAsset.id)
                              ? `${humanReadableFloat(
                                  balances.find(
                                    (x) => x.asset_id === foundAsset.id
                                  )!.amount,
                                  foundAsset.precision
                                )} ${foundAsset.symbol}`
                              : "0"
                          }
                          className="mb-1"
                        />
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )}
                  />
                ) : null}

                {selectedAsset && targetUser ? (
                  <Controller
                    name="withdrawAmount"
                    control={form.control}
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid}>
                        <HoverInfo
                          content={t(
                            "WithdrawDialog:withdrawAmountLimitDescription"
                          )}
                          header={t("WithdrawDialog:withdrawAmountLimitHeader")}
                        />
                        <Input
                          {...field}
                          type="number"
                          value={transferAmount!}
                          placeholder={transferAmount as string}
                          className="mb-1"
                          onChange={(event) => {
                            let input = event.target.value;
                            const regex = assetAmountRegex(
                              foundAsset || { precision: 2 }
                            );
                            if (regex.test(input)) {
                              if (input === "0" || input === "0.") {
                                setTransferAmount(input);
                              } else if (input.startsWith(".")) {
                                let newValue = `0.${input.split(".")[1]}`;
                                setTransferAmount(newValue);
                              } else if (
                                input.startsWith("0") &&
                                !input.startsWith("0.")
                              ) {
                                input = input.replace(/^0+/, "");
                                setTransferAmount(input);
                              } else {
                                setTransferAmount(input);
                              }
                              field.onChange(input);
                            }
                          }}
                        />
                        {fieldState.invalid && (
                          <FieldError errors={[fieldState.error]} />
                        )}
                      </Field>
                    )}
                  />
                ) : null}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Controller
                  name="withdrawalPeriodSec"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <HoverInfo
                        content={t(
                          "WithdrawPermissions:withdrawal_period_sec_description"
                        )}
                        header={t("WithdrawPermissions:withdrawal_period_sec")}
                      />
                      <Select
                        onValueChange={(value) => {
                          setWithdrawalPeriodSec(hoursToSeconds[value]);
                          field.onChange(hoursToSeconds[value]);
                        }}
                        value={
                          Object.keys(hoursToSeconds).find(
                            (key) => hoursToSeconds[key] === withdrawalPeriodSec
                          ) ||
                          Object.keys(hoursToSeconds).reduce((prev, curr) => {
                            return Math.abs(
                              hoursToSeconds[curr] - withdrawalPeriodSec
                            ) <
                              Math.abs(
                                hoursToSeconds[prev] - withdrawalPeriodSec
                              )
                              ? curr
                              : prev;
                          }, Object.keys(hoursToSeconds)[0])
                        }
                      >
                        <SelectTrigger className="mb-3 mt-1 w-full">
                          <SelectValue
                            placeholder={
                              Object.keys(hoursToSeconds).find((key) => {
                                return (
                                  hoursToSeconds[key] === withdrawalPeriodSec
                                );
                              }) || "1hr"
                            }
                          />
                        </SelectTrigger>
                        <SelectContent className="bg-card">
                          <SelectItem value="1hr">
                            {t("WithdrawDialog:1hr")}
                          </SelectItem>
                          <SelectItem value="6hrs">
                            {t("WithdrawDialog:6hrs")}
                          </SelectItem>
                          <SelectItem value="12hrs">
                            {t("WithdrawDialog:12hrs")}
                          </SelectItem>
                          <SelectItem value="24hrs">
                            {t("WithdrawDialog:24hrs")}
                          </SelectItem>
                          <SelectItem value="7d">
                            {t("WithdrawDialog:7d")}
                          </SelectItem>
                          <SelectItem value="14d">
                            {t("WithdrawDialog:14d")}
                          </SelectItem>
                          <SelectItem value="30d">
                            {t("WithdrawDialog:30d")}
                          </SelectItem>
                          <SelectItem value="6m">
                            {t("WithdrawDialog:6m")}
                          </SelectItem>
                          <SelectItem value="12m">
                            {t("WithdrawDialog:12m")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
                <Controller
                  name="periodsUntilExpiration"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <HoverInfo
                        content={t(
                          "WithdrawPermissions:periods_until_expiration_description"
                        )}
                        header={t(
                          "WithdrawPermissions:periods_until_expiration"
                        )}
                      />
                      <Input
                        {...field}
                        type="number"
                        value={periodsUntilExpiration}
                        onChange={(e) => {
                          const value = Math.floor(Number(e.target.value));
                          setPeriodsUntilExpiration(value);
                          field.onChange(value);
                        }}
                        placeholder={String(periodsUntilExpiration)}
                        min={1}
                        className="mb-3 mt-1"
                      />
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 gap-3">
                <HoverInfo
                  content={t(
                    "WithdrawPermissions:period_start_time_description"
                  )}
                  header={t("WithdrawPermissions:period_start_time")}
                />
                <Controller
                  name="periodStartTime"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid}>
                      <div className="grid grid-cols-2 gap-3">
                      <Select
                        value={expiryType}
                        onValueChange={(selectedExpiry) => {
                          setExpiryType(selectedExpiry);
                          const oneHour = 60 * 60 * 1000;
                          const oneDay = 24 * oneHour;
                          if (selectedExpiry !== "specific") {
                            const now = new Date();
                            let expiryDate;
                            if (selectedExpiry === "now") {
                              expiryDate = now;
                            } else if (selectedExpiry === "1hr") {
                              expiryDate = new Date(now.getTime() + oneHour);
                            } else if (selectedExpiry === "12hr") {
                              const duration = oneHour * 12;
                              expiryDate = new Date(now.getTime() + duration);
                            } else if (selectedExpiry === "24hr") {
                              const duration = oneDay;
                              expiryDate = new Date(now.getTime() + duration);
                            } else if (selectedExpiry === "7d") {
                              const duration = oneDay * 7;
                              expiryDate = new Date(now.getTime() + duration);
                            } else if (selectedExpiry === "30d") {
                              const duration = oneDay * 30;
                              expiryDate = new Date(now.getTime() + duration);
                            }

                            if (expiryDate) {
                              setDate(expiryDate);
                              field.onChange(expiryDate);
                            }
                          } else if (selectedExpiry === "specific") {
                            setExpiry(undefined);
                          }
                        }}
                      >
                        <SelectTrigger className="mb-3 mt-1 w-full">
                          <SelectValue placeholder={String(expiry)} />
                        </SelectTrigger>
                        <SelectContent className="bg-card">
                          <SelectItem value="now">
                            {t("WithdrawPermissions:now")}
                          </SelectItem>
                          <SelectItem value="1hr">
                            {t("LimitOrderCard:expiry.1hr")}
                          </SelectItem>
                          <SelectItem value="12hr">
                            {t("LimitOrderCard:expiry.12hr")}
                          </SelectItem>
                          <SelectItem value="24hr">
                            {t("LimitOrderCard:expiry.24hr")}
                          </SelectItem>
                          <SelectItem value="7d">
                            {t("LimitOrderCard:expiry.7d")}
                          </SelectItem>
                          <SelectItem value="30d">
                            {t("LimitOrderCard:expiry.30d")}
                          </SelectItem>
                          <SelectItem value="specific">
                            {t("LimitOrderCard:expiry.specific")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                      {expiryType === "specific" ? (
                        <Dialog>
                          <DialogTrigger asChild>
                              <Button
                                variant={"outline"}
                                className={cn(
                                  "w-full mt-1 justify-start text-left font-normal",
                                  !date && "text-muted-foreground"
                                )}
                              >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {date ? (
                                format(date, "PPP")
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
                              selected={date}
                              onSelect={(e) => {
                                const parsedDate = new Date(e as Date);
                                const now = new Date();
                                if (parsedDate < now) {
                                  setDate(
                                    new Date(
                                      Date.now() + 1 * 24 * 60 * 60 * 1000
                                    )
                                  );
                                  return;
                                }
                                setDate(e);
                                field.onChange(e);
                              }}
                              initialFocus
                            />
                          </DialogContent>
                        </Dialog>
                      ) : null}
                      </div>
                      {fieldState.invalid && (
                        <FieldError errors={[fieldState.error]} />
                      )}
                    </Field>
                  )}
                />
              </div>

              {fee ? (
                <div className="rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-[hsl(var(--accent-1)/0.05)] p-3 mt-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[hsl(var(--accent-1-fg))]">
                      <Zap className="h-3 w-3" strokeWidth={2.5} />
                      {t("WithdrawDialog:feeLabel")}
                      <FieldInfoTip text={t("WithdrawDialog:feeDesc")} />
                    </span>
                    {usr && usr.id && usr.id === usr.referrer ? (
                      <TooltipProvider delayDuration={300}>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="font-mono text-sm tabular-nums text-[hsl(var(--accent-1-fg))] cursor-help">
                              {fee}{" "}
                              {usr.chain === "bitshares" ? "BTS" : "TEST"}
                            </span>
                          </TooltipTrigger>
                          <TooltipContent side="top" className="bg-card border-border text-foreground text-xs">
                            {t("WithdrawDialog:feeRebate", {
                              rebate: trimPrice(fee * 0.8, 5),
                              symbol:
                                usr.chain === "bitshares" ? "BTS" : "TEST",
                            })}
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : (
                      <span className="font-mono text-sm tabular-nums text-[hsl(var(--accent-1-fg))]">
                        {fee}{" "}
                        {usr.chain === "bitshares" ? "BTS" : "TEST"}
                      </span>
                    )}
                  </div>
                </div>
              ) : null}

              {targetUser &&
              transferAmount &&
              foundAsset &&
              withdrawalPeriodSec &&
              periodsUntilExpiration &&
              periodStartTime ? (
                <Button type="submit" variant="outline" className="mt-4">
                  {t("WithdrawPermissions:submit")}
                </Button>
              ) : (
                <Button disabled variant="outline" className="mt-4">
                  {t("WithdrawPermissions:submit")}
                </Button>
              )}

              {openCreateWithdrawPermission ? (
                <DeepLinkDialog
                  operationNames={
                    mode === "edit"
                      ? ["withdraw_permission_update"]
                      : ["withdraw_permission_create"]
                  }
                  username={usr && usr.username ? usr.username : ""}
                  usrChain={usr && usr.chain ? usr.chain : "bitshares"}
                  userID={usr.id}
                  dismissCallback={setOpenCreateWithdrawPermission}
                  key={`CreatingWithdrawPermission`}
                  headerText={
                    mode === "edit"
                      ? t("WithdrawPermissions:editWithdrawPermissionHeader")
                      : t("WithdrawPermissions:createWithdrawPermissionHeader")
                  }
                  trxJSON={[
                    {
                      withdraw_from_account: usr.id,
                      authorized_account: targetUser!.id,
                      withdrawal_limit: {
                        amount: blockchainFloat(
                          transferAmount as number,
                          foundAsset!.precision
                        ),
                        asset_id: foundAsset!.id,
                      },
                      withdrawal_period_sec: withdrawalPeriodSec,
                      periods_until_expiration: periodsUntilExpiration,
                      period_start_time: periodStartTime,
                    },
                  ]}
                />
              ) : null}

              {openEditWithdrawPermission ? (
                <DeepLinkDialog
                  operationNames={["withdraw_permission_update"]}
                  username={usr && usr.username ? usr.username : ""}
                  usrChain={usr && usr.chain ? usr.chain : "bitshares"}
                  userID={usr.id}
                  dismissCallback={setOpenEditWithdrawPermission}
                  key={`EditingWithdrawPermission`}
                  headerText={t(
                    "WithdrawPermissions:editWithdrawPermissionHeader"
                  )}
                  trxJSON={[
                    {
                      withdraw_from_account: usr.id,
                      authorized_account: targetUser!.id,
                      withdrawal_limit: {
                        amount: blockchainFloat(
                          transferAmount as number,
                          foundAsset!.precision
                        ),
                        asset_id: foundAsset!.id,
                      },
                      permission_to_update: _existingWithdrawPermissionID,
                      withdrawal_period_sec: withdrawalPeriodSec,
                      periods_until_expiration: periodsUntilExpiration,
                      period_start_time: periodStartTime,
                    },
                  ]}
                />
              ) : null}
            </FieldGroup>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
