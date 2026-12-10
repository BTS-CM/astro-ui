import { useTranslation } from "react-i18next";
import { i18n as i18nInstance, locale } from "@/lib/i18n.ts";
import { InfoCircledIcon } from "@radix-ui/react-icons";

import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@/components/ui/hover-card";

interface Props {
  alreadyDisabled: boolean;
  id: string;
  allowedText: string;
  enabledInfo: string;
  disabledText: string;
  disabledInfo: string;
  permission: boolean;
  setPermission: (permission: boolean) => void;
  flag: boolean;
  setFlag: (flag: boolean) => void;
}

interface MakeHoverProps {
  children: React.ReactNode;
}

// @lat: [[ui-components#Shared widgets]]
export default function AssetPermission({
  alreadyDisabled,
  id,
  allowedText,
  enabledInfo,
  disabledText,
  disabledInfo,
  permission,
  setPermission,
  flag,
  setFlag,
}: Props) {
  const { t, i18n } = useTranslation(locale.get(), { i18n: i18nInstance });

  const MakeHover: React.FC<MakeHoverProps> = ({ children }: any) => {
    return (
      <HoverCard>
        <HoverCardTrigger>{children}</HoverCardTrigger>
          <HoverCardContent className={"w-80 mt-1 bg-popover text-popover-foreground border-border z-[9999]"} align="start">
            <h4 className="scroll-m-20 text-md font-semibold tracking-tight">
              {t("AssetCommon:about")}: {id}
            </h4>
            <p className="leading-6 text-sm text-popover-foreground/70 [&:not(:first-child)]:mt-1">
              {alreadyDisabled || !permission ? disabledInfo : enabledInfo}
            </p>
          </HoverCardContent>
      </HoverCard>
    );
  };

  if (alreadyDisabled) {
    return (
      <span className="grid grid-cols-12 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/30">
        <span>
          <Checkbox
            checked={false}
            id={id}
            disabled
          />
        </span>
        <span className="col-span-10">
          <MakeHover>
            <Label htmlFor={id} className="leading-relaxed">{permission || disabledText}</Label>
          </MakeHover>
        </span>
        <MakeHover>
          <InfoCircledIcon className="text-muted-foreground" />
        </MakeHover>
      </span>
    );
  }

  return (
    <span className="grid grid-cols-12 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-accent/30">
      <span>
        <Checkbox
          onClick={(e) => {
            const target = e.target as Element;
            const isChecked = target.getAttribute("aria-checked") === "true";
            setPermission(!isChecked);
            if (!isChecked && flag) {
              setFlag(false);
            }
          }}
          id={id}
          checked={permission}
        />
      </span>
      <span className="col-span-10">
        <MakeHover>
          <Label htmlFor={id} className="leading-relaxed">{permission ? allowedText : disabledText}</Label>
        </MakeHover>
      </span>
      <MakeHover>
        <InfoCircledIcon className="text-muted-foreground" />
      </MakeHover>
    </span>
  );
}
