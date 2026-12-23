"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { isBaseUsdcCheckoutEnabled } from "@/lib/baseUsdcPublic";
import type { BaseUsdcCheckoutTarget } from "./BaseUsdcCheckoutPanel";

const BaseUsdcCheckoutPanel = dynamic(() => import("./BaseUsdcCheckoutPanel"), {
  ssr: false,
});

type GateProps = Omit<BaseUsdcCheckoutTarget, "onCancel"> & {
  open: boolean;
  onOpen: () => void;
  onCancel: () => void;
  buttonClassName?: string;
};

export default function BaseUsdcCheckoutGate({
  open,
  onOpen,
  onCancel,
  buttonClassName,
  ...target
}: GateProps) {
  const t = useTranslations("BaseUsdcCheckout");
  if (!isBaseUsdcCheckoutEnabled()) return null;

  if (!open) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className={
          buttonClassName ??
          "w-full rounded-2xl border-[3px] border-black bg-white py-4 text-sm font-black uppercase italic tracking-widest text-black shadow-[6px_6px_0_0_rgba(0,0,0,0.12)] transition hover:bg-[#FFD100]"
        }
      >
        {t("payWithUsdc")}
      </button>
    );
  }

  return <BaseUsdcCheckoutPanel {...target} onCancel={onCancel} />;
}

export function baseUsdcCheckoutAvailable(): boolean {
  return isBaseUsdcCheckoutEnabled();
}
