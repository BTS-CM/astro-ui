import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
  memo,
} from "react";
import { List } from "react-window";
import type { ListProps, RowComponentProps } from "react-window";
import type { TFunction } from "i18next";
import type { UseFormReturn } from "react-hook-form";
import type { ChainObject, CreditDeal } from "@/types/chain";
// react-window v2 types are stricter than the v1-style usage here
type LegacyListProps<RowProps extends object> = Omit<
  ListProps<RowProps>,
  "rowComponent"
> & {
  height?: number | string;
  width?: number | string;
  rowComponent?: React.ComponentType<RowComponentProps<RowProps>>;
};
const ListAny = List as <RowProps extends object>(
  props: LegacyListProps<RowProps>
) => React.ReactElement;
import { useForm, Controller } from "react-hook-form";
import { useStore } from "@nanostores/react";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";
import { Coins, ShieldAlert, AlertTriangle, Repeat, FileSignature, ChevronDown, User, Wallet, HandCoins, Lock, Percent, Receipt, Zap, Info } from "lucide-react";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

import {
  Field,
  FieldGroup,
  FieldLabel,
  FieldContent,
  FieldError,
} from "@/components/ui/field";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { $currentUser } from "@/stores/users.ts";
import { $currentNodeUrl } from "@/stores/node.ts";

import { useInitCache } from "@/nanoeffects/Init.ts";
import { createUserBalancesStore } from "@/nanoeffects/UserBalances.ts";
import type { AccountBalanceAmount } from "@/nanoeffects/UserBalances.ts";
import { createBorrowerDealsStore } from "@/nanoeffects/BorrowerDeals.ts";
import { createLenderDealsStore } from "@/nanoeffects/LenderDeals.ts";
import { createObjectStore } from "@/nanoeffects/Objects.ts";

import {
  blockchainFloat,
  humanReadableFloat,
  assetAmountRegex,
} from "@/lib/common.ts";

import DeepLinkDialog from "./common/DeepLinkDialog.tsx";
import { Avatar } from "./Avatar.tsx";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/** Credit deal with the fields the node returns beyond the shared shape. */
interface CreditDealEntry extends CreditDeal {
  fee_rate: number;
  auto_repay?: number;
}

/** Asset summary entry from the `allAssets` content collection. */
interface AssetSummary {
  id: string;
  symbol: string;
  precision: number;
  [key: string]: unknown;
}

/** Liquidity pool summary from the `pools` content collection. */
interface PoolSummary {
  id: string;
  asset_a_symbol: string;
  asset_b_symbol: string;
  [key: string]: unknown;
}

/** Account balance row. */
interface BalanceEntry {
  asset_id: string;
  amount: string | number;
  [key: string]: unknown;
}

/** One fee-schedule entry (`fees.json` -> `{ id, data }` pairs). */
interface FeeScheduleEntry {
  id: number | string;
  data?: { fee?: number; [key: string]: unknown } | null;
  [key: string]: unknown;
}

/** Sort/filter controls for one deal tab. */
interface DealControlsState {
  sort: string;
  debt: string;
  collateral: string;
  party: string;
}

/** One row of the aggregate summary lists. */
interface SummaryEntry {
  amount: string | number;
  symbol: string;
  assetId: string;
}

/** Fields tracked by the repay form. */
interface CreditDealForm {
  account: string;
  repayAmount?: string;
}

type CurrentUser = ReturnType<typeof $currentUser.get>;

interface DealControlsProps {
  deals: CreditDealEntry[];
  assets: AssetSummary[];
  accountNames: Record<string, string>;
  controls: DealControlsState;
  onChange: (patch: Partial<DealControlsState>) => void;
  onClear: () => void;
  t: TFunction;
  partyKey: "offer_owner" | "borrower";
  partyLabel: string;
}

interface CreditDealsCommonRowProps {
  style: React.CSSProperties;
  res: CreditDealEntry;
  type: "borrower" | "lender";
  assets: AssetSummary[];
  usrBalances?: BalanceEntry[] | null;
  fee: number;
  t: TFunction;
  usr: CurrentUser;
  form: UseFormReturn<CreditDealForm>;
  accountNames: Record<string, string>;
  pools: PoolSummary[];
}

interface CreditDealsPartyRowProps {
  borrowerDeals?: CreditDealEntry[];
  lenderDeals?: CreditDealEntry[];
  assets: AssetSummary[];
  usrBalances?: BalanceEntry[] | null;
  fee: number;
  t: TFunction;
  usr: CurrentUser;
  form: UseFormReturn<CreditDealForm>;
  accountNames: Record<string, string>;
  pools: PoolSummary[];
}

interface CreditDealsSummaryRowProps {
  rows: SummaryEntry[];
}

interface CreditDealsSummarySectionProps {
  title: string;
  rows: SummaryEntry[];
}

interface CreditDealsProps {
  _assetsBTS: AssetSummary[];
  _assetsTEST: AssetSummary[];
  _globalParamsBTS: FeeScheduleEntry[];
  _globalParamsTEST: FeeScheduleEntry[];
  _poolsBTS: PoolSummary[];
  _poolsTEST: PoolSummary[];
}

// @lat: [[ui-components#DeFi components]]
function autoRepayBadgeLabel(t: TFunction, value: number | undefined) {
  if (value === 0) return t("CreditOffer:cardContent.noAutoRepayment");
  if (value === 1) return t("CreditOffer:cardContent.onlyFullRepayment");
  if (value === 2) return t("CreditOffer:cardContent.allowPartialRepayment");
  return null;
}

// @lat: [[ui-components#DeFi components]]
function dealIdNumber(deal: CreditDealEntry | undefined) {
  return parseInt(((deal && deal.id) || "").split(".")[2] || "0", 10);
}

// @lat: [[ui-components#DeFi components]]
function dealTimeLeft(deal: CreditDealEntry) {
  return new Date(deal.latest_repay_time).getTime() - Date.now();
}

// @lat: [[ui-components#DeFi components]]
function dealFeeHuman(deal: CreditDealEntry, assets: AssetSummary[]) {
  const found = (assets ?? []).find((x) => x.id === deal.debt_asset);
  if (!found) return 0;
  return (
    (Number(humanReadableFloat(deal.debt_amount as number, found.precision)) *
      deal.fee_rate) /
    1000000
  );
}

// @lat: [[ui-components#DeFi components]]
function applyDealSort(
  deals: CreditDealEntry[],
  sort: string,
  assets: AssetSummary[]
): CreditDealEntry[] {
  const arr = [...deals];
  const tie = (a: CreditDealEntry, b: CreditDealEntry) =>
    dealIdNumber(a) - dealIdNumber(b);
  switch (sort) {
    case "deal-id-asc":
      arr.sort((a, b) => dealIdNumber(a) - dealIdNumber(b));
      break;
    case "deal-desc":
      arr.sort((a, b) => dealIdNumber(b) - dealIdNumber(a));
      break;
    case "time-asc":
      arr.sort((a, b) => dealTimeLeft(a) - dealTimeLeft(b) || tie(a, b));
      break;
    case "time-desc":
      arr.sort((a, b) => dealTimeLeft(b) - dealTimeLeft(a) || tie(a, b));
      break;
    case "fee-asc":
      arr.sort(
        (a, b) => dealFeeHuman(a, assets) - dealFeeHuman(b, assets) || tie(a, b)
      );
      break;
    case "fee-desc":
      arr.sort(
        (a, b) => dealFeeHuman(b, assets) - dealFeeHuman(a, assets) || tie(a, b)
      );
      break;
    default:
      break;
  }
  return arr;
}

const defaultTabControls: DealControlsState = {
  sort: "deal-desc",
  debt: "all",
  collateral: "all",
  party: "all",
};

