import React, { useEffect, useState } from "react";
import { InView } from "react-intersection-observer";
import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";

import { Avatar } from "@/components/Avatar";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

import AccountSelect from "../AccountSelect.tsx";

interface CurrentUserProps {
  usr?: { id: string; username: string; chain: string } | null;
}

// @lat: [[ui-components#Shared widgets]]
export default function CurrentUser(properties: CurrentUserProps) {
  const { usr } = properties;
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });

  const [inView, setInView] = React.useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (usr && usr.id && usr.id.length) {
      setOpen(false);
    }
  }, [usr]);

  if (!usr || !usr.id || !usr.id.length) {
    return null;
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        <span>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Item variant="outline" className="bg-card inline-flex w-auto">
                  <ItemMedia variant="image" className="rounded-full">
                    <InView onChange={setInView}>
                      {inView ? (
                        <Avatar
                          name={usr.username}
                          extra=""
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
                      ) : null}
                    </InView>
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle className="text-foreground">{usr.username}</ItemTitle>
                    <ItemDescription className="text-left">
                      <Breadcrumb>
                        <BreadcrumbList>
                          <BreadcrumbSeparator />
                          <BreadcrumbItem className="text-right">
                            {usr.id}
                          </BreadcrumbItem>
                        </BreadcrumbList>
                      </Breadcrumb>

                      <Breadcrumb>
                        <BreadcrumbList>
                          <BreadcrumbSeparator />
                          <BreadcrumbItem className="text-right">
                            {usr.chain}
                          </BreadcrumbItem>
                        </BreadcrumbList>
                      </Breadcrumb>
                    </ItemDescription>
                  </ItemContent>
                </Item>
              </TooltipTrigger>
              <TooltipContent>
                <p>{t("CurrentUser:dialogContent.switchAccountChain")}</p>
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        </span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[600px] bg-card">
        <DialogHeader>
          <DialogTitle>
            {t("CurrentUser:dialogContent.replacingUser")}
          </DialogTitle>
        </DialogHeader>
        <AccountSelect />
      </DialogContent>
    </Dialog>
  );
}
