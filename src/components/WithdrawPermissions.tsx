import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
} from "react";
import type { CSSProperties } from "react";
import { List } from "react-window";
import type { TFunction } from "i18next";

import { format } from "date-fns";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

import HoverInfo from "@/components/common/HoverInfo.tsx";

import { Button } from "@/components/ui/button";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { useInitCache } from "@/nanoeffects/Init.ts";
import { $currentUser } from "@/stores/users.ts";
import { useStore } from "@nanostores/react";
import { $currentNodeUrl } from "@/stores/node.ts";

import { humanReadableFloat, blockchainFloat } from "@/lib/common";
import { accountSearch } from "@/nanoeffects/UserSearch.ts";

import { createUserBalancesStore, type AccountBalanceAmount } from "@/nanoeffects/UserBalances.ts";
import { createWithdrawPermissionsStore, type WithdrawPermissionsResult } from "@/nanoeffects/WithdrawPermissions.ts";
import { createObjectStore } from "@/nanoeffects/Objects.ts";
import type { WithdrawPermission } from "@/nanoeffects/WithdrawPermissionReciever";

import DeepLinkDialog from "./common/DeepLinkDialog.tsx";
import WithdrawDialog from "./WithdrawDialog.tsx";

import { Shield, ShieldCheck, ShieldAlert, Clock, ArrowUpRight, ArrowDownLeft, Trash2, FileCheck } from "lucide-react";

import type { Account } from "@/types/chain";

interface LegacyListProps<RowProps extends object> {
  height?: number | string;
  width?: number | string;
  rowComponent: React.ComponentType<
    RowProps & { index: number; style: React.CSSProperties }
  >;
  rowCount: number;
  rowHeight: number;
  rowProps: RowProps;
}

// react-window v2 types are stricter than the v1-style usage here
type LegacyListComponent = <RowProps extends object>(
  props: LegacyListProps<RowProps>
) => React.ReactElement | null;

const ListAny: LegacyListComponent = List as unknown as LegacyListComponent;

