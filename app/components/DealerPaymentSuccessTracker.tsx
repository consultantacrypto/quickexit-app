"use client";

import { useEffect, useRef } from "react";
import { trackPaymentSuccessPage } from "@/lib/amplitude";

export default function DealerPaymentSuccessTracker({
  paid,
}: {
  paid: boolean;
}) {
  const sent = useRef(false);

  useEffect(() => {
    if (!paid || sent.current) return;
    sent.current = true;
    trackPaymentSuccessPage({ checkoutType: "dealer" });
  }, [paid]);

  return null;
}
