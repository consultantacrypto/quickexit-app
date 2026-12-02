"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { reportWalletPageview } from "@/lib/walletAffiliateTrafficClient";
import { reportWalletMeasure } from "@/lib/walletTrafficClient";

/** Records one anonymous catalog view. Renders nothing and never throws. */
export default function WalletTrafficBeacon() {
  const pathname = usePathname();

  useEffect(() => {
    reportWalletPageview();
    reportWalletMeasure({
      eventType: "view",
      placement: "wallets_page",
      partner: null,
      product: null,
      slotIndex: null,
    });
  }, [pathname]);

  return null;
}