const DealControls = memo(function DealControls({
  deals,
  assets,
  accountNames,
  controls,
  onChange,
  onClear,
  t,
  partyKey,
  partyLabel,
}: DealControlsProps) {
  const debtOptions = useMemo(() => {
    const ids: string[] = Array.from(
      new Set((deals ?? []).map((d) => d.debt_asset).filter(Boolean))
    );
    return ids
      .map((id) => {
        const found = (assets ?? []).find((a) => a.id === id);
        return { value: id, label: found ? `${found.symbol} (${id})` : id };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [deals, assets]);

  const collateralOptions = useMemo(() => {
    const ids: string[] = Array.from(
      new Set((deals ?? []).map((d) => d.collateral_asset).filter(Boolean))
    );
    return ids
      .map((id) => {
        const found = (assets ?? []).find((a) => a.id === id);
        return { value: id, label: found ? `${found.symbol} (${id})` : id };
      })
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [deals, assets]);

  const partyOptions = useMemo(() => {
    const ids: string[] = Array.from(
      new Set((deals ?? []).map((d) => d[partyKey]).filter(Boolean))
    );
    return ids
      .map((id) => ({
        value: id,
        label:
          accountNames && accountNames[id]
            ? `${accountNames[id]} (${id})`
            : id,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [deals, partyKey, accountNames]);

  const hasActiveFilters =
    controls.debt !== "all" ||
    controls.collateral !== "all" ||
    controls.party !== "all";

  const selectCls =
    "border-[hsl(var(--accent-1)/0.2)] bg-card/60 focus:ring-[hsl(var(--accent-1)/0.4)]";
  const captionCls =
    "px-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70";

  return (
    <div className="mb-3 flex flex-wrap items-end gap-2 px-2">
      <div className="flex min-w-[150px] flex-1 flex-col gap-1">
        <span className={captionCls}>{t("CreditDeals:sortLabel")}</span>
        <Select
          value={controls.sort}
          onValueChange={(v) => onChange({ sort: v })}
        >
          <SelectTrigger className={selectCls}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="deal-desc">
              {t("CreditDeals:sortDealIdDesc")}
            </SelectItem>
            <SelectItem value="deal-id-asc">
              {t("CreditDeals:sortDealIdAsc")}
            </SelectItem>
            <SelectItem value="time-asc">
              {t("CreditDeals:sortTimeAsc")}
            </SelectItem>
            <SelectItem value="time-desc">
              {t("CreditDeals:sortTimeDesc")}
            </SelectItem>
            <SelectItem value="fee-asc">
              {t("CreditDeals:sortFeeAsc")}
            </SelectItem>
            <SelectItem value="fee-desc">
              {t("CreditDeals:sortFeeDesc")}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex min-w-[150px] flex-1 flex-col gap-1">
        <span className={captionCls}>{t("CreditDeals:filterDebt")}</span>
        <Select
          value={controls.debt}
          onValueChange={(v) => onChange({ debt: v })}
        >
          <SelectTrigger className={selectCls}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("CreditDeals:filterAll")}</SelectItem>
            {debtOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex min-w-[150px] flex-1 flex-col gap-1">
        <span className={captionCls}>{t("CreditDeals:filterCollateral")}</span>
        <Select
          value={controls.collateral}
          onValueChange={(v) => onChange({ collateral: v })}
        >
          <SelectTrigger className={selectCls}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("CreditDeals:filterAll")}</SelectItem>
            {collateralOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex min-w-[150px] flex-1 flex-col gap-1">
        <span className={captionCls}>{partyLabel}</span>
        <Select
          value={controls.party}
          onValueChange={(v) => onChange({ party: v })}
        >
          <SelectTrigger className={selectCls}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("CreditDeals:filterAll")}</SelectItem>
            {partyOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {hasActiveFilters ? (
        <Button variant="outline" onClick={onClear} className="shrink-0">
          {t("CreditDeals:clearFilters")}
        </Button>
      ) : null}
    </div>
  );
});

const CreditDealsCommonRow = memo(function CreditDealsCommonRow({ style, res, type, assets, usrBalances, fee, t, usr, form, accountNames, pools }: CreditDealsCommonRowProps) {
  const debtAsset = assets.find((x) => x.id === res.debt_asset);
  const collateralAsset = assets.find((x) => x.id === res.collateral_asset);
  const counterpartyId = type === "borrower" ? res.offer_owner : res.borrower;
  const counterpartyName = accountNames?.[counterpartyId];
  const counterpartyLabel = counterpartyName ? `${counterpartyName} (${counterpartyId})` : counterpartyId;
  const swapPool = useMemo(() => {
    if (!pools || !pools.length || !debtAsset || !collateralAsset) return null;
    return (
      pools.find((p) => {
        const a = p.asset_a_symbol;
        const b = p.asset_b_symbol;
        return (
          (a === debtAsset.symbol && b === collateralAsset.symbol) ||
          (a === collateralAsset.symbol && b === debtAsset.symbol)
        );
      }) ?? null
    );
  }, [pools, debtAsset, collateralAsset]);
  const dexHref = debtAsset && collateralAsset ? `/dex.html?market=${debtAsset.symbol}_${collateralAsset.symbol}` : "/dex.html";
  const instantTradeHref = debtAsset && collateralAsset ? `/instant_trade.html?market=${debtAsset.symbol}_${collateralAsset.symbol}` : "/instant_trade.html";
  const swapHref = swapPool ? `/swap.html?pool=${swapPool.id}` : null;
  const borrowedAmount = debtAsset ? humanReadableFloat(res.debt_amount as number, debtAsset.precision) : 0;
  const collateralAmount = collateralAsset ? humanReadableFloat(res.collateral_amount as number, collateralAsset.precision) : 0;
  const latestRepayTime = new Date(res?.latest_repay_time);
  const currentTime = new Date();
  const diffInMilliseconds = latestRepayTime.getTime() - currentTime.getTime();
  // Pre-existing quirk: `toFixed` yields a string, compared/coerced as a number.
  const diffInHours = (diffInMilliseconds / (1000 * 60 * 60)).toFixed(2) as unknown as number;
  let remainingTime = "";
  if (diffInHours < 24) {
    remainingTime = ` ${diffInHours} hours`;
  } else {
    const fracturedTime = (diffInHours / 24).toString().split(".");
    const days = fracturedTime[0];
    const hours = parseFloat(`0.${(diffInHours / 24).toString().split(".")[1]}`) * 24;
    const minutes = parseFloat(`0.${hours.toString().split(".")[1]}`) * 60;
    remainingTime = ` ${days} days ${hours.toFixed(0)} hours ${minutes.toFixed(0)} mins`;
  }
  const [openRepay, setOpenRepay] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [finalRepayAmount, setFinalRepayAmount] = useState<string | number>();
  const redeemCollateral = useMemo(() => {
    if (finalRepayAmount && borrowedAmount && collateralAmount) {
      return (finalRepayAmount as number / borrowedAmount) * collateralAmount;
    }
  }, [finalRepayAmount, borrowedAmount, collateralAmount]);
  const loanFee = useMemo(() => {
    if (finalRepayAmount && res && debtAsset) {
      return ((finalRepayAmount as number / 100) * (res.fee_rate / 10000)).toFixed(debtAsset.precision);
    }
    return 0;
  }, [finalRepayAmount, res, debtAsset]);
  const finalRepayment = useMemo(() => {
    if (finalRepayAmount && loanFee && debtAsset) {
      return (parseFloat(finalRepayAmount as string) + parseFloat(loanFee as string)).toFixed(debtAsset.precision);
    }
    return 0;
  }, [finalRepayAmount, loanFee, debtAsset]) as unknown as number;
  const debtAssetBalance = useMemo(() => {
    if (usrBalances && usrBalances.length && debtAsset) {
      const foundBalance = usrBalances.find((x) => x.asset_id === debtAsset.id);
      if (foundBalance)
        return humanReadableFloat(foundBalance.amount as number, debtAsset.precision);
    }
    return 0;
  }, [usrBalances, debtAsset]);
  const [inputValue, setInputValue] = useState<string | number>();
  const [debouncedInputValue, setDebouncedInputValue] = useState<string | number>();
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedInputValue(inputValue), 1000);
    return () => clearTimeout(timer);
  }, [inputValue]);
  useEffect(() => {
    if (!debouncedInputValue || !borrowedAmount || !debtAsset) return;
    const minAmount = humanReadableFloat(1, debtAsset.precision);
    if (debouncedInputValue as number > borrowedAmount) {
      setFinalRepayAmount(borrowedAmount);
      setInputValue(borrowedAmount);
    } else if (debouncedInputValue as number < minAmount) {
      setFinalRepayAmount(minAmount);
      setInputValue(minAmount);
    } else if (debouncedInputValue.toString().split(".").length > 1 && debouncedInputValue.toString().split(".")[1].length > debtAsset.precision) {
      const fixedValue = parseFloat(debouncedInputValue as string).toFixed(debtAsset.precision);
      setFinalRepayAmount(fixedValue);
      setInputValue(fixedValue);
    } else {
      setFinalRepayAmount(debouncedInputValue);
    }
  }, [debouncedInputValue, borrowedAmount, debtAsset]);
  const idSuffix = useMemo(() => (res?.id || "id").toString().replace(/\./g, "-"), [res?.id]);
  if (!debtAsset || !collateralAsset) return null;
  return (
    <div style={{ ...style, paddingBottom: 6, overflow: "hidden" }} key={`acard-${res.id}`}>
      <div className="ml-2 mr-2 relative overflow-hidden rounded-xl border border-[hsl(var(--accent-1)/0.15)] bg-card/60 backdrop-blur-xl shadow-md shadow-[color:hsl(var(--accent-1)/0.1)] hover:border-[hsl(var(--accent-1)/0.25)] hover:shadow-[color:hsl(var(--accent-1)/0.15)] transition-all duration-300 pb-2">
        <div className="p-3 pb-1">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold leading-none tracking-tight bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] bg-clip-text text-transparent">{t("CreditDeals:dealNo")}{res.id.replace("1.22.", "")}{t("CreditDeals:with")}{counterpartyLabel}</h3>
            {autoRepayBadgeLabel(t, res.auto_repay) ? (
              <Badge variant={res.auto_repay === 0 ? "secondary" : "default"} className="shrink-0 gap-1">
                <Repeat className="h-3 w-3" />
                {autoRepayBadgeLabel(t, res.auto_repay)}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground mt-1">{type === "borrower" ? t("CreditDeals:borrowed") : t("CreditDeals:lent")}:<b>{` ${borrowedAmount} ${debtAsset.symbol}`} ({res.debt_asset})</b><br />{t("CreditDeals:loanCollateral")}<b>{` ${collateralAmount} ${collateralAsset.symbol}`} ({res.collateral_asset})</b><br />{type === "borrower" ? t("CreditDeals:borrower") : t("CreditDeals:lender")}:<b>{` ${((borrowedAmount * res.fee_rate) / 1000000).toFixed(debtAsset.precision)} ${debtAsset.symbol} (${res.fee_rate / 10000}%)`}</b><br />{t("CreditDeals:remainingTime")}<b>{remainingTime} ({res.latest_repay_time})</b></p>
        </div>
        {type === "borrower" ? (
          <div className="px-3 pb-0 mt-2 flex flex-wrap gap-2">
            <Button className="bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:from-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] hover:brightness-110 hover:shadow-lg hover:shadow-[color:hsl(var(--accent-1)/0.5)] hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer" onClick={() => setOpenRepay(true)}>{t("CreditDeals:repayLoan")}</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button className="bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:from-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] hover:brightness-110 hover:shadow-lg hover:shadow-[color:hsl(var(--accent-1)/0.5)] hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer">{t("CreditDeals:buy", { symbol: debtAsset.symbol })}<ChevronDown className="h-4 w-4" /></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                <DropdownMenuItem asChild className="cursor-pointer hover:bg-[hsl(var(--accent-1)/0.12)] hover:text-[hsl(var(--accent-1-fg))] focus:bg-[hsl(var(--accent-1)/0.12)] focus:text-[hsl(var(--accent-1-fg))] transition-colors">
                  <a href={dexHref} className="w-full">{t("CreditDeals:dexLimit")}</a>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer hover:bg-[hsl(var(--accent-1)/0.12)] hover:text-[hsl(var(--accent-1-fg))] focus:bg-[hsl(var(--accent-1)/0.12)] focus:text-[hsl(var(--accent-1-fg))] transition-colors">
                  <a href={instantTradeHref} className="w-full">{t("CreditDeals:instantTrade")}</a>
                </DropdownMenuItem>
                {swapHref ? (
                  <DropdownMenuItem asChild className="cursor-pointer hover:bg-[hsl(var(--accent-1)/0.12)] hover:text-[hsl(var(--accent-1-fg))] focus:bg-[hsl(var(--accent-1)/0.12)] focus:text-[hsl(var(--accent-1-fg))] transition-colors">
                    <a href={swapHref} className="w-full">{t("CreditDeals:simpleSwap")}</a>
                  </DropdownMenuItem>
                ) : null}
              </DropdownMenuContent>
            </DropdownMenu>
            <a href={`/edit_deal.html?deal=${res.id}`}><Button className="bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:from-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] hover:brightness-110 hover:shadow-lg hover:shadow-[color:hsl(var(--accent-1)/0.5)] hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer">{t("CreditDeals:editDeal")}</Button></a>
            {res.offer_id ? (
              <a href={`/offer.html?id=${res.offer_id}`}><Button className="bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:from-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] hover:brightness-110 hover:shadow-lg hover:shadow-[color:hsl(var(--accent-1)/0.5)] hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer">{t("CreditDeals:borrowMore")}</Button></a>
            ) : null}
            {openRepay ? (
              <Dialog open={openRepay} onOpenChange={(open) => setOpenRepay(open)}>
                <DialogContent
                  className="sm:max-w-[520px] max-h-[85vh] flex flex-col gap-0 overflow-hidden border-border bg-card p-0"
                  onOpenAutoFocus={(e) => {
                    // Radix focuses the first focusable element on open, which would be
                    // an info-button and pop its tooltip. Focus the repay input instead.
                    e.preventDefault();
                    document.getElementById(`repay-${idSuffix}`)?.focus({ preventScroll: true });
                  }}
                >
                  <DialogHeader className="shrink-0 space-y-1 border-b border-border/60 px-5 pb-3 pt-4 text-left">
                    <DialogTitle className="text-base font-semibold text-foreground">{t("CreditDeals:dialogTitle", { id: (res.id || "").replace("1.22.", "") })}</DialogTitle>
                    <DialogDescription className="text-xs text-muted-foreground">{t("CreditDeals:description")}</DialogDescription>
                  </DialogHeader>
                  <ScrollArea className="min-h-0 flex-1">
                    <form onSubmit={form.handleSubmit(() => setShowDialog(true))} className="px-5 py-4">
                      <TooltipProvider delayDuration={200}>
                      <FieldGroup className="gap-3">
                        <Field className="gap-1.5">
                          <FieldLabel htmlFor={`account-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                            <span className="flex w-full items-center gap-1.5">
                              <User className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span>{t("CreditDeals:account")}</span>
                            </span>
                          </FieldLabel>
                          <FieldContent>
                            <div className="flex items-center gap-2.5">
                              <Avatar size={32} name={usr.username} extra={usr.id} />
                              <Input id={`account-${idSuffix}`} disabled readOnly className="h-8 bg-muted/30 text-xs text-muted-foreground" value={`${usr.username} (${usr.id})`} />
                            </div>
                          </FieldContent>
                        </Field>
                        <Field className="gap-1.5">
                          <FieldLabel htmlFor={`balance-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                            <span className="flex w-full items-center gap-1.5">
                              <Wallet className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="truncate">{t("CreditDeals:balance", { symbol: debtAsset.symbol })}</span>
                            </span>
                          </FieldLabel>
                          <FieldContent><Input id={`balance-${idSuffix}`} disabled readOnly className="h-8 bg-muted/30 text-xs text-muted-foreground" value={`${debtAssetBalance} ${debtAsset.symbol}`} /></FieldContent>
                        </Field>
                        <Controller control={form.control} name="repayAmount" defaultValue="" render={({ field }) => (
                          <Field className="gap-1.5">
                            <FieldLabel htmlFor={`repay-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                              <span className="flex w-full items-baseline justify-between gap-2">
                                <span className="flex min-w-0 items-center gap-1.5">
                                  <HandCoins className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                  <span className="truncate">{t("CreditDeals:repayAmount", { symbol: debtAsset.symbol })}</span>
                                  <Tooltip>
                                    <TooltipTrigger asChild>
                                      <button type="button" aria-label={t("CreditDeals:repayDesc")} className="shrink-0 rounded text-muted-foreground hover:text-foreground">
                                        <Info className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </TooltipTrigger>
                                    <TooltipContent side="top" className="max-w-[240px]">{t("CreditDeals:repayDesc")}</TooltipContent>
                                  </Tooltip>
                                </span>
                                <span className="ml-auto shrink-0 whitespace-nowrap text-right font-mono text-[11px] font-normal tabular-nums text-muted-foreground">{t("CreditDeals:remainingDebt", { amount: borrowedAmount, symbol: debtAsset.symbol })}</span>
                              </span>
                            </FieldLabel>
                            <FieldContent><Input id={`repay-${idSuffix}`} className="h-8 text-sm" value={field.value ?? ""} placeholder={String(borrowedAmount)} max={borrowedAmount} inputMode="decimal" onChange={(e) => { const input = e.target.value; const regex = assetAmountRegex(debtAsset); if (!regex.test(input)) return; let next = input; const num = parseFloat(input); if (input !== "" && Number.isFinite(num) && num > borrowedAmount) { next = String(borrowedAmount); } setInputValue(next); field.onChange(next); }} /></FieldContent>
                          </Field>
                        )} />
                        <Field className="gap-1.5">
                          <FieldLabel htmlFor={`collateral-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                            <span className="flex w-full items-baseline justify-between gap-2">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="truncate">{t("CreditDeals:redeemCollateral")}</span>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <button type="button" aria-label={t("CreditDeals:collateralRedemption", { symbol: collateralAsset.symbol })} className="shrink-0 rounded text-muted-foreground hover:text-foreground">
                                      <Info className="h-3.5 w-3.5" aria-hidden="true" />
                                    </button>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="max-w-[240px]">{t("CreditDeals:collateralRedemption", { symbol: collateralAsset.symbol })}</TooltipContent>
                                </Tooltip>
                              </span>
                              <span className="ml-auto shrink-0 whitespace-nowrap text-right font-mono text-[11px] font-normal tabular-nums text-muted-foreground">{t("CreditDeals:remainingCollateral", { amount: collateralAmount, symbol: collateralAsset.symbol })}</span>
                            </span>
                          </FieldLabel>
                          <FieldContent><Input id={`collateral-${idSuffix}`} value={redeemCollateral && collateralAmount ? `${redeemCollateral ?? "?"} ${collateralAsset.symbol} (${((redeemCollateral / collateralAmount) * 100).toFixed(2)}%)` : "0"} disabled readOnly className="h-8 bg-muted/30 text-xs text-muted-foreground" /></FieldContent>
                        </Field>
                        {finalRepayAmount ? (<Field className="gap-1.5">
                          <FieldLabel htmlFor={`loanfee-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                            <span className="flex w-full items-center gap-1.5">
                              <Percent className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="truncate">{t("CreditDeals:loanLabel")}</span>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button type="button" aria-label={t("CreditDeals:loanDesc")} className="shrink-0 rounded text-muted-foreground hover:text-foreground">
                                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-[240px]">{t("CreditDeals:loanDesc")}</TooltipContent>
                              </Tooltip>
                            </span>
                          </FieldLabel>
                          <FieldContent><Input id={`loanfee-${idSuffix}`} disabled placeholder="0" className="h-8 bg-muted/30 text-xs text-muted-foreground" value={`${loanFee} (${debtAsset.symbol}) (${res.fee_rate / 10000}% fee)`} /></FieldContent>
                        </Field>) : null}
                        {finalRepayAmount ? (<Field className="gap-1.5">
                          <FieldLabel htmlFor={`final-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                            <span className="flex w-full items-center gap-1.5">
                              <Receipt className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="truncate">{t("CreditDeals:finalPaymentLabel")}</span>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button type="button" aria-label={t("CreditDeals:finalPaymentDesc", { symbol: collateralAsset.symbol })} className="shrink-0 rounded text-muted-foreground hover:text-foreground">
                                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-[240px]">{t("CreditDeals:finalPaymentDesc", { symbol: collateralAsset.symbol })}</TooltipContent>
                              </Tooltip>
                            </span>
                          </FieldLabel>
                          <FieldContent><Input id={`final-${idSuffix}`} disabled placeholder="0" className="h-8 bg-muted/30 text-xs text-muted-foreground" value={`${finalRepayment} (${debtAsset.symbol}) (debt + ${res.fee_rate / 10000}% fee)`} />{(debtAssetBalance as number) < finalRepayment ? (<FieldError className="text-xs">{t("CreditDeals:finalPaymentWarning", { symbol: debtAsset.symbol })}</FieldError>) : null}</FieldContent>
                        </Field>) : null}
                        <Field className="gap-1.5">
                          <FieldLabel htmlFor={`networkfee-${idSuffix}`} className="block w-full text-xs font-medium text-foreground">
                            <span className="flex w-full items-center gap-1.5">
                              <Zap className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                              <span className="truncate">{t("CreditDeals:networkFee")}</span>
                              <Tooltip>
                                <TooltipTrigger asChild>
                                  <button type="button" aria-label={t("CreditDeals:networkFeeDesc")} className="shrink-0 rounded text-muted-foreground hover:text-foreground">
                                    <Info className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-[240px]">{t("CreditDeals:networkFeeDesc")}</TooltipContent>
                              </Tooltip>
                            </span>
                          </FieldLabel>
                          <FieldContent><Input id={`networkfee-${idSuffix}`} disabled placeholder={`${fee} BTS`} className="h-8 bg-muted/30 text-xs text-muted-foreground" />{usr.id === usr.referrer ? (<p className="pt-1 text-[11px] text-muted-foreground">{t("CreditDeals:rebate", { fee: fee * 0.8, chain: usr.chain === "bitshares" ? "BTS" : "TEST" })}</p>) : null}</FieldContent>
                        </Field>
                      </FieldGroup>
                      </TooltipProvider>
                      <div className="sticky bottom-0 -mx-5 mt-4 border-t border-border/60 bg-card/95 px-5 pb-4 pt-3 backdrop-blur">
                        {!redeemCollateral || !finalRepayAmount || (debtAssetBalance as number) < finalRepayment ? (<Button className="w-full bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:brightness-110 disabled:opacity-50" variant="outline" disabled type="submit">{t("CreditDeals:submit")}</Button>) : (<Button className="w-full bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:brightness-110" variant="outline" type="submit">{t("CreditDeals:submit")}</Button>)}
                      </div>
                    </form>
                  </ScrollArea>
                    {showDialog ? (<DeepLinkDialog operationNames={["credit_deal_repay"]} username={usr.username} usrChain={usr.chain} userID={usr.id} dismissCallback={setShowDialog} key={`Repaying${finalRepayAmount}${debtAsset.symbol}toclaimback${collateralAsset.symbol}`} headerText={t("CreditDeals:deepLink", { finalRepayAmount: finalRepayAmount, debtAsset: debtAsset.symbol, collateralAsset: collateralAsset.symbol })} trxJSON={[{ account: usr.id, deal_id: res.id, repay_amount: { amount: blockchainFloat(finalRepayAmount as number, debtAsset.precision), asset_id: debtAsset.id }, credit_fee: { amount: blockchainFloat(loanFee as number, debtAsset.precision), asset_id: debtAsset.id }, extensions: [] }]} />) : null}
                </DialogContent>
              </Dialog>
            ) : null}
          </div>
        ) : (
          <div className="px-3 pb-0 mt-2">
            <a href={`/edit_deal.html?deal=${res.id}`}><Button className="bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:from-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] hover:brightness-110 hover:shadow-lg hover:shadow-[color:hsl(var(--accent-1)/0.5)] hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer">{t("CreditDeals:viewDeal")}</Button></a>
          </div>
        )}
      </div>
    </div>
  );
});

const CreditDealsBorrowerRow = memo(function CreditDealsBorrowerRow({ index, style, borrowerDeals, assets, usrBalances, fee, t, usr, form, accountNames, pools }: RowComponentProps<CreditDealsPartyRowProps>) {
  const res = borrowerDeals![index];
  if (!res) return null;
  return <CreditDealsCommonRow style={style} res={res} type="borrower" assets={assets} usrBalances={usrBalances} fee={fee} t={t} usr={usr} form={form} accountNames={accountNames} pools={pools} />;
});
const CreditDealsOwnerRow = memo(function CreditDealsOwnerRow({ index, style, lenderDeals, assets, usrBalances, fee, t, usr, form, accountNames, pools }: RowComponentProps<CreditDealsPartyRowProps>) {
  const res = lenderDeals![index];
  if (!res) return null;
  return <CreditDealsCommonRow style={style} res={res} type="lender" assets={assets} usrBalances={usrBalances} fee={fee} t={t} usr={usr} form={form} accountNames={accountNames} pools={pools} />;
});

const CreditDealsSummaryRow = memo(function CreditDealsSummaryRow({ index, style, rows }: RowComponentProps<CreditDealsSummaryRowProps>) {
  const row = rows[index];
  if (!row) return null;
  return (
    <div style={{ ...style }}>
      <div className="mx-2 mb-2 rounded-lg border border-border/60 bg-card/40 px-3 py-2 text-sm text-left">
        <b className="font-mono tabular-nums">{row.amount} {row.symbol} <span className="text-muted-foreground font-normal">({row.assetId})</span></b>
      </div>
    </div>
  );
});

const CreditDealsSummarySection = memo(function CreditDealsSummarySection({ title, rows }: CreditDealsSummarySectionProps) {
  if (!rows || !rows.length) return null;
  return (
    <div className="mt-1">
      <h4 className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">{title}</h4>
      <ListAny
        rowComponent={CreditDealsSummaryRow}
        rowCount={rows.length}
        rowHeight={46}
        rowProps={{ rows }}
        height={Math.min(rows.length * 46, 230)}
        width="100%"
      />
    </div>
  );
});

// @lat: [[ui-components#DeFi components]]
export default function CreditDeals(properties: CreditDealsProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const form = useForm<CreditDealForm>({
    defaultValues: {
      account: "",
    },
  });
  const currentNodeUrl = useStore($currentNodeUrl);

  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    // Pre-existing quirk: the server snapshot returns `true`, not a user.
    () => true as unknown as CurrentUser
  );

  const { _assetsBTS, _assetsTEST, _globalParamsBTS, _globalParamsTEST, _poolsBTS, _poolsTEST } =
    properties;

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

  const pools = useMemo(() => {
    if (_chain && (_poolsBTS || _poolsTEST)) {
      return _chain === "bitshares" ? _poolsBTS : _poolsTEST;
    }
    return [];
  }, [_poolsBTS, _poolsTEST, _chain]);

  const [fee, setFee] = useState(0);
  useEffect(() => {
    if (globalParams && globalParams.length) {
      const foundFee = globalParams.find((x) => x.id === 73);
      const finalFee = humanReadableFloat(foundFee?.data?.fee ?? 0, 5);
      setFee(finalFee);
    }
  }, [globalParams]);

  const [borrowerDeals, setBorrowerDeals] = useState<CreditDealEntry[]>();
  useEffect(() => {
    async function fetchBorrowerDeals() {
      if (usr && usr.id) {
        const borrowerDealsStore = createBorrowerDealsStore([
          usr.chain,
          usr.id,
          currentNodeUrl || "",
        ]);

        borrowerDealsStore.subscribe(({data, error, loading}) => {
          if (data && !error && !loading) {
            setBorrowerDeals(data as CreditDealEntry[]);
          }
        });
      }
    }

    fetchBorrowerDeals();
  }, [usr]);

  const [lenderDeals, setLenderDeals] = useState<CreditDealEntry[]>();
  useEffect(() => {
    async function fetchLenderDeals() {
      if (usr && usr.id) {
        const lenderDealsStore = createLenderDealsStore([
          usr.chain,
          usr.id,
          currentNodeUrl || "",
        ]);

        lenderDealsStore.subscribe(({data, error, loading}) => {
          if (data && !error && !loading) {
            setLenderDeals(data as CreditDealEntry[]);
          }
        });
      }
    }

    fetchLenderDeals();
  }, [usr]);

  const [usrBalances, setUsrBalances] = useState<BalanceEntry[]>();
  useEffect(() => {
    async function fetchUserBalances() {
      if (usr && usr.id) {
        const userBalancesStore = createUserBalancesStore<
          AccountBalanceAmount[] | undefined
        >([usr.chain, usr.id, currentNodeUrl || ""]);

        userBalancesStore.subscribe(({data, error, loading}) => {
          if (data && !error && !loading) {
            const filteredData = data.filter((balance) =>
              assets.find((x) => x.id === balance.asset_id)
            );
            setUsrBalances(filteredData as unknown as BalanceEntry[]);
          }
        });
      }
    }

    fetchUserBalances();
  }, [usr]);

  const [accountNames, setAccountNames] = useState<Record<string, string>>({});
  useEffect(() => {
    async function fetchCounterpartyNames() {
      const allIds = new Set([
        ...(borrowerDeals ?? []).map((d) => d.offer_owner),
        ...(lenderDeals ?? []).map((d) => d.borrower),
      ].filter(Boolean));
      const uniqueIds = Array.from(allIds);
      if (!usr?.chain || !uniqueIds.length || !currentNodeUrl) return;
      const neededIds = uniqueIds.filter((id) => !accountNames[id]);
      if (!neededIds.length) return;
      const objectStore = createObjectStore<ChainObject[]>([
        usr.chain,
        JSON.stringify(neededIds),
        currentNodeUrl,
      ]);
      objectStore.subscribe(({data, error, loading}) => {
        if (data && !error && !loading) {
          const newAccounts: Record<string, string> = {};
          data.forEach((acc) => {
            if (acc?.id && acc?.name) newAccounts[acc.id] = acc.name as string;
          });
          if (Object.keys(newAccounts).length) {
            setAccountNames((prev) => ({ ...prev, ...newAccounts }));
          }
        } else if (error) {
          console.error("Error fetching credit deal account names:", error);
        }
      });
    }
    fetchCounterpartyNames();
  }, [borrowerDeals, lenderDeals, usr, currentNodeUrl]);

  const [summaryParty, setSummaryParty] = useState({
    borrowings: "all",
    lendings: "all",
  });

  const summaryBorrowDeals = useMemo(() => {
    if (!borrowerDeals) return undefined;
    const p = summaryParty.borrowings;
    return p === "all"
      ? borrowerDeals
      : borrowerDeals.filter((d) => d.offer_owner === p);
  }, [borrowerDeals, summaryParty]);

  const summaryLendDeals = useMemo(() => {
    if (!lenderDeals) return undefined;
    const p = summaryParty.lendings;
    return p === "all"
      ? lenderDeals
      : lenderDeals.filter((d) => d.borrower === p);
  }, [lenderDeals, summaryParty]);

  const borrowLenderOptions = useMemo(() => {
    const ids: string[] = Array.from(
      new Set((borrowerDeals ?? []).map((d) => d.offer_owner).filter(Boolean))
    );
    return ids
      .map((id) => ({
        value: id,
        label:
          accountNames && accountNames[id]
            ? `${accountNames[id]} (${id})`
            : id,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [borrowerDeals, accountNames]);

  const lendBorrowerOptions = useMemo(() => {
    const ids: string[] = Array.from(
      new Set((lenderDeals ?? []).map((d) => d.borrower).filter(Boolean))
    );
    return ids
      .map((id) => ({
        value: id,
        label:
          accountNames && accountNames[id]
            ? `${accountNames[id]} (${id})`
            : id,
      }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [lenderDeals, accountNames]);

  const borrowSummary = useMemo(() => {
    const grouped: Record<"debt" | "collateral" | "fees", SummaryEntry[]> =
      { debt: [], collateral: [], fees: [] };
    if (
      !summaryBorrowDeals ||
      !summaryBorrowDeals.length ||
      !assets.length
    )
      return grouped;
    const debtTotals: Record<string, number> = {};
    const collateralTotals: Record<string, number> = {};
    const feeTotals: Record<string, number> = {};
    summaryBorrowDeals.forEach((d) => {
      const debtAsset = assets.find((x) => x.id === d.debt_asset);
      if (debtAsset) {
        debtTotals[d.debt_asset] = (debtTotals[d.debt_asset] ?? 0) + Number(d.debt_amount);
        const human = Number(humanReadableFloat(d.debt_amount as number, debtAsset.precision));
        feeTotals[d.debt_asset] = (feeTotals[d.debt_asset] ?? 0) + (human * d.fee_rate) / 1000000;
      }
      const collateralAsset = assets.find((x) => x.id === d.collateral_asset);
      if (collateralAsset) {
        collateralTotals[d.collateral_asset] = (collateralTotals[d.collateral_asset] ?? 0) + Number(d.collateral_amount);
      }
    });
    Object.entries(debtTotals).forEach(([assetId, raw]) => {
      const found = assets.find((x) => x.id === assetId)!;
      grouped.debt.push({ amount: humanReadableFloat(raw, found.precision), symbol: found.symbol, assetId });
    });
    Object.entries(collateralTotals).forEach(([assetId, raw]) => {
      const found = assets.find((x) => x.id === assetId)!;
      grouped.collateral.push({ amount: humanReadableFloat(raw, found.precision), symbol: found.symbol, assetId });
    });
    Object.entries(feeTotals).forEach(([assetId, total]) => {
      const found = assets.find((x) => x.id === assetId)!;
      grouped.fees.push({ amount: total.toFixed(found.precision), symbol: found.symbol, assetId });
    });
    return grouped;
  }, [summaryBorrowDeals, assets]);

  const lendSummary = useMemo(() => {
    const grouped: Record<"lent" | "collateral" | "earnings", SummaryEntry[]> =
      { lent: [], collateral: [], earnings: [] };
    if (!summaryLendDeals || !summaryLendDeals.length || !assets.length)
      return grouped;
    const lentTotals: Record<string, number> = {};
    const collateralTotals: Record<string, number> = {};
    const earningsTotals: Record<string, number> = {};
    summaryLendDeals.forEach((d) => {
      const debtAsset = assets.find((x) => x.id === d.debt_asset);
      if (debtAsset) {
        lentTotals[d.debt_asset] = (lentTotals[d.debt_asset] ?? 0) + Number(d.debt_amount);
        const human = Number(humanReadableFloat(d.debt_amount as number, debtAsset.precision));
        earningsTotals[d.debt_asset] = (earningsTotals[d.debt_asset] ?? 0) + (human * d.fee_rate) / 1000000;
      }
      const collateralAsset = assets.find((x) => x.id === d.collateral_asset);
      if (collateralAsset) {
        collateralTotals[d.collateral_asset] = (collateralTotals[d.collateral_asset] ?? 0) + Number(d.collateral_amount);
      }
    });
    Object.entries(lentTotals).forEach(([assetId, raw]) => {
      const found = assets.find((x) => x.id === assetId)!;
      grouped.lent.push({ amount: humanReadableFloat(raw, found.precision), symbol: found.symbol, assetId });
    });
    Object.entries(collateralTotals).forEach(([assetId, raw]) => {
      const found = assets.find((x) => x.id === assetId)!;
      grouped.collateral.push({ amount: humanReadableFloat(raw, found.precision), symbol: found.symbol, assetId });
    });
    Object.entries(earningsTotals).forEach(([assetId, total]) => {
      const found = assets.find((x) => x.id === assetId)!;
      grouped.earnings.push({ amount: total.toFixed(found.precision), symbol: found.symbol, assetId });
    });
    return grouped;
  }, [summaryLendDeals, assets]);

  const [activeTab, setActiveTab] = useState("borrowings");

  const [dealControls, setDealControls] = useState({
    borrowings: { ...defaultTabControls },
    lendings: { ...defaultTabControls },
  });

  const updateTabControls = (
    tab: "borrowings" | "lendings",
    patch: Partial<DealControlsState>
  ) =>
    setDealControls((prev) => ({ ...prev, [tab]: { ...prev[tab], ...patch } }));

  const clearTabControls = (tab: "borrowings" | "lendings") =>
    setDealControls((prev) => ({ ...prev, [tab]: { ...defaultTabControls } }));

  const visibleBorrowerDeals = useMemo(() => {
    if (!borrowerDeals) return undefined;
    const c = dealControls.borrowings;
    const filtered = borrowerDeals.filter(
      (d) =>
        (c.debt === "all" || d.debt_asset === c.debt) &&
        (c.collateral === "all" || d.collateral_asset === c.collateral) &&
        (c.party === "all" || d.offer_owner === c.party)
    );
    return applyDealSort(filtered, c.sort, assets);
  }, [borrowerDeals, dealControls, assets]);

  const visibleLenderDeals = useMemo(() => {
    if (!lenderDeals) return undefined;
    const c = dealControls.lendings;
    const filtered = lenderDeals.filter(
      (d) =>
        (c.debt === "all" || d.debt_asset === c.debt) &&
        (c.collateral === "all" || d.collateral_asset === c.collateral) &&
        (c.party === "all" || d.borrower === c.party)
    );
    return applyDealSort(filtered, c.sort, assets);
  }, [lenderDeals, dealControls, assets]);

  const visibleBorrowerRowProps = useMemo(
    () => ({
      borrowerDeals: visibleBorrowerDeals,
      assets,
      usrBalances,
      fee,
      t,
      usr,
      form,
      accountNames,
      pools,
    }),
    [
      visibleBorrowerDeals,
      assets,
      usrBalances,
      fee,
      t,
      usr,
      form,
      accountNames,
      pools,
    ]
  );
  const visibleOwnerRowProps = useMemo(
    () => ({
      lenderDeals: visibleLenderDeals,
      assets,
      usrBalances,
      fee,
      t,
      usr,
      form,
      accountNames,
      pools,
    }),
    [
      visibleLenderDeals,
      assets,
      usrBalances,
      fee,
      t,
      usr,
      form,
      accountNames,
      pools,
    ]
  );

  return (
    <>
      <div className="container mx-auto mt-5 mb-5 w-full lg:w-1/2">
        <div className="grid grid-cols-1 gap-3">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-[color:hsl(var(--accent-1)/0.2)]">
            <div className="pointer-events-none absolute -top-24 -left-24 h-48 w-48 rounded-full bg-gradient-to-br from-[hsl(var(--accent-1)/0.2)] to-[hsl(var(--accent-2)/0.2)] blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-gradient-to-br from-[hsl(var(--accent-2)/0.2)] to-[hsl(var(--accent-1)/0.2)] blur-3xl" />
            <div className="h-1 w-full bg-gradient-to-r from-[hsl(var(--accent-1)/0.7)] via-[hsl(var(--accent-2)/0.7)] to-[hsl(var(--accent-1)/0.7)]" />
            <div className="p-4 pb-0">
              <h2 className="text-lg font-semibold tracking-tight bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] bg-clip-text text-transparent flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] border border-[hsl(var(--accent-1)/0.4)] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                  <FileSignature className="h-4.5 w-4.5" />
                </span>
                {t("CreditDeals:card.title")}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {t("CreditDeals:card.description")}
              </p>
            </div>
            <div className="p-4 pt-2">
              <Tabs defaultValue="borrowings" className="w-full">
                <TabsList className="grid w-full grid-cols-2 gap-2 mt-4 mx-4 w-[calc(100%-2rem)] bg-muted/50">
                  <TabsTrigger
                    value="borrowings"
                    onClick={() => setActiveTab("borrowings")}
                    className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-[hsl(var(--accent-1))] data-[state=active]:to-[hsl(var(--accent-2))] data-[state=active]:text-[hsl(var(--accent-1-gradFg))] data-[state=active]:shadow-md data-[state=active]:shadow-[color:hsl(var(--accent-1)/0.3)] transition-all duration-200 data-[state=inactive]:text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {activeTab === "borrowings"
                      ? t("CreditDeals:card.viewingBorrowings")
                      : t("CreditDeals:card.viewBorrowings")}
                  </TabsTrigger>
                  <TabsTrigger
                    value="lendings"
                    onClick={() => setActiveTab("lendings")}
                    className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-[hsl(var(--accent-1))] data-[state=active]:to-[hsl(var(--accent-2))] data-[state=active]:text-[hsl(var(--accent-1-gradFg))] data-[state=active]:shadow-md data-[state=active]:shadow-[color:hsl(var(--accent-1)/0.3)] transition-all duration-200 data-[state=inactive]:text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {activeTab === "lendings"
                      ? t("CreditDeals:card.viewingLendings")
                      : t("CreditDeals:card.viewLendings")}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="borrowings">
                  {borrowerDeals && borrowerDeals.length ? (
                    <DealControls
                      deals={borrowerDeals}
                      assets={assets}
                      accountNames={accountNames}
                      controls={dealControls.borrowings}
                      onChange={(patch) =>
                        updateTabControls("borrowings", patch)
                      }
                      onClear={() => clearTabControls("borrowings")}
                      t={t}
                      partyKey="offer_owner"
                      partyLabel={t("CreditDeals:filterLender")}
                    />
                  ) : null}
                  {visibleBorrowerDeals && visibleBorrowerDeals.length ? (
                    <>
                      <div className="hidden md:block w-full h-[500px]">
                        <ListAny
                          rowComponent={CreditDealsBorrowerRow}
                          rowCount={visibleBorrowerDeals.length}
                          rowHeight={180}
                          rowProps={visibleBorrowerRowProps}
                          height={500}
                          width="100%"
                        />
                      </div>
                      <div className="block md:hidden w-full h-[500px]">
                        <ListAny
                          rowComponent={CreditDealsBorrowerRow}
                          rowCount={visibleBorrowerDeals.length}
                          rowHeight={235}
                          rowProps={visibleBorrowerRowProps}
                          height={500}
                          width="100%"
                        />
                      </div>
                    </>
                  ) : null}
                  {borrowerDeals && !borrowerDeals.length ? (
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">❕</EmptyMedia>
                        <EmptyTitle>
                          {t("CreditDeals:card.noBorrowers")}
                        </EmptyTitle>
                      </EmptyHeader>
                      <EmptyContent>
                        <a href="/borrow.html">
                          <Button className="bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] text-[hsl(var(--accent-1-gradFg))] shadow-md shadow-[color:hsl(var(--accent-1)/0.2)] hover:from-[hsl(var(--accent-1))] hover:to-[hsl(var(--accent-2))] hover:brightness-110 hover:shadow-lg hover:shadow-[color:hsl(var(--accent-1)/0.5)] hover:-translate-y-px active:translate-y-0 active:scale-95 transition-all duration-200 cursor-pointer">{t("Home:borrow.title")}</Button>
                        </a>
                      </EmptyContent>
                    </Empty>
                  ) : null}
                  {!borrowerDeals ? t("CreditDeals:card.loading") : null}
                  {borrowerDeals &&
                  borrowerDeals.length &&
                  visibleBorrowerDeals &&
                  !visibleBorrowerDeals.length ? (
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">❕</EmptyMedia>
                        <EmptyTitle>
                          {t("CreditDeals:noFilterMatch")}
                        </EmptyTitle>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button
                          variant="outline"
                          onClick={() => clearTabControls("borrowings")}
                        >
                          {t("CreditDeals:clearFilters")}
                        </Button>
                      </EmptyContent>
                    </Empty>
                  ) : null}
                </TabsContent>
                <TabsContent value="lendings">
                  {lenderDeals && lenderDeals.length ? (
                    <DealControls
                      deals={lenderDeals}
                      assets={assets}
                      accountNames={accountNames}
                      controls={dealControls.lendings}
                      onChange={(patch) => updateTabControls("lendings", patch)}
                      onClear={() => clearTabControls("lendings")}
                      t={t}
                      partyKey="borrower"
                      partyLabel={t("CreditDeals:filterBorrower")}
                    />
                  ) : null}
                  {visibleLenderDeals && visibleLenderDeals.length ? (
                    <>
                      <div className="hidden md:block w-full h-[500px]">
                        <ListAny
                          rowComponent={CreditDealsOwnerRow}
                          rowCount={visibleLenderDeals.length}
                          rowHeight={200}
                          rowProps={visibleOwnerRowProps}
                          height={500}
                          width="100%"
                        />
                      </div>
                      <div className="block md:hidden w-full h-[500px]">
                        <ListAny
                          rowComponent={CreditDealsOwnerRow}
                          rowCount={visibleLenderDeals.length}
                          rowHeight={250}
                          rowProps={visibleOwnerRowProps}
                          height={500}
                          width="100%"
                        />
                      </div>
                    </>
                  ) : null}
                  {lenderDeals && !lenderDeals.length ? (
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">❕</EmptyMedia>
                        <EmptyTitle>
                          {t("CreditDeals:card.noLendings")}
                        </EmptyTitle>
                      </EmptyHeader>
                    </Empty>
                  ) : null}
                  {lenderDeals &&
                  lenderDeals.length &&
                  visibleLenderDeals &&
                  !visibleLenderDeals.length ? (
                    <Empty>
                      <EmptyHeader>
                        <EmptyMedia variant="icon">❕</EmptyMedia>
                        <EmptyTitle>
                          {t("CreditDeals:noFilterMatch")}
                        </EmptyTitle>
                      </EmptyHeader>
                      <EmptyContent>
                        <Button
                          variant="outline"
                          onClick={() => clearTabControls("lendings")}
                        >
                          {t("CreditDeals:clearFilters")}
                        </Button>
                      </EmptyContent>
                    </Empty>
                  ) : null}
                  {!lenderDeals ? t("CreditDeals:card.loading") : null}
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 mt-5">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-[color:hsl(var(--accent-1)/0.2)]">
            <div className="pointer-events-none absolute -top-24 -left-24 h-48 w-48 rounded-full bg-gradient-to-br from-[hsl(var(--accent-1)/0.2)] to-[hsl(var(--accent-2)/0.2)] blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-gradient-to-br from-[hsl(var(--accent-2)/0.2)] to-[hsl(var(--accent-1)/0.2)] blur-3xl" />
            <div className="h-1 w-full bg-gradient-to-r from-[hsl(var(--accent-1)/0.7)] via-[hsl(var(--accent-2)/0.7)] to-[hsl(var(--accent-1)/0.7)]" />
            <div className="p-4 pb-0">
              <h2 className="text-lg font-semibold tracking-tight bg-gradient-to-r from-[hsl(var(--accent-1))] to-[hsl(var(--accent-2))] bg-clip-text text-transparent flex items-center gap-2">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] border border-[hsl(var(--accent-1)/0.4)] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                  <Coins className="h-4.5 w-4.5" />
                </span>
                {t("CreditDeals:summary.title")}
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                {t("CreditDeals:summary.description")}
              </p>
            </div>
            <div className="p-4 pt-2">
              <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                <TabsList className="grid w-full grid-cols-2 gap-2 mt-4 mx-4 w-[calc(100%-2rem)] bg-muted/50">
                  <TabsTrigger
                    value="borrowings"
                    className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-[hsl(var(--accent-1))] data-[state=active]:to-[hsl(var(--accent-2))] data-[state=active]:text-[hsl(var(--accent-1-gradFg))] data-[state=active]:shadow-md data-[state=active]:shadow-[color:hsl(var(--accent-1)/0.3)] transition-all duration-200 data-[state=inactive]:text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {activeTab === "borrowings"
                      ? t("CreditDeals:card.viewingBorrowings")
                      : t("CreditDeals:card.viewBorrowings")}
                  </TabsTrigger>
                  <TabsTrigger
                    value="lendings"
                    className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-[hsl(var(--accent-1))] data-[state=active]:to-[hsl(var(--accent-2))] data-[state=active]:text-[hsl(var(--accent-1-gradFg))] data-[state=active]:shadow-md data-[state=active]:shadow-[color:hsl(var(--accent-1)/0.3)] transition-all duration-200 data-[state=inactive]:text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {activeTab === "lendings"
                      ? t("CreditDeals:card.viewingLendings")
                      : t("CreditDeals:card.viewLendings")}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="borrowings">
                  {!borrowerDeals ? t("CreditDeals:card.loading") : (
                    <>
                      {borrowerDeals.length ? (
                        <div className="flex w-1/2 min-w-[180px] flex-col gap-1 px-2 pb-2">
                          <span className="px-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                            {t("CreditDeals:filterLender")}
                          </span>
                          <Select
                            value={summaryParty.borrowings}
                            onValueChange={(v) =>
                              setSummaryParty((prev) => ({
                                ...prev,
                                borrowings: v,
                              }))
                            }
                          >
                            <SelectTrigger className="border-[hsl(var(--accent-1)/0.2)] bg-card/60 focus:ring-[hsl(var(--accent-1)/0.4)]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">
                                {t("CreditDeals:filterAll")}
                              </SelectItem>
                              {borrowLenderOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : null}
                      <p className="text-sm text-muted-foreground px-2 pt-1 pb-2">
                        {t("CreditDeals:summary.dealCountBorrow", { count: summaryBorrowDeals!.length })}
                      </p>
                      {!borrowSummary.debt.length && !borrowSummary.collateral.length && !borrowSummary.fees.length ? (
                        <p className="text-sm text-muted-foreground px-2 pb-2">{t("CreditDeals:summary.empty")}</p>
                      ) : (
                        <>
                          <CreditDealsSummarySection title={t("CreditDeals:summary.totalBorrowed")} rows={borrowSummary.debt} />
                          <CreditDealsSummarySection title={t("CreditDeals:summary.totalCollateralProvided")} rows={borrowSummary.collateral} />
                          <CreditDealsSummarySection title={t("CreditDeals:summary.totalBorrowFees")} rows={borrowSummary.fees} />
                        </>
                      )}
                    </>
                  )}
                </TabsContent>
                <TabsContent value="lendings">
                  {!lenderDeals ? t("CreditDeals:card.loading") : (
                    <>
                      {lenderDeals.length ? (
                        <div className="flex w-1/2 min-w-[180px] flex-col gap-1 px-2 pb-2">
                          <span className="px-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground/70">
                            {t("CreditDeals:filterBorrower")}
                          </span>
                          <Select
                            value={summaryParty.lendings}
                            onValueChange={(v) =>
                              setSummaryParty((prev) => ({
                                ...prev,
                                lendings: v,
                              }))
                            }
                          >
                            <SelectTrigger className="border-[hsl(var(--accent-1)/0.2)] bg-card/60 focus:ring-[hsl(var(--accent-1)/0.4)]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="all">
                                {t("CreditDeals:filterAll")}
                              </SelectItem>
                              {lendBorrowerOptions.map((opt) => (
                                <SelectItem key={opt.value} value={opt.value}>
                                  {opt.label}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ) : null}
                      <p className="text-sm text-muted-foreground px-2 pt-1 pb-2">
                        {t("CreditDeals:summary.dealCountLend", { count: summaryLendDeals!.length })}
                      </p>
                      {!lendSummary.lent.length && !lendSummary.collateral.length && !lendSummary.earnings.length ? (
                        <p className="text-sm text-muted-foreground px-2 pb-2">{t("CreditDeals:summary.empty")}</p>
                      ) : (
                        <>
                          <CreditDealsSummarySection title={t("CreditDeals:summary.totalLent")} rows={lendSummary.lent} />
                          <CreditDealsSummarySection title={t("CreditDeals:summary.totalCollateralBacking")} rows={lendSummary.collateral} />
                          <CreditDealsSummarySection title={t("CreditDeals:summary.totalEarnings")} rows={lendSummary.earnings} />
                        </>
                      )}
                    </>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 mt-5">
          <div className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl shadow-lg shadow-[color:hsl(var(--accent-warning)/0.1)]">
            <div className="pointer-events-none absolute -top-24 -left-24 h-48 w-48 rounded-full bg-gradient-to-br from-[hsl(var(--accent-warning)/0.2)] to-[hsl(var(--accent-warning)/0.2)] blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-gradient-to-br from-[hsl(var(--accent-warning)/0.2)] to-[hsl(var(--accent-warning)/0.2)] blur-3xl" />
            <div className="h-1 w-full bg-gradient-to-r from-[hsl(var(--accent-warning)/0.7)] via-[hsl(var(--accent-warning)/0.7)] to-[hsl(var(--accent-warning)/0.7)]" />
            <div className="p-4 pb-0">
              <h3 className="text-base font-semibold tracking-tight bg-gradient-to-r from-[hsl(var(--accent-warning))] to-[hsl(var(--accent-warning))] bg-clip-text text-transparent flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[hsl(var(--accent-warning-fg))]" />
                {activeTab === "borrowings"
                  ? t("CreditDeals:risks.borrowerTitle")
                  : t("CreditDeals:risks.lenderTitle")}
              </h3>
              <p className="text-sm text-muted-foreground mt-1">
                {t("CreditDeals:risks.description")}
              </p>
            </div>
            <div className="p-4 pt-2 text-sm">
              <ul className="ml-2 list-disc [&>li]:mt-2 pl-2">
                {activeTab === "borrowings" ? (
                  <li>
                    {t("CreditDeals:risks.borrower.risk1", {
                      username: usr?.username,
                    })}
                  </li>
                ) : (
                  <li>
                    {t("CreditDeals:risks.lender.risk1", {
                      username: usr?.username,
                    })}
                  </li>
                )}
                {activeTab === "borrowings" ? (
                  <li>{t("CreditDeals:risks.borrower.risk2")}</li>
                ) : (
                  <li>{t("CreditDeals:risks.lender.risk2")}</li>
                )}
                {activeTab === "lendings" ? (
                  <li>
                    {t("CreditDeals:risks.lender.risk3", {
                      username: usr?.username,
                    })}
                  </li>
                ) : null}
                {activeTab === "borrowings" ? (
                  <li>{t("CreditDeals:risks.borrower.risk3")}</li>
                ) : (
                  <li>{t("CreditDeals:risks.lender.risk4")}</li>
                )}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
