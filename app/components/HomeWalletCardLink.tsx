"use client";

import type { ReactNode } from "react";
import { Link } from "@/src/i18n/navigation";
import { reportWalletMeasure } from "@/lib/walletTrafficClient";

type HomeWalletCardLinkProps = {
  href: string;
  className: string;
  partner: string;
  slotIndex: number;
  children: ReactNode;
};

/** Homepage band card. The href is unchanged and the beacon does not delay navigation. */
export default function HomeWalletCardLink({
  href,
  className,
  partner,
  slotIndex,
  children,
}: HomeWalletCardLinkProps) {
  return (
    <Link
      href={href}
      className={className}
      onClick={() => {
        reportWalletMeasure({
          eventType: "click",
          placement: "home_band",
          partner,
          product: null,
          slotIndex,
        });
      }}
    >
      {children}
    </Link>
  );
}