/** Asset summary entry from the `allAssets` content collection. */
interface AssetSummary {
  id: string;
  symbol: string;
  precision: number;
  bitasset_data_id?: string;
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

type CurrentUser = ReturnType<typeof $currentUser.get>;

/** Shared state handed to the edit dialog from a paying-permission row. */
interface EditDialogData {
  usr: CurrentUser;
  assets: AssetSummary[] | undefined;
  marketSearch: MarketSearchAsset[] | undefined;
  balances: AccountBalanceAmount[] | undefined;
  globalParams: FeeScheduleEntry[] | undefined;
  showEditDialog: boolean;
  setShowEditDialog: (open: boolean) => void;
}

interface PayingWithdrawPermissionRowProps {
  index: number;
  style: CSSProperties;
  payerWithdrawalPermissions: WithdrawPermission[] | undefined;
  assets: AssetSummary[] | undefined;
  accounts: Account[];
  t: TFunction;
  onEdit: EditDialogData;
}

interface ReceivingWithdrawPermissionRowProps {
  index: number;
  style: CSSProperties;
  receivingWithdrawalPermissions: WithdrawPermission[] | undefined;
  assets: AssetSummary[] | undefined;
  t: TFunction;
  usr: CurrentUser;
}

interface WithdrawPermissionsProps {
  id?: string;
  name?: string;
  _marketSearchBTS?: MarketSearchAsset[];
  _marketSearchTEST?: MarketSearchAsset[];
  _assetsBTS?: AssetSummary[];
  _assetsTEST?: AssetSummary[];
  _globalParamsBTS?: FeeScheduleEntry[];
  _globalParamsTEST?: FeeScheduleEntry[];
}


// @lat: [[ui-components#Account and wallet components]]
function PayingWithdrawPermissionRow({ index, style, payerWithdrawalPermissions, assets, accounts, t, onEdit }: PayingWithdrawPermissionRowProps) {
    const currentWithdrawPermission = payerWithdrawalPermissions![index];
    const withdrawAsset = assets!.find(
      (x) => x.id === currentWithdrawPermission.withdrawal_limit.asset_id
    )!;
    const withdrawAmount = humanReadableFloat(
      currentWithdrawPermission.withdrawal_limit.amount as number,
      withdrawAsset.precision
    );

    const withdrawAccount = currentWithdrawPermission.authorized_account;
    const withdrawAccountData = accounts.find((x) => x.id === withdrawAccount);
    if (!withdrawAccountData) {
      return null;
    }

    const id = currentWithdrawPermission.id;

    const claimed_this_period = humanReadableFloat(
      currentWithdrawPermission.claimed_this_period as number,
      withdrawAsset.precision
    );

    const periodStartTime = currentWithdrawPermission.period_start_time;
    const withdrawal_period_sec =
      currentWithdrawPermission.withdrawal_period_sec / 1000;
    const withdrawalStartTime =
      (Date.now() - new Date(periodStartTime).getTime()) / 1000;
    const timeTillNextPeriod = parseInt(
      (
        (withdrawal_period_sec -
          (withdrawalStartTime % withdrawal_period_sec)) %
        withdrawal_period_sec
      ).toFixed(0)
    );

    const formattedPeriodStartTime = format(
      new Date(currentWithdrawPermission.period_start_time),
      "dd-MM-yyyy HH:mm:ss"
    );
    const formattedExpiration = format(
      new Date(currentWithdrawPermission.expiration),
      "dd-MM-yyyy HH:mm:ss"
    );

    const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

    const remainingTime =
      (new Date(currentWithdrawPermission.expiration).getTime() - Date.now()) /
      1000;
    const remainingPeriods =
      claimed_this_period >= withdrawAmount
        ? parseInt(
            (remainingTime / (withdrawal_period_sec * 1000))
              .toString()
              .split(".")[0]
          )
        : (remainingTime / (withdrawal_period_sec * 1000)).toFixed(3);

    const maximumClaimable = (
      withdrawAmount -
      claimed_this_period +
      (remainingPeriods as unknown as number) * withdrawAmount
    ).toFixed(withdrawAsset.precision);

    return (
      <div style={{ ...style, paddingBottom: 8, overflow: "hidden" }}>
        <div className="mx-2 rounded-xl border border-[hsl(var(--accent-1)/0.2)] bg-gradient-to-r from-[hsl(var(--accent-1)/0.04)] to-transparent hover:border-[hsl(var(--accent-1)/0.3)] hover:bg-[hsl(var(--accent-1)/0.06)] transition-all px-4 py-3">
          <div className="grid grid-cols-1 text-sm gap-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--accent-1)/0.15)] border border-[hsl(var(--accent-1)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))]">
                  <ArrowUpRight className="h-2.5 w-2.5" />
                </span>
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:id")}</span>
                <span className="font-mono text-xs font-semibold text-foreground">{id}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:payer")}</span>
                <span className="font-mono text-xs font-semibold text-foreground">{withdrawAccount}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:withdraw_period_amount")}</span>
                <span className="font-mono text-xs font-semibold text-[hsl(var(--accent-1-fg))]">
                  {withdrawAmount} {withdrawAsset.symbol}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:claimed")}</span>
                <span className="font-mono text-xs text-foreground/85">
                  {claimed_this_period} {withdrawAsset.symbol} (
                  {claimed_this_period > 0
                    ? ((claimed_this_period / withdrawAmount) * 100).toFixed(3)
                    : 0}
                  %)
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3 text-muted-foreground/50" />
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:period_start_time")}</span>
                <span className="font-mono text-xs text-foreground/70">{formattedPeriodStartTime}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:expiration")}</span>
                <span className="font-mono text-xs text-foreground/70">{formattedExpiration}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:withdrawal_period_sec")}</span>
                <Badge variant="outline" className="border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] text-[10px] font-mono">
                  {formatDuration(withdrawal_period_sec)}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:time_remaining")}</span>
                <Badge variant="outline" className="border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] text-[10px] font-mono">
                  {formatDuration(timeTillNextPeriod)}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:remaining_periods")}</span>
                <span className="font-mono text-xs text-foreground/85">{remainingPeriods}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:maximum_claimable")}</span>
                <span className="font-mono text-xs font-semibold text-[hsl(var(--accent-1-fg))]">
                  {maximumClaimable} {withdrawAsset.symbol}
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-5 mt-2">
              <WithdrawDialog
                usr={onEdit.usr}
                assets={onEdit.assets!}
                marketSearch={onEdit.marketSearch}
                balances={onEdit.balances as unknown as React.ComponentProps<typeof WithdrawDialog>["balances"]}
                globalParams={onEdit.globalParams}
                showDialog={onEdit.showEditDialog}
                setShowDialog={onEdit.setShowEditDialog}
                mode="edit"
                _existingWithdrawPermissionID={currentWithdrawPermission.id}
                _targetUser={{
                  id: withdrawAccount,
                  name: withdrawAccountData.name,
                }}
                _selectedAsset={withdrawAsset.symbol}
                _transferAmount={withdrawAmount}
                _withdrawalPeriodSec={withdrawal_period_sec}
                _periodsUntilExpiration={remainingPeriods}
                _expiration={currentWithdrawPermission.expiration}
              />
              <Button
                variant="outline"
                onClick={() => {
                  setDeleteDialogOpen(true);
                }}
                className="border-[hsl(var(--accent-danger)/0.3)] bg-[hsl(var(--accent-danger)/0.1)] dark:text-[hsl(var(--accent-danger-fg))] text-[hsl(var(--accent-danger-fg))] hover:bg-[hsl(var(--accent-danger)/0.2)] hover:border-[hsl(var(--accent-danger)/0.5)] transition-all"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                {t("WithdrawPermissions:delete")}
              </Button>
            </div>
            {deleteDialogOpen ? (
              <DeepLinkDialog
                operationNames={["withdraw_permission_delete"]}
                username={onEdit.usr && onEdit.usr.username ? onEdit.usr.username : ""}
                usrChain={onEdit.usr && onEdit.usr.chain ? onEdit.usr.chain : "bitshares"}
                userID={onEdit.usr.id}
                dismissCallback={setDeleteDialogOpen}
                key={`DeletingWithdrawPermission`}
                headerText={t(
                  "WithdrawPermissions:deleteWithdrawPermissionHeader"
                )}
                trxJSON={[
                  {
                    withdraw_from_account: onEdit.usr.id,
                    authorized_account: withdrawAccount,
                    withdrawal_permission: currentWithdrawPermission.id,
                  },
                ]}
              />
            ) : null}
          </div>
        </div>
      </div>
    );
}
const MemoPayingWithdrawPermissionRow = React.memo(PayingWithdrawPermissionRow);

// @lat: [[ui-components#Account and wallet components]]
function ReceivingWithdrawPermissionRow({ index, style, receivingWithdrawalPermissions, assets, t, usr }: ReceivingWithdrawPermissionRowProps) {
    const currentWithdrawPermission = receivingWithdrawalPermissions![index];
    const withdrawAsset = assets!.find(
      (x) => x.id === currentWithdrawPermission.withdrawal_limit.asset_id
    )!;
    const withdrawAmount = humanReadableFloat(
      currentWithdrawPermission.withdrawal_limit.amount as number,
      withdrawAsset.precision
    );

    const payer = currentWithdrawPermission.withdraw_from_account;
    const id = currentWithdrawPermission.id;

    const claimed_this_period = humanReadableFloat(
      currentWithdrawPermission.claimed_this_period as number,
      withdrawAsset.precision
    );

    const periodStartTime = currentWithdrawPermission.period_start_time;
    const withdrawal_period_sec =
      currentWithdrawPermission.withdrawal_period_sec / 1000;
    const withdrawalStartTime =
      (Date.now() - new Date(periodStartTime).getTime()) / 1000;
    const timeTillNextPeriod = parseInt(
      (
        (withdrawal_period_sec -
          (withdrawalStartTime % withdrawal_period_sec)) %
        withdrawal_period_sec
      ).toFixed(0)
    );

    const formattedPeriodStartTime = format(
      new Date(currentWithdrawPermission.period_start_time),
      "dd-MM-yyyy HH:mm:ss"
    );
    const formattedExpiration = format(
      new Date(currentWithdrawPermission.expiration),
      "dd-MM-yyyy HH:mm:ss"
    );

    const remainingTime =
      (new Date(currentWithdrawPermission.expiration).getTime() - Date.now()) /
      1000;
    const remainingPeriods =
      claimed_this_period >= withdrawAmount
        ? parseInt(
            (remainingTime / (withdrawal_period_sec * 1000))
              .toString()
              .split(".")[0]
          )
        : (remainingTime / (withdrawal_period_sec * 1000)).toFixed(3);

    const maximumClaimable = (
      withdrawAmount -
      claimed_this_period +
      (remainingPeriods as unknown as number) * withdrawAmount
    ).toFixed(withdrawAsset.precision);

    const [openClaimDialog, setOpenClaimDialog] = useState(false);

    return (
      <div style={{ ...style, paddingBottom: 8, overflow: "hidden" }}>
        <div className="mx-2 rounded-xl border border-[hsl(var(--accent-2)/0.2)] bg-gradient-to-r from-[hsl(var(--accent-2)/0.04)] to-transparent hover:border-[hsl(var(--accent-2)/0.3)] hover:bg-[hsl(var(--accent-2)/0.06)] transition-all px-4 py-3">
          <div className="grid grid-cols-1 text-sm gap-2">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--accent-2)/0.15)] border border-[hsl(var(--accent-2)/0.3)] dark:text-[hsl(var(--accent-2-fg))] text-[hsl(var(--accent-2-fg))]">
                  <ArrowDownLeft className="h-2.5 w-2.5" />
                </span>
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:id")}</span>
                <span className="font-mono text-xs font-semibold text-foreground">{id}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:payer")}</span>
                <span className="font-mono text-xs font-semibold text-foreground">{payer}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:withdraw_period_amount")}</span>
                <span className="font-mono text-xs font-semibold text-[hsl(var(--accent-2-fg))]">
                  {withdrawAmount} {withdrawAsset.symbol}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:claimed")}</span>
                <span className="font-mono text-xs text-foreground/85">
                  {claimed_this_period} {withdrawAsset.symbol} (
                  {claimed_this_period > 0
                    ? ((claimed_this_period / withdrawAmount) * 100).toFixed(3)
                    : 0}
                  %)
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-3 w-3 text-muted-foreground/50" />
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:period_start_time")}</span>
                <span className="font-mono text-xs text-foreground/70">{formattedPeriodStartTime}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:expiration")}</span>
                <span className="font-mono text-xs text-foreground/70">{formattedExpiration}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:withdrawal_period_sec")}</span>
                <Badge variant="outline" className="border-[hsl(var(--accent-2)/0.3)] bg-[hsl(var(--accent-2)/0.1)] dark:text-[hsl(var(--accent-2-fg))] text-[hsl(var(--accent-2-fg))] text-[10px] font-mono">
                  {formatDuration(withdrawal_period_sec)}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:time_remaining")}</span>
                <Badge variant="outline" className="border-[hsl(var(--accent-2)/0.3)] bg-[hsl(var(--accent-2)/0.1)] dark:text-[hsl(var(--accent-2-fg))] text-[hsl(var(--accent-2-fg))] text-[10px] font-mono">
                  {formatDuration(timeTillNextPeriod)}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:remaining_periods")}</span>
                <span className="font-mono text-xs text-foreground/85">{remainingPeriods}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">{t("WithdrawPermissions:maximum_claimable")}</span>
                <span className="font-mono text-xs font-semibold text-[hsl(var(--accent-2-fg))]">
                  {maximumClaimable} {withdrawAsset.symbol}
                </span>
              </div>
            </div>
            {claimed_this_period < withdrawAmount ? (
              <Button
                variant="outline"
                onClick={() => {
                  setOpenClaimDialog(true);
                }}
                className="w-1/4 mt-2 border-[hsl(var(--accent-success)/0.3)] bg-[hsl(var(--accent-success)/0.1)] dark:text-[hsl(var(--accent-success-fg))] text-[hsl(var(--accent-success-fg))] hover:bg-[hsl(var(--accent-success)/0.2)] hover:border-[hsl(var(--accent-success)/0.5)] transition-all"
              >
                <ShieldCheck className="h-3.5 w-3.5 mr-1.5" />
                {t("WithdrawPermissions:claim")}
              </Button>
            ) : (
              <Button variant="outline" disabled className="w-1/4 mt-2">
                <ShieldAlert className="h-3.5 w-3.5 mr-1.5" />
                {t("WithdrawPermissions:claim")}
              </Button>
            )}
            {openClaimDialog ? (
              <DeepLinkDialog
                operationNames={["withdraw_permission_claim"]}
                username={usr && usr.username ? usr.username : ""}
                usrChain={usr && usr.chain ? usr.chain : "bitshares"}
                userID={usr.id}
                dismissCallback={setOpenClaimDialog}
                key={`ClaimingWithdrawPermission`}
                headerText={t(
                  "WithdrawPermissions:claimWithdrawPermissionHeader"
                )}
                trxJSON={[
                  {
                    fee: {
                      amount: 0,
                      asset_id: "1.3.0",
                    },
                    withdraw_permission: id,
                    withdraw_from_account: payer,
                    withdraw_to_account: usr.id,
                    amount_to_withdraw: {
                      amount: blockchainFloat(
                        withdrawAmount,
                        withdrawAsset.precision
                      ),
                      asset_id: withdrawAsset.id,
                    },
                  },
                ]}
              />
            ) : null}
          </div>
        </div>
      </div>
    );
}
const MemoReceivingWithdrawPermissionRow = React.memo(ReceivingWithdrawPermissionRow);

