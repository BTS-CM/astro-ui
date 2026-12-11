import React, {
  useState,
  useEffect,
  useSyncExternalStore,
  useMemo,
} from "react";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";
import { useStore } from "@nanostores/react";

import Market from "./Market";
import MarketPlaceholder from "./MarketPlaceholder";

import { humanReadableFloat } from "@/lib/common";
import { useInitCache } from "@/nanoeffects/Init.ts";
import { createUserBalancesStore } from "@/nanoeffects/UserBalances.ts";
import type { AccountBalanceAmount } from "@/nanoeffects/UserBalances.ts";

import { $currentUser } from "@/stores/users.ts";
import { $currentNodeUrl } from "@/stores/node.ts";

import { createAssetFromSymbolStore } from "@/nanoeffects/Assets.ts";
import type { Asset, AssetBitassetData, AssetDynamicData, ChainObject } from "@/types/chain";

/** One account-balance row (`get_account_balances`). */
interface AssetBalance {
  asset_id: string;
  amount: string | number;
  [key: string]: unknown;
}

/** Payload resolved by `createAssetFromSymbolStore`. */
interface AssetFromSymbolResult {
  assetData: Asset;
  extra: ChainObject[];
  assetID: string;
}

type MarketOwnProps = React.ComponentProps<typeof Market>;
/** Fee-schedule entry as consumed by the market/trollbox fee widgets. */
type FeeScheduleEntry = NonNullable<MarketOwnProps["_globalParamsBTS"]>[number];

interface MarketOverlayProps {
  _assetsBTS: NonNullable<MarketOwnProps["_assetsBTS"]>;
  _assetsTEST: NonNullable<MarketOwnProps["_assetsTEST"]>;
  _marketSearchBTS: NonNullable<MarketOwnProps["_marketSearchBTS"]>;
  _marketSearchTEST: NonNullable<MarketOwnProps["_marketSearchTEST"]>;
  _poolsBTS: NonNullable<MarketOwnProps["_poolsBTS"]>;
  _poolsTEST: NonNullable<MarketOwnProps["_poolsTEST"]>;
  _globalParamsBTS: NonNullable<MarketOwnProps["_globalParamsBTS"]>;
  _globalParamsTEST: NonNullable<MarketOwnProps["_globalParamsTEST"]>;
  /** Declared for call-site compatibility; not read here. */
  filter?: unknown;
  extra?: unknown;
  assetData?: unknown;
}

