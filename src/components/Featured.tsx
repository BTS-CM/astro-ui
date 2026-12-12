import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
} from "react";
import { useTranslation } from "react-i18next";
import { useStore } from "@nanostores/react";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import { Button } from "@/components/ui/button.tsx";
import { TrendingUp } from "lucide-react";

import { useInitCache } from "@/nanoeffects/Init.ts";
import { createTopMarketsStore, type TopMarket } from "@/nanoeffects/TopMarkets.ts";
import { $currentUser } from "@/stores/users.ts";
import PoolDialogs from "@/components/Market/PoolDialogs.tsx";
import { getServerSnapshot } from "@/lib/externalStore";

interface FeaturedMarket extends TopMarket {
  "24h_volume": string | number;
}

type FeaturedProps = Pick<
  React.ComponentProps<typeof PoolDialogs>,
  "_assetsBTS" | "_assetsTEST" | "_poolsBTS" | "_poolsTEST"
>;

// @lat: [[ui-components#Trading and market components]]
export default function Featured(properties: FeaturedProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    () => getServerSnapshot<ReturnType<typeof $currentUser.get>>()
  );

  const chain = usr && usr.chain ? usr.chain : "bitshares";
  useInitCache(chain, []);

  const { _assetsBTS, _assetsTEST, _poolsBTS, _poolsTEST } = properties;
  const assets = useMemo(() => {
    if (chain && (_assetsBTS || _assetsTEST)) {
      return chain === "bitshares" ? _assetsBTS : _assetsTEST;
    }
    return [];
  }, [_assetsBTS, _assetsTEST, chain]);
  const poolsBTS = _poolsBTS;
  const poolsTEST = _poolsTEST;

  const [retrievedMarkets, setRetrievedMarkets] = useState<FeaturedMarket[]>();
  useEffect(() => {
    async function fetchTopMarkets() {
      if (!(usr && usr.chain)) return;

      const marketsStore = createTopMarketsStore<FeaturedMarket[]>(usr.chain);
      marketsStore.subscribe(({ data, loading, error }) => {
        if (data && !error && !loading) {
          setRetrievedMarkets(data);
        }
      });
    }

    fetchTopMarkets();
  }, [usr]);

  const marketRows = useMemo(() => {
    if (!retrievedMarkets || !retrievedMarkets.length) return [];

    const Row = ({ market }: { market: FeaturedMarket }) => {
      const pairUnderscore = market.pair.replace("/", "_");
      const [assetA, assetB] = market.pair.split("/");
      const assetAData = (assets?.find?.((a) => a.symbol === assetA) || {
        id: assetA!,
        symbol: assetA!,
      }) as React.ComponentProps<typeof PoolDialogs>["assetAData"];
      const assetBData = (assets?.find?.((a) => a.symbol === assetB) || {
        id: assetB!,
        symbol: assetB!,
      }) as React.ComponentProps<typeof PoolDialogs>["assetBData"];

      return (
        <div className="col-span-1 border-b-2 py-2" key={pairUnderscore}>
          <div
            className="grid grid-cols-4 gap-2 items-center"
            title={`${t("Featured:hourVolume")}: ${market["24h_volume"]} ${t(
              "Featured:trades"
            )}: ${market.nb_operations}`}
          >
            <span className="col-span-2 md:col-span-1">
              <a
                className="hover:underline"
                href={`/dex.html?market=${pairUnderscore}`}
              >
                {market.pair}
              </a>
            </span>
            <span className="hidden md:block col-span-1">
              <a href={`/dex.html?market=${pairUnderscore}`}>
                {market["24h_volume"]}
              </a>
            </span>
            <span className="hidden md:block col-span-1">
              <a href={`/dex.html?market=${pairUnderscore}`}>
                {market.nb_operations}
              </a>
            </span>
            <div className="col-span-2 md:col-span-1 flex justify-end">
              <Dialog>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    title={t("PageHeader:pools")}
                  >
                    {t("PageHeader:pools")}
                  </Button>
                </DialogTrigger>
                <DialogContent className="bg-card">
                  <PoolDialogs
                    assetA={assetA!}
                    assetB={assetB!}
                    assetAData={assetAData}
                    assetBData={assetBData}
                    chain={chain}
                    _assetsBTS={_assetsBTS as NonNullable<FeaturedProps["_assetsBTS"]>}
                    _assetsTEST={_assetsTEST as NonNullable<FeaturedProps["_assetsTEST"]>}
                    _poolsBTS={poolsBTS as NonNullable<FeaturedProps["_poolsBTS"]>}
                    _poolsTEST={poolsTEST as NonNullable<FeaturedProps["_poolsTEST"]>}
                  />
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      );
    };

    return retrievedMarkets.map((market) => (
      <Row key={market.pair} market={market} />
    ));
  }, [
    retrievedMarkets,
    assets,
    chain,
    _assetsBTS,
    _assetsTEST,
    poolsBTS,
    poolsTEST,
    t,
  ]);

  return (
    <>
      <div className="container mx-auto mt-5 mb-5">
        <div className="grid grid-cols-1 gap-3">
          <Card className="relative overflow-hidden">
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[hsl(var(--accent-1)/0.7)] to-transparent" />
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[hsl(var(--accent-1)/0.3)] to-[hsl(var(--accent-2)/0.3)] border border-[hsl(var(--accent-1)/0.4)]">
                  <TrendingUp className="h-4 w-4 text-[hsl(var(--accent-1-fg))]" />
                </span>
                {t("Featured:cardTitle")}
              </CardTitle>
              <CardDescription>{t("Featured:cardDescription")}</CardDescription>
            </CardHeader>
            <CardContent>
              {marketRows && marketRows.length ? (
                <>
                  <div className="grid grid-cols-1">
                    <div className="col-span-1">
                      <div className="grid grid-cols-4 gap-1 text-center border-b-2 border-[hsl(var(--accent-1)/0.3)]">
                        <div className="col-span-2 md:col-span-1">
                          <b>{t("Featured:marketTradingPair")}</b>
                        </div>
                        <div className="hidden md:block col-span-1">
                          <b>{t("Featured:hourVolume")}</b>
                        </div>
                        <div className="hidden md:block col-span-1">
                          <b>{t("Featured:trades")}</b>
                        </div>
                        <div className="col-span-2 md:col-span-1">
                          <b>{t("PortfolioTabs:pools")}</b>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-2 text-center">
                    {marketRows}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
