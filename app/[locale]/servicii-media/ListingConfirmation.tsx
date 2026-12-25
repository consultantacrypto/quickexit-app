"use client";

import { useEffect, useState } from "react";
import { MEDIA_SERVICE_PACKAGES } from "@/lib/media-packages";
import { readMediaServiceConversionClaim } from "@/lib/mediaServiceFunnel";

type Choice = "authorize" | "decline";
type Claim = NonNullable<ReturnType<typeof readMediaServiceConversionClaim>>;

async function post(claim: Claim, action?: Choice | "status") {
  const current = readMediaServiceConversionClaim();
  if (current?.requestId !== claim.requestId || current.conversionToken !== claim.conversionToken) {
    throw new Error("Claim changed");
  }
  const endpoint = action ? "listing-entitlement" : "conversion-status";
  const response = await fetch(`/api/media-service/${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestId: claim.requestId, conversionToken: claim.conversionToken, action }),
  });
  const data = await response.json();
  if (!response.ok || data?.success !== true) throw new Error("Verification failed");
  return data;
}

export default function ListingConfirmation({ preferred }: { preferred: Choice | "" }) {
  const [claim, setClaim] = useState<Claim | null>(null);
  const [pending, setPending] = useState<"esential" | "accelerare" | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const frame = requestAnimationFrame(() => setClaim(readMediaServiceConversionClaim()));
    return () => cancelAnimationFrame(frame);
  }, []);

  if (!claim) return null;

  const verify = async (action: Choice | "status") => {
    if (busy || (action !== "status" && !pending)) return;
    setBusy(true);
    setPending(null);
    setMessage("");
    try {
      let packageId = pending;
      if (action === "status") {
        const payment = await post(claim);
        if (payment.order_ref !== claim.requestId) throw new Error("Order mismatch");
        if (payment.paid !== true) {
          setMessage("Plata nu este încă confirmată.");
          return;
        }
        if (payment.package_id !== "esential" && payment.package_id !== "accelerare") {
          setMessage("Verifică opțiunile de listare cu echipa QuickExit.");
          return;
        }
        packageId = payment.package_id;
      }

      const { entitlement } = await post(claim, action);
      if (!packageId || entitlement?.request_id !== claim.requestId || entitlement.media_package !== packageId) {
        throw new Error("Listing mismatch");
      }
      const { status, publication_authorized: authorized } = entitlement;
      if (status === "awaiting_authorization" && authorized === false && action === "status") {
        setPending(packageId);
      } else if (status === "granted" && authorized === true) {
        setMessage("Ai autorizat publicarea.");
      } else if (status === "declined" && authorized === false) {
        setMessage("Ai refuzat listarea.");
      } else {
        setMessage("Pentru detalii despre starea listării, contactează echipa QuickExit.");
      }
    } catch {
      setMessage("Nu am putut confirma starea listării. Verifică din nou.");
    } finally {
      setBusy(false);
    }
  };

  const button = "min-h-11 rounded-full border border-neutral-300 px-4 py-2 font-semibold hover:bg-neutral-100 disabled:opacity-60";
  return (
    <aside data-listing-confirmation className="mt-6 rounded-2xl bg-white p-4 text-sm leading-relaxed text-neutral-900">
      <p role="status" className="mb-3">
        {pending ? (
          <>
            <strong>{MEDIA_SERVICE_PACKAGES[pending].name}</strong> · Plată confirmată.{" "}
            {preferred === "authorize" && "Ai ales publicarea în formular. "}
            {preferred === "decline" && "Ai ales să refuzi listarea în formular. "}
            Confirmă decizia pentru această comandă.
          </>
        ) : message || "Listarea ultimei comenzi din această sesiune"}
      </p>
      {pending ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={() => verify("authorize")}>Autorizez publicarea</button>
          <button type="button" className={button} onClick={() => verify("decline")}>Refuz listarea</button>
        </div>
      ) : (
        <button type="button" disabled={busy} className={button} onClick={() => verify("status")}>
          {busy ? "Se verifică…" : "Verifică plata pentru listare"}
        </button>
      )}
    </aside>
  );
}
