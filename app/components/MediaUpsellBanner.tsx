"use client";

import { useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { Link } from "@/src/i18n/navigation";

const DISMISS_KEY = "qe_media_upsell_banner_dismissed";
const LISTING_KEY = "qe_media_upsell_listing_id";
const LISTING_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type Props = {
  listingId?: string | null;
};

function subscribeNoop() {
  return () => {};
}

function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(DISMISS_KEY) === "1";
  } catch {
    return false;
  }
}

function readStoredListingId(): string {
  try {
    const stored = window.sessionStorage.getItem(LISTING_KEY) ?? "";
    return LISTING_ID_RE.test(stored) ? stored : "";
  } catch {
    return "";
  }
}

function persistListingId(listingId: string) {
  try {
    window.sessionStorage.setItem(LISTING_KEY, listingId);
  } catch {
    // Ignore storage failures; the in-memory id is enough for this render.
  }
}

export default function MediaUpsellBanner({ listingId }: Props) {
  const searchParams = useSearchParams();
  const dismissed = useSyncExternalStore(subscribeNoop, readDismissed, () => true);
  const storedListingId = useSyncExternalStore(subscribeNoop, readStoredListingId, () => "");
  const [closed, setClosed] = useState(false);

  const fromProp = String(listingId ?? "").trim();
  const payment = searchParams.get("payment");
  const checkoutType = searchParams.get("type");
  const fromQuery = (searchParams.get("listingId") || searchParams.get("listing") || "").trim();

  let activeListingId = LISTING_ID_RE.test(fromProp) ? fromProp : "";
  if (
    !activeListingId &&
    payment === "success" &&
    checkoutType !== "demand" &&
    LISTING_ID_RE.test(fromQuery)
  ) {
    activeListingId = fromQuery;
  }
  if (!activeListingId) activeListingId = storedListingId;

  if (activeListingId && typeof window !== "undefined") {
    persistListingId(activeListingId);
  }

  if (closed || dismissed || !activeListingId) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // Banner still closes for this session.
    }
    setClosed(true);
  };

  return (
    <div
      role="status"
      data-media-upsell-banner
      className="mb-6 flex items-start gap-3 rounded-xl border-[3px] border-black bg-[#FFF8D6] p-4 text-neutral-900 shadow-[4px_4px_0_0_rgba(0,0,0,1)]"
    >
      <p className="flex-1 text-sm font-bold leading-relaxed">
        Vrei să vinzi mai repede?{" "}
        <Link
          href={`/servicii-media?listing=${encodeURIComponent(activeListingId)}`}
          className="underline decoration-[#FFD100] decoration-2 underline-offset-4 hover:text-black"
        >
          Vezi pachetele media →
        </Link>
      </p>
      <button
        type="button"
        onClick={dismiss}
        aria-label="Închide"
        className="rounded-lg border-2 border-black bg-white p-1 text-black transition hover:bg-black hover:text-[#FFD100]"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