// @lat: [[ui-components#Account and wallet components]]
export default function WithdrawPermissions(properties: WithdrawPermissionsProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const currentNodeUrl = useStore($currentNodeUrl);

  const [showDialog, setShowDialog] = useState(false);

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showEditDialog, setShowEditDialog] = useState(false);
  const [createPrefillTarget, setCreatePrefillTarget] = useState<{ id: string; name: string } | null>(null);

  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    () => true as unknown as ReturnType<typeof $currentUser.get>
  );

  const {
    _marketSearchBTS,
    _marketSearchTEST,
    _assetsBTS,
    _assetsTEST,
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

  // Prefill the withdraw-to account from URL query (?to=<name>) and open the create dialog
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!usr || !usr.chain) return;
    const params = new URLSearchParams(window.location.search);
    const toName = params.get("to");
    if (toName && /^[a-zA-Z0-9.-]+$/.test(toName)) {
      accountSearch(usr.chain, toName, currentNodeUrl || null)
        .then((acct) => {
          if (acct && acct.id && acct.name) {
            setCreatePrefillTarget({ id: acct.id, name: acct.name });
            setShowCreateDialog(true);
          }
        })
        .catch(() => {});
    }
  }, [usr, currentNodeUrl]);

  const [balanceCounter, setBalanceCoutner] = useState(0);
  const [balances, setBalances] = useState<AccountBalanceAmount[]>();
  useEffect(() => {
    async function fetchUserBalances() {
      if (usr && usr.id && currentNodeUrl && assets && assets.length) {
        const userBalancesStore = createUserBalancesStore<AccountBalanceAmount[]>([
          usr.chain,
          usr.id,
          currentNodeUrl || "",
        ]);

        userBalancesStore.subscribe(({data, error, loading}) => {
          if (data && !error && !loading) {
            const filteredData = data.filter((balance) =>
              assets.find((x) => x.id === balance.asset_id)
            );
            setBalances(filteredData);
          }
        });
      }
    }

    fetchUserBalances();
  }, [usr, assets, currentNodeUrl, balanceCounter]);

  const [payerWithdrawalPermissions, setPayerWithdrawalPermissions] =
    useState<WithdrawPermission[]>();
  const [receivingWithdrawalPermissions, setReceivingWithdrawalPermissions] =
    useState<WithdrawPermission[]>();
  useEffect(() => {
    async function fetchWithdrawPermissions() {
      if (usr && usr.chain && currentNodeUrl) {
        const withdrawPermissionsStore = createWithdrawPermissionsStore<WithdrawPermissionsResult | undefined>([
          usr.chain,
          usr.id,
          currentNodeUrl || "",
        ]);
        withdrawPermissionsStore.subscribe(({data, error, loading}) => {
          if (data && !error && !loading) {
            if (data.recieving) {
              setReceivingWithdrawalPermissions(data.recieving);
            }
            if (data.paying) {
              setPayerWithdrawalPermissions(data.paying);
            }
          }

          if (error) {
            console.log({ error });
          }
        });
      }
    }

    fetchWithdrawPermissions();
  }, [usr, currentNodeUrl]);

  const [accounts, setAccounts] = useState<Account[]>([]);
  useEffect(() => {
    async function fetchAccounts() {
      if (
        usr &&
        usr.chain &&
        currentNodeUrl &&
        payerWithdrawalPermissions &&
        receivingWithdrawalPermissions
      ) {
        const allPermissions = [
          ...(payerWithdrawalPermissions || []),
          ...(receivingWithdrawalPermissions || []),
        ];

        const authorized_account = allPermissions.map(
          (x) => x.authorized_account
        );
        const withdraw_from_account = allPermissions.map(
          (x) => x.withdraw_from_account
        );
        const allAccounts = [
          ...new Set([...authorized_account, ...withdraw_from_account]),
        ];

        const userStore = createObjectStore<Account[]>([
          usr.chain,
          JSON.stringify(allAccounts),
          currentNodeUrl || "",
        ]);

        userStore.subscribe(({data, error, loading}) => {
          if (data && !error && !loading) {
            setAccounts(data);
          }
        });
      }
    }

    fetchAccounts();
  }, [
    usr,
    currentNodeUrl,
    payerWithdrawalPermissions,
    receivingWithdrawalPermissions,
  ]);

  const editDialogData = useMemo(() => ({ usr, assets, marketSearch, balances, globalParams, showEditDialog, setShowEditDialog }), [usr, assets, marketSearch, balances, globalParams, showEditDialog]);
  const payingRowProps = useMemo(() => ({ payerWithdrawalPermissions, assets, accounts, t, onEdit: editDialogData }), [payerWithdrawalPermissions, assets, accounts, t, editDialogData]);
  const receivingRowProps = useMemo(() => ({ receivingWithdrawalPermissions, assets, t, usr }), [receivingWithdrawalPermissions, assets, t, usr]);

  // Shared create-permission dialog (rendered in the outbound section).
  // The key forces a remount once the ?to= prefill resolves so the dialog
  // picks up the prefilled target account.
  const createWithdrawPermissionDialog = (
    <WithdrawDialog
      key={createPrefillTarget ? `create-${createPrefillTarget.id}` : "create"}
      usr={usr}
      assets={assets!}
      marketSearch={marketSearch}
      balances={balances as unknown as React.ComponentProps<typeof WithdrawDialog>["balances"]}
      globalParams={globalParams}
      showDialog={showCreateDialog}
      setShowDialog={setShowCreateDialog}
      mode="create"
      _targetUser={createPrefillTarget}
    />
  );

  return (
    <>
      <div className="container mx-auto mt-5 mb-5 w-full md:w-3/4 lg:1/2">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-card/60 backdrop-blur-xl">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.7)] to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-20 -left-20 h-48 w-48 rounded-full bg-[hsl(var(--accent-1)/0.1)] blur-3xl"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-20 -right-20 h-48 w-48 rounded-full bg-[hsl(var(--accent-2)/0.1)] blur-3xl"
          />
          <div className="relative p-5 sm:p-6">
            <div className="flex items-start gap-3 mb-4">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[hsl(var(--accent-1)/0.4)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)]">
                <FileCheck className="h-4 w-4" strokeWidth={2.25} />
              </span>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] text-[10px]"
                  >
                    Permissions
                  </Badge>
                  <h3 className="text-base sm:text-lg font-semibold text-foreground tracking-tight">
                    {t("WithdrawPermissions:title")}
                  </h3>
                </div>
                <p className="text-xs text-muted-foreground/70 mt-1">
                  {t("WithdrawPermissions:description")}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-12 gap-3">
              <div className="col-span-12">
                <HoverInfo
                  content={t("WithdrawPermissions:outbound_description")}
                  header={t("WithdrawPermissions:outbound")}
                  type="header"
                />
              </div>

              {payerWithdrawalPermissions &&
              payerWithdrawalPermissions.length ? (
                <>
                  <div className="col-span-9">
                    <div className="w-full h-[400px]">
                      <ListAny
                        height={400}
                        width="100%"
                        rowHeight={270}
                        rowComponent={MemoPayingWithdrawPermissionRow}
                        rowCount={
                          payerWithdrawalPermissions
                            ? payerWithdrawalPermissions.length
                            : 0
                        }
                        rowProps={payingRowProps}
                      />
                    </div>
                  </div>
                  <div className="col-span-3">
                    {createWithdrawPermissionDialog}
                  </div>
                </>
              ) : (
                <>
                  <div className="col-span-12">
                    <Empty className="border border-dashed border-[hsl(var(--accent-1)/0.2)] rounded-xl bg-[hsl(var(--accent-1)/0.03)]">
                      <EmptyHeader>
                        <EmptyMedia variant="icon" className="bg-[hsl(var(--accent-1)/0.15)] text-[hsl(var(--accent-1-fg))]">
                          <Shield className="w-6 h-6" />
                        </EmptyMedia>
                        <EmptyTitle className="text-foreground/80">
                          {t("WithdrawPermissions:not_sending_anything")}
                        </EmptyTitle>
                        <EmptyDescription className="text-muted-foreground">
                          {t(
                            "WithdrawPermissions:not_sending_anything_description"
                          )}
                        </EmptyDescription>
                      </EmptyHeader>
                      <EmptyContent>
                        {createWithdrawPermissionDialog}
                      </EmptyContent>
                    </Empty>
                  </div>
                  <div className="col-span-8"></div>
                </>
              )}

              <div className="col-span-12 mt-2">
                <HoverInfo
                  content={t("WithdrawPermissions:inbound_description")}
                  header={t("WithdrawPermissions:inbound")}
                  type="header"
                />
              </div>
              {receivingWithdrawalPermissions &&
              receivingWithdrawalPermissions.length ? (
                <div className="col-span-12">
                  <div className="w-full h-[400px]">
                    <ListAny
                      height={400}
                      width="100%"
                      rowHeight={270}
                      rowComponent={MemoReceivingWithdrawPermissionRow}
                      rowCount={
                        receivingWithdrawalPermissions
                          ? receivingWithdrawalPermissions.length
                          : 0
                      }
                      rowProps={receivingRowProps}
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div className="col-span-12">
                    <Empty className="border border-dashed border-[hsl(var(--accent-2)/0.2)] rounded-xl bg-[hsl(var(--accent-2)/0.03)]">
                      <EmptyHeader>
                        <EmptyMedia variant="icon" className="bg-[hsl(var(--accent-2)/0.15)] text-[hsl(var(--accent-2-fg))]">
                          <ShieldAlert className="w-6 h-6" />
                        </EmptyMedia>
                        <EmptyTitle className="text-foreground/80">
                          {t("WithdrawPermissions:not_receiving_anything")}
                        </EmptyTitle>
                        <EmptyDescription className="text-muted-foreground">
                          {t(
                            "WithdrawPermissions:not_receiving_anything_description"
                          )}
                        </EmptyDescription>
                      </EmptyHeader>
                    </Empty>
                  </div>
                  <div className="col-span-8"></div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

// @lat: [[ui-components#Account and wallet components]]
// Helper function to format seconds into human-readable duration
function formatDuration(seconds: number) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  //const secs = seconds % 60;

  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  //if (secs > 0) parts.push(`${secs}s`);

  return parts.join(" ");
}
