"use client";

import type { ReactNode } from "react";
import { reportWalletMeasure } from "@/lib/walletTrafficClient";

type WalletMeasureAnchorProps = {
  href: string;
  rel: string;
  className: string;
  partner: string;
  product: string;
  slotIndex: number;
  children: ReactNode;
};

/** Same href and rel as the catalog anchors. The beacon does not delay navigation. */
export default function WalletMeasureAnchor({
  href,
  rel,
  className,
  partner,
  product,
  slotIndex,
  children,
}: WalletMeasureAnchorProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel={rel}
      className={className}
      onClick={() => {
        reportWalletMeasure({
          eventType: "click",
          placement: "wallets_page",
          partner,
          product,
          slotIndex,
        });
      }}
    >
      {children}
    </a>
  );
}