// @lat: [[ui-components#Trading and market components]]
export default function MarketOverlay(properties: MarketOverlayProps) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const usr = useSyncExternalStore(
    $currentUser.subscribe,
    $currentUser.get,
    // Pre-existing quirk: the server snapshot returns `true`, not a user.
    () => true as unknown as ReturnType<typeof $currentUser.get>
  );
  const currentNodeUrl = useStore($currentNodeUrl);

  const _chain = useMemo(() => {
    if (usr && usr.chain) {
      return usr.chain;
    }
    return "bitshares";
  }, [usr]);

  const {
    _assetsBTS,
    _assetsTEST,
    _marketSearchBTS,
    _marketSearchTEST,
    _poolsBTS,
    _poolsTEST,
    _globalParamsBTS,
    _globalParamsTEST,
  } = properties;

  useInitCache(_chain ?? "bitshares", []);

  const assets = useMemo(() => {
    if (_chain && (_assetsBTS || _assetsTEST)) {
      return _chain === "bitshares" ? _assetsBTS : _assetsTEST;
    }
    return [];
  }, [_assetsBTS, _assetsTEST, _chain]);

  const [balanceCounter, setBalanceCoutner] = useState(0);
  const [balances, setBalances] = useState<AssetBalance[]>();
  useEffect(() => {
    async function fetchUserBalances() {
      if (!(usr && usr.id && currentNodeUrl && assets && assets.length)) {
        setBalances([]);
        return;
      }

      const userBalancesStore = createUserBalancesStore<AccountBalanceAmount[]>([
        usr.chain,
        usr.id,
        currentNodeUrl || "",
      ]);

      userBalancesStore.subscribe(({ data, error, loading }) => {
        if (data && !error && !loading) {
          const filteredData = data.filter((balance) =>
            assets.find((x) => x.id === balance.asset_id)
          );
          setBalances(filteredData as AssetBalance[]);
        }
      });
    }

    fetchUserBalances();
  }, [usr, assets, currentNodeUrl, balanceCounter]);

  const marketSearch = useMemo(() => {
    if (_chain && (_marketSearchBTS || _marketSearchTEST)) {
      return _chain === "bitshares" ? _marketSearchBTS : _marketSearchTEST;
    }
    return [];
  }, [_marketSearchBTS, _marketSearchTEST, _chain]);

  const globalParams = useMemo((): FeeScheduleEntry[] | { parameters?: FeeScheduleEntry[] } => {
    if (_chain && (_globalParamsBTS || _globalParamsTEST)) {
      return _chain === "bitshares" ? _globalParamsBTS : _globalParamsTEST;
    }
    return [];
  }, [_globalParamsBTS, _globalParamsTEST, _chain]);

  const [limitOrderFee, setLimitOrderFee] = useState(0);
  useEffect(() => {
    // Normalize possible shapes for globalParams (array or object-with-parameters)
    const paramsArray = Array.isArray(globalParams)
      ? globalParams
      : globalParams && globalParams.parameters
      ? globalParams.parameters
      : [];

    if (paramsArray && paramsArray.length) {
      const foundFee = paramsArray.find((x) => x.id === 1);
      if (foundFee && foundFee.data && typeof foundFee.data.fee !== "undefined") {
        setLimitOrderFee(humanReadableFloat(foundFee.data.fee, 5));
      }
    }
  }, [globalParams]);

  // End of init

  const searchSymbols = useMemo(
    () => marketSearch.map((asset) => asset.s),
    [marketSearch]
  );
  const searchIds = useMemo(
    () => marketSearch.map((asset) => asset.id),
    [marketSearch]
  );

  const handleAssetAChange = (newAssetA: string) => {
    setAssetA(newAssetA);
  };
  const handleAssetBChange = (newAssetA: string) => {
    setAssetB(newAssetA);
  };

  const isTestnetChain = _chain === "bitshares_testnet";
  const defaultAssetA = isTestnetChain ? "TEST" : "BTS";
  const defaultAssetB = isTestnetChain ? "NFTEA.TESTNET" : "XBTSX.USDT";
  const defaultAssetAId = "1.3.0";

  const [assetA, setAssetA] = useState<string | null>(null);
  const [assetB, setAssetB] = useState<string | null>(null);
  useEffect(() => {
    async function parseUrlAssets() {
      const urlSearchParams = new URLSearchParams(window.location.search);
      const params = Object.fromEntries(urlSearchParams.entries());
      const market = params.market;

      let finalAssetA = assetA;
      let finalAssetB = assetB;

      if (!market || !market.length) {
        console.log("No market parameters found.");
        finalAssetA = defaultAssetA;
        finalAssetB = defaultAssetB;
      } else {
        let asset_a = market.split("_")[0].toUpperCase();
        let asset_b = market.split("_")[1].toUpperCase();

        if (asset_a && asset_b && asset_b.length && asset_a === asset_b) {
          asset_b = asset_a === defaultAssetA ? defaultAssetB : defaultAssetA;
          console.log("Invalid market parameters - replaced quote asset.");
        }

        if (
          !asset_a ||
          !asset_a.length ||
          (!searchSymbols.includes(asset_a) && !searchIds.includes(asset_a))
        ) {
          console.log("Asset A replaced with default.");
          finalAssetA = defaultAssetA;
        } else {
          finalAssetA = null;
        }

        if (!finalAssetA) {
          const foundAssetA = marketSearch.find(
            (asset) => asset.id === asset_a || asset.s === asset_a
          );
          if (foundAssetA) {
            finalAssetA = foundAssetA.s;
          } else {
            console.log("Setting default asset A");
            finalAssetA = defaultAssetA;
          }
        }

        if (
          !asset_b ||
          !asset_b.length ||
          (!searchSymbols.includes(asset_b) && !searchIds.includes(asset_b))
        ) {
          console.log("Asset B replaced with default.");
          finalAssetB = finalAssetA !== defaultAssetB ? defaultAssetB : defaultAssetA;
        } else {
          finalAssetB = null;
        }

        if (!finalAssetB) {
          const foundAssetB = marketSearch.find(
            (asset) => asset.id === asset_b || asset.s === asset_b
          );
          if (foundAssetB) {
            finalAssetB = foundAssetB.s;
          } else {
            console.log("Setting default asset B");
            finalAssetB =
              asset_a !== defaultAssetA && asset_a !== defaultAssetAId ? defaultAssetA : defaultAssetB;
          }
        }
      }

      return { finalAssetA, finalAssetB };
    }

    if (marketSearch && marketSearch.length) {
      parseUrlAssets().then(({ finalAssetA, finalAssetB }) => {
        setAssetA(finalAssetA);
        setAssetB(finalAssetB);
      });
    }
  }, [marketSearch, _chain]);

  const [assetAData, setAssetAData] = useState<Asset | null>(null);
  const [assetBData, setAssetBData] = useState<Asset | null>(null);

  const [assetADetails, setAssetADetails] = useState<AssetDynamicData | null>(null);
  const [assetBDetails, setAssetBDetails] = useState<AssetDynamicData | null>(null);
  const [aBitassetData, setABitassetData] = useState<AssetBitassetData | null>(null);
  const [bBitassetData, setBBitassetData] = useState<AssetBitassetData | null>(null);

  function _resetA() {
    setAssetAData(null);
    setAssetADetails(null);
    setABitassetData(null);
  }

  function _resetB() {
    setAssetBData(null);
    setAssetBDetails(null);
    setBBitassetData(null);
  }

  useEffect(() => {
    if (usr && usr.chain && assets && assets.length && assetA) {
      _resetA();

      const assetSymbolStore = createAssetFromSymbolStore<AssetFromSymbolResult>([usr.chain, assetA]);
      assetSymbolStore.subscribe(({ data, error, loading }) => {
        if (data && !error && !loading) {
          console.log("Retrieved asset A from API");
          const extra = data.extra;
          if (extra && extra.length) {
            setAssetADetails(extra[0] as AssetDynamicData);
            if (extra.length > 1) {
              setABitassetData(extra[1] as AssetBitassetData);
            }
          }
          setAssetAData(data.assetData);
        }
      });
    }
  }, [assets, assetA, usr]);

  useEffect(() => {
    if (usr && usr.chain && assets && assets.length && assetB) {
      _resetB();

      const assetSymbolStore = createAssetFromSymbolStore<AssetFromSymbolResult>([usr.chain, assetB]);
      assetSymbolStore.subscribe(({ data, error, loading }) => {
        if (data && !error && !loading) {
          console.log("Retrieved asset B from API");
          const extra = data.extra;
          if (extra && extra.length) {
            setAssetBDetails(extra[0] as AssetDynamicData);
            if (extra.length > 1) {
              setBBitassetData(extra[1] as AssetBitassetData);
            }
          }
          setAssetBData(data.assetData);
        }
      });
    }
  }, [assets, assetB, usr]);

  if (!usr || !usr.chain || !assetA || !assetB) {
    return (
      <div className="container mx-auto mt-5 mb-5">
        <div className="grid grid-cols-1 gap-3 text-center">
          <p>{t("MarketPlaceholder:loadingAssetDescription")}</p>
        </div>
      </div>
    );
  }

  if (
    assetA &&
    assetB &&
    (!assetAData || !assetADetails || !assetBData || !assetBDetails)
  ) {
    return (
      <MarketPlaceholder
        usr={usr}
        assetA={assetA}
        assetB={assetB}
        assets={assets}
        marketSearch={marketSearch}
      />
    );
  }

  return (
    <div className="container mx-auto mt-5 mb-5">
      <Market
        usr={usr}
        assetA={assetA}
        assetB={assetB}
        assetAData={assetAData}
        assetADetails={assetADetails}
        assetABitassetData={aBitassetData}
        assetBData={assetBData}
        assetBDetails={assetBDetails}
        assetBBitassetData={bBitassetData}
        limitOrderFee={limitOrderFee}
        setAssetA={handleAssetAChange}
        setAssetB={handleAssetBChange}
        key={`Market_${assetA}_${assetB}`}
        _assetsBTS={_assetsBTS}
        _assetsTEST={_assetsTEST}
        _marketSearchBTS={_marketSearchBTS}
        _marketSearchTEST={_marketSearchTEST}
        _poolsBTS={_poolsBTS}
        _poolsTEST={_poolsTEST}
        _globalParamsBTS={_globalParamsBTS}
        _globalParamsTEST={_globalParamsTEST}
        balances={balances}
      />
    </div>
  );
}
