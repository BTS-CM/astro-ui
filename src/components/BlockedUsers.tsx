import React, {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { List } from "react-window";
import type { ListProps, RowComponentProps } from "react-window";
import type { TFunction } from "i18next";
import type { HiddenForumTopic } from "@/stores/forum.ts";

// react-window v2 dropped the v1-style `height`/`width` props and types rows
// as returning `ReactElement | null` (memoized rows are `ReactNode`), so widen
// the prop type locally while keeping the runtime `List` untouched.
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

/** A blocked account entry as persisted by the blocklist store. */
interface BlockedUserEntry {
  name: string;
  id: string;
}

/** Account chosen in the add-user dialog (from `AccountSearch`). */
interface ChosenAccount {
  name: string;
  id: string;
}

interface BlockedUserRowProps {
  chainUserBlockList: BlockedUserEntry[];
  _chain: string;
  t: TFunction;
}

interface HiddenTopicRowProps {
  chainHiddenTopics: HiddenForumTopic[];
  _chain: string;
  t: TFunction;
}

import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { Button } from "@/components/ui/button";

import { Ban, EyeOff, ShieldOff, Trash2, UserX, Plus } from "lucide-react";

import {
  $blockList,
  $userBlockList,
  addBlockedUser,
  removeBlockedUser,
} from "@/stores/blocklist.ts";

import {
  $hiddenForumTopics,
  unhideAllForumTopics,
  unhideForumTopic,
} from "@/stores/forum.ts";

import { $currentUser } from "@/stores/users.ts";
import { useInitCache } from "@/nanoeffects/Init.ts";

import AccountSearch from "@/components/AccountSearch.tsx";

// @lat: [[ui-components#Settings and theming components]]
function RemoveButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={label}
            onClick={onClick}
            className="h-8 w-8 rounded-full text-muted-foreground/60 hover:text-[hsl(var(--accent-danger-fg))] hover:bg-[hsl(var(--accent-danger)/0.15)] transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top">
          <p>{label}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

const BlockedUserRow = React.memo(function BlockedUserRow({ index, style, chainUserBlockList, _chain, t }: RowComponentProps<BlockedUserRowProps>) {
  const item = chainUserBlockList[index];
  if (!item) return null;
  return (
    <div style={{ ...style, paddingRight: "10px", paddingBottom: 8, overflow: "hidden" }}>
      <Card className="bg-card/60 py-0 gap-0 h-full justify-center border border-border hover:bg-[hsl(var(--accent-danger)/0.04)] hover:border-[hsl(var(--accent-danger)/0.25)] transition-all rounded-xl border-l-2 border-l-[hsl(var(--accent-danger)/0.4)]">
        <CardHeader className="px-4 py-3 flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[hsl(var(--accent-danger)/0.3)] bg-[hsl(var(--accent-danger)/0.1)]">
              <UserX className="h-4 w-4 text-[hsl(var(--accent-danger-fg))]" />
            </span>
            <div className="space-y-1 min-w-0">
              <CardTitle className="text-sm text-foreground truncate">
                <span className="font-semibold">{item.name}</span>
                <span className="ml-2 text-xs font-mono font-normal text-muted-foreground/60">
                  {item.id}
                </span>
              </CardTitle>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <RemoveButton
              onClick={() => removeBlockedUser(_chain, item)}
              label={t("Blocklist:remove")}
            />
          </div>
        </CardHeader>
      </Card>
    </div>
  );
});

const HiddenTopicRow = React.memo(function HiddenTopicRow({ index, style, chainHiddenTopics, _chain, t }: RowComponentProps<HiddenTopicRowProps>) {
  const item = chainHiddenTopics[index];
  if (!item) return null;
  return (
    <div style={{ ...style, paddingRight: "10px", paddingBottom: 8, overflow: "hidden" }}>
      <Card className="bg-card/60 py-0 gap-0 h-full justify-center border border-border hover:bg-[hsl(var(--accent-2)/0.04)] hover:border-[hsl(var(--accent-2)/0.25)] transition-all rounded-xl border-l-2 border-l-[hsl(var(--accent-2)/0.4)]">
        <CardHeader className="px-4 py-3 flex flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[hsl(var(--accent-2)/0.3)] bg-[hsl(var(--accent-2)/0.1)]">
              <EyeOff className="h-4 w-4 text-[hsl(var(--accent-2-fg))]" />
            </span>
            <div className="space-y-1 min-w-0">
              <CardTitle className="text-sm text-foreground truncate">
                <span className="font-semibold">{item.title}</span>
                <span className="ml-2 text-xs font-normal text-muted-foreground/60">
                  #{item.channel}
                </span>
                <span className="ml-2 text-xs font-mono font-normal text-muted-foreground/60">
                  {item.account}
                </span>
              </CardTitle>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <RemoveButton
              onClick={() => unhideForumTopic(_chain, item.channel, item.key)}
              label={t("Forum:unhideTopic", "Unhide topic")}
            />
          </div>
        </CardHeader>
      </Card>
    </div>
  );
});

// @lat: [[ui-components#Settings and theming components]]
export default function BlockedUsers() {
  const { t } = useTranslation(locale.get(), { i18n: i18nInstance });

  const blocklist = useSyncExternalStore(
    $blockList.subscribe,
    $blockList.get,
    // Pre-existing quirk: the server snapshot returns `true`, not the store value.
    () => true as unknown as ReturnType<typeof $blockList.get>
  );

  const userBlockList = useSyncExternalStore(
    $userBlockList.subscribe,
    $userBlockList.get,
    // Pre-existing quirk: the server snapshot returns `true`, not the store value.
    () => true as unknown as ReturnType<typeof $userBlockList.get>
  );

  const currentUser = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    // Pre-existing quirk: the server snapshot returns `true`, not the store value.
    () => true as unknown as ReturnType<typeof $currentUser.get>
  );

  const _chain = useMemo(() => {
    if (currentUser && currentUser.chain) return currentUser.chain;
    return "bitshares";
  }, [currentUser]);

  useInitCache(_chain ?? "bitshares", []);

  const committeeCount = useMemo(() => {
    if (!blocklist || !blocklist.users) return 0;
    return blocklist.users.length;
  }, [blocklist]);

  const chainUserBlockList = useMemo(() => {
    if (!userBlockList) return [];
    return userBlockList[_chain] ?? [];
  }, [userBlockList, _chain]);

  const hiddenForumTopics = useSyncExternalStore(
    $hiddenForumTopics.subscribe,
    $hiddenForumTopics.get,
    // Pre-existing quirk: the server snapshot returns `true`, not the store value.
    () => true as unknown as ReturnType<typeof $hiddenForumTopics.get>
  );

  const chainHiddenTopics = useMemo(() => {
    if (!hiddenForumTopics) return [];
    return hiddenForumTopics[_chain] ?? [];
  }, [hiddenForumTopics, _chain]);

  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<ChosenAccount>();

  useEffect(() => {
    if (!selectedUser) return;
    addBlockedUser(_chain, { name: selectedUser.name, id: selectedUser.id });
    setSelectedUser(undefined);
    setAddDialogOpen(false);
  }, [selectedUser, _chain]);

  const blockedRowProps = useMemo(
    () => ({ chainUserBlockList, _chain, t }),
    [chainUserBlockList, _chain, t]
  );

  const hiddenRowProps = useMemo(
    () => ({ chainHiddenTopics, _chain, t }),
    [chainHiddenTopics, _chain, t]
  );

  return (
    <div className="container mx-auto mt-5 mb-10 max-w-4xl text-foreground">
      <div className="grid grid-cols-1 gap-3">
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
            className="pointer-events-none absolute -bottom-20 -right-20 h-56 w-56 rounded-full bg-[hsl(var(--accent-2)/0.1)] blur-3xl"
          />
          <div className="relative p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[hsl(var(--accent-1)/0.4)] bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] dark:text-[hsl(var(--accent-1-fg))] text-[hsl(var(--accent-1-fg))] shadow-[0_0_18px_-2px_hsl(var(--accent-1)/0.4)]">
                <UserX className="h-4.5 w-4.5" strokeWidth={2.25} />
              </span>
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-foreground tracking-tight">
                  {t("Blocklist:pageTitle")}
                </h2>
                <p className="text-xs text-muted-foreground/70 mt-0.5">
                  {t("Blocklist:pageDescription")}
                </p>
              </div>
            </div>
          </div>
        </Card>

        <Card className="bg-card/60 border-border shadow-lg shadow-black/20 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[hsl(var(--accent-1)/0.15)] flex-shrink-0">
                <ShieldOff className="h-5 w-5 text-[hsl(var(--accent-1-fg))]" />
              </span>
              {t("Blocklist:committeeHeader")}
              <span className="inline-flex items-center rounded-full border border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] px-2 py-0.5 font-mono tabular-nums text-xs text-[hsl(var(--accent-1-fg))]">
                {t("Blocklist:committeeCount", { count: committeeCount })}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {t("Blocklist:committeeDescription")}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-card/60 border-border shadow-lg shadow-black/20 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[hsl(var(--accent-1)/0.15)] flex-shrink-0">
                    <Ban className="h-5 w-5 text-[hsl(var(--accent-1-fg))]" />
                  </span>
                  {t("Blocklist:usersHeader")}
                  <span className="inline-flex items-center rounded-full border border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.1)] px-2 py-0.5 font-mono tabular-nums text-xs text-[hsl(var(--accent-1-fg))]">
                    {chainUserBlockList ? chainUserBlockList.length : 0}
                  </span>
                </CardTitle>
              </div>
              <Dialog
                open={addDialogOpen}
                onOpenChange={(open) => setAddDialogOpen(open)}
              >
                <DialogTrigger asChild>
                  <Button variant="outline" className="border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)] gap-1.5">
                    <Plus className="h-3.5 w-3.5" />
                    {t("Blocklist:addUser")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[420px]">
                  <DialogHeader>
                    <div className="flex items-center gap-2">
                      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[hsl(var(--accent-1)/0.3)] bg-[hsl(var(--accent-1)/0.15)]">
                        <UserX className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
                      </div>
                      <div>
                        <DialogTitle>{t("Blocklist:addUserDialogTitle")}</DialogTitle>
                        <DialogDescription className="text-muted-foreground">
                          {t("Blocklist:addUserDialogDescription")}
                        </DialogDescription>
                      </div>
                    </div>
                  </DialogHeader>
                  <AccountSearch
                    chain={_chain}
                    excludedUsers={[]}
                    setChosenAccount={setSelectedUser}
                    skipCheck={true}
                  />
                </DialogContent>
              </Dialog>
            </div>
          </CardHeader>
          <CardContent>
            {chainUserBlockList && chainUserBlockList.length ? (
              <div className="rounded-xl border border-[hsl(var(--accent-danger)/0.25)] bg-[hsl(var(--accent-danger)/0.04)] p-3 sm:p-4">
                <div className="w-full h-[420px] block md:hidden">
                  <ListAny
                    rowComponent={BlockedUserRow}
                    rowCount={chainUserBlockList.length}
                    rowHeight={88}
                    height={420}
                    width="100%"
                    rowProps={blockedRowProps}
                  />
                </div>
                <div className="w-full h-[420px] hidden md:block">
                  <ListAny
                    rowComponent={BlockedUserRow}
                    rowCount={chainUserBlockList.length}
                    rowHeight={72}
                    height={420}
                    width="100%"
                    rowProps={blockedRowProps}
                  />
                </div>
              </div>
            ) : (
              <Empty className="mt-2 border border-[hsl(var(--accent-danger)/0.25)] rounded-xl bg-[hsl(var(--accent-danger)/0.04)]">
                <EmptyHeader>
                  <EmptyMedia variant="icon" className="bg-[hsl(var(--accent-danger)/0.12)] text-[hsl(var(--accent-danger-fg))]">
                    <Ban className="h-6 w-6" />
                  </EmptyMedia>
                  <EmptyTitle className="text-foreground/80">{t("Blocklist:usersEmptyTitle")}</EmptyTitle>
                  <EmptyDescription className="text-muted-foreground">
                    {t("Blocklist:usersEmptyDescription")}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>

        <Card className="bg-card/60 border-border shadow-lg shadow-black/20 backdrop-blur-sm">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-9 h-9 rounded-lg bg-[hsl(var(--accent-2)/0.15)] flex-shrink-0">
                    <EyeOff className="h-5 w-5 text-[hsl(var(--accent-2-fg))]" />
                  </span>
                  {t("Forum:hiddenTopicsTitle", "Hidden forum topics")}
                </CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5 ml-11">
                  {t(
                    "Forum:hiddenTopicsDesc",
                    "Topics you hid in the forum. Hidden entries for topics that disappear from the channel results are cleared automatically."
                  )}
                </p>
              </div>
              {chainHiddenTopics && chainHiddenTopics.length ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => unhideAllForumTopics(_chain)}
                >
                  {t("Forum:unhideAll", "Unhide all")}
                </Button>
              ) : null}
            </div>
          </CardHeader>
          <CardContent>
            {chainHiddenTopics && chainHiddenTopics.length ? (
              <div className="rounded-xl border border-border/60 bg-accent/20 p-3 sm:p-4">
                <div className="w-full h-[320px]">
                  <ListAny
                    rowComponent={HiddenTopicRow}
                    rowCount={chainHiddenTopics.length}
                    rowHeight={72}
                    height={320}
                    width="100%"
                    rowProps={hiddenRowProps}
                  />
                </div>
              </div>
            ) : (
              <Empty className="mt-2 border border-border/60 rounded-xl bg-accent/20">
                <EmptyHeader>
                  <EmptyMedia variant="icon" className="bg-[hsl(var(--accent-1)/0.15)] text-[hsl(var(--accent-1-fg))]">
                    <EyeOff className="h-6 w-6" />
                  </EmptyMedia>
                  <EmptyTitle className="text-foreground/80">{t("Forum:hiddenTopicsEmpty", "No hidden topics")}</EmptyTitle>
                  <EmptyDescription className="text-muted-foreground">
                    {t(
                      "Forum:hiddenTopicsEmptyDesc",
                      "Hide a forum topic to remove it from your topic lists."
                    )}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
