import React, {
  useState,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import Fuse from "fuse.js";
import { List } from "react-window";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex as toHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

import { $blockList } from "@/stores/blocklist.ts";
import { assetAmountRegex } from "@/lib/common";

// react-window v2 dropped the height/width props from its List types;
// they are still forwarded to the root div at runtime.
const ListAny: any = List;

const CollateralRow = React.memo(function CollateralRow({ index, style, thisResult, chosenAssets, storeCallback, setDialogOpen, t }: any) {
    const res = thisResult[index];
    let _value = 0.0;
    return (
      <div style={{ ...style, paddingBottom: "10px", paddingRight: "10px", overflow: "hidden" }}>
        <Popover>
          <PopoverTrigger asChild>
            <Card key={`acard-${res.item.id}`} className="mb-0 py-0 gap-0 h-full overflow-hidden justify-center">
              <CardHeader className="p-3">
                <CardTitle className="h-3">
                  {res.item.s} ({res.item.id})
                </CardTitle>
                <CardDescription>
                  {t("AssetDropDownCard:issued", { user: res.item.u })}
                </CardDescription>
              </CardHeader>
            </Card>
          </PopoverTrigger>
          <PopoverContent>
            <Label>
              {t("AssetDropDownCard:price", { symbol: res.item.s })}
            </Label>
            <Input
              name="price"
              className="mt-5"
              placeholder={_value as any}
              onKeyPress={(event) => {
                if (event.key === "." && (event.target as any).value.includes(".")) {
                  event.preventDefault();
                }
                const regex = assetAmountRegex({ precision: res.item.p });
                if (!regex.test(event.key)) {
                  event.preventDefault();
                }
              }}
              onChange={(event) => {
                const regex = assetAmountRegex({ precision: res.item.p });
                if (regex.test((event.target as any).value)) {
                  _value = (event.target as any).value as any;
                }
              }}
            />
            <Button
              onClick={() => {
                setTimeout(() => {
                  storeCallback(
                    chosenAssets.concat([
                      {
                        symbol: res.item.s,
                        price: _value,
                        precision: res.item.p,
                        id: res.item.id,
                      },
                    ])
                  );
                }, 0);
                setDialogOpen(false);
              }}
              className="mt-5"
            >
              {t("AssetDropDownCard:addAsset")}
            </Button>
          </PopoverContent>
        </Popover>
      </div>
    );
  });

// @lat: [[ui-components#Market detail components]]
/**
 * Creating an asset dropdown component
 * @param {String} assetSymbol current asset symbol
 * @param {Function} storeCallback setState
 * @param {String} otherAsset market pair asset
 * @returns {JSX.Element}
 */
export default function CollateralDropDownCard(properties: any & { length?: any }) {
  const { chosenAssets, lendingAsset, marketSearch, storeCallback, chain } =
    properties;
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });
  const blocklist = useSyncExternalStore(
    $blockList.subscribe,
    $blockList.get,
    () => true as any
  );

  const fuse = useMemo(() => {
    let marketSearchContents;

    if (!marketSearch || !marketSearch.length) {
      marketSearchContents = [];
    } else {
      marketSearchContents = marketSearch.filter(
        (asset: any) =>
          !chosenAssets.find((chosen: any) => chosen.symbol === asset.s) &&
          asset.s !== lendingAsset
      );
    }

    if (chain === "bitshares" && blocklist && blocklist.users) {
      marketSearchContents = marketSearchContents.filter(
        (asset: any) =>
          !blocklist.users.includes(
            toHex(
              sha256(
                utf8ToBytes(
                  asset.u.split(" ")[1].replace("(", "").replace(")", "")
                )
              )
            )
          )
      );
    }

    return new Fuse(marketSearchContents, {
      includeScore: true,
      keys: [
        "id",
        "s", // symbol
        "u", // `name (id) (ltm?)`
      ],
    });
  }, [chosenAssets, lendingAsset]);

  const [thisInput, setThisInput] = useState<any>();
  const [thisResult, setThisResult] = useState<any>();
  const [dialogOpen, setDialogOpen] = useState(false);
  useEffect(() => {
    if (thisInput) {
      const result = fuse.search(thisInput);
      setThisResult(result);
    }
  }, [thisInput, fuse]);

  const rowProps = useMemo(
    () => ({ thisResult, chosenAssets, storeCallback, setDialogOpen, t }),
    [thisResult, chosenAssets, storeCallback, t]
  );

  return (
    <Dialog
      open={dialogOpen}
      onOpenChange={(open) => {
        if (!open) {
          setThisResult(undefined as any);
        }

        setDialogOpen(open);
      }}
    >
      {lendingAsset && marketSearch ? (
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setDialogOpen(true);
            }}
            className="border-[hsl(var(--accent-1)/0.3)] text-[hsl(var(--accent-1-fg))] hover:bg-[hsl(var(--accent-1)/0.1)]"
          >
            + {t("AssetDropDownCard:addCollateral").replace(/^➕\s*/, "")}
          </Button>
        </DialogTrigger>
      ) : (
        <Label>{t("AssetDropDownCard:missingLendingAsset")}</Label>
      )}
      <DialogContent className="sm:max-w-[425px] bg-card">
        <>
          <h3 className="text-2xl font-extrabold tracking-tight">
            {t("AssetDropDownCard:whichCollateral")}
          </h3>
          <h4 className="text-md font-bold tracking-tight">
            {t("AssetDropDownCard:collateralSearch")}
          </h4>
          <Input
            name="assetSearch"
            placeholder={t("AssetDropDownCard:search")}
            onChange={(event) => {
              setThisInput(event.target.value);
            }}
          />
          {thisResult && thisResult.length ? (
            <div className="w-full h-[300px]">
              <ListAny
                style={{ height: 300, width: "100%" }}
                rowComponent={CollateralRow}
                rowCount={thisResult.length}
                rowHeight={70}
                rowProps={rowProps}
              />
            </div>
          ) : null}
        </>
      </DialogContent>
    </Dialog>
  );
}
