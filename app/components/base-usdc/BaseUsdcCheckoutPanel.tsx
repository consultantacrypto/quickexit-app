"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import {
  useAccount,
  useCapabilities,
  useConnect,
  useDisconnect,
  useSendCalls,
  useSwitchChain,
  useWriteContract,
} from "wagmi";
import { encodeFunctionData, erc20Abi, concat, type Hex } from "viem";
import { supabase } from "@/lib/supabase";
import { usdcAmountLabel } from "@/lib/baseAttribution";
import { baseUsdcActiveChain } from "./wagmiConfig";
import BaseUsdcProviders from "./BaseUsdcProviders";

export type BaseUsdcCheckoutTarget = {
  type: "listing" | "demand";
  listingId?: string;
  demandId?: string;
  mediaPackage?: string | null;
  locale: "ro" | "en";
  defaultEmail?: string | null;
  onPaid: (result: { listingId?: string | null; demandId?: string | null }) => void;
  onCancel: () => void;
};

type CreatedOrder = {
  orderId: string;
  email: string;
  amountRon: number;
  amountUsdcUnits: string;
  quoteExpiresAt: string;
  chainId: number;
  tokenAddress: `0x${string}`;
  treasuryAddress: `0x${string}`;
  dataSuffix: Hex;
};

function CheckoutInner(props: BaseUsdcCheckoutTarget) {
  const t = useTranslations("BaseUsdcCheckout");
  const { address, isConnected, chainId } = useAccount();
  const { connectors, connect, isPending: isConnecting } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const { sendCallsAsync } = useSendCalls();
  const { data: capabilities } = useCapabilities({
    account: address,
    chainId: baseUsdcActiveChain.id,
    query: { enabled: Boolean(address) },
  });

  const [email, setEmail] = useState(props.defaultEmail ?? "");
  const [order, setOrder] = useState<CreatedOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const supportsDataSuffix = Boolean(
    capabilities &&
      typeof capabilities === "object" &&
      "dataSuffix" in (capabilities as Record<string, unknown>),
  );

  const usdcLabel = useMemo(
    () => (order ? usdcAmountLabel(order.amountUsdcUnits) : null),
    [order],
  );

  useEffect(() => {
    if (email.trim()) return;
    void supabase.auth.getUser().then(({ data }) => {
      const sessionEmail = data.user?.email?.trim();
      if (sessionEmail) setEmail(sessionEmail);
    });
  }, [email]);

  async function authHeader(): Promise<string> {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) {
      throw new Error(t("authRequired"));
    }
    return session.access_token;
  }

  async function createOrder() {
    setBusy(true);
    setError(null);
    try {
      const token = await authHeader();
      const res = await fetch("/api/orders/base-usdc", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          type: props.type,
          listingId: props.listingId,
          demandId: props.demandId,
          mediaPackage: props.mediaPackage ?? null,
          locale: props.locale,
          email,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.orderId) {
        throw new Error(typeof data?.error === "string" ? data.error : t("createFailed"));
      }
      setOrder({
        orderId: data.orderId,
        email: data.email,
        amountRon: Number(data.amountRon),
        amountUsdcUnits: String(data.amountUsdcUnits),
        quoteExpiresAt: String(data.quoteExpiresAt),
        chainId: Number(data.chainId),
        tokenAddress: data.tokenAddress,
        treasuryAddress: data.treasuryAddress,
        dataSuffix: data.dataSuffix,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("createFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function waitForCallsTx(id: string): Promise<Hex> {
    const { getCallsStatus } = await import("wagmi/actions");
    const { baseUsdcWagmiConfig } = await import("./wagmiConfig");
    for (let attempt = 0; attempt < 30; attempt++) {
      const result = await getCallsStatus(baseUsdcWagmiConfig, { id });
      const hash = result.receipts?.[0]?.transactionHash;
      if (hash) return hash;
      if (result.status === "failure") {
        throw new Error(t("payFailed"));
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    throw new Error(t("confirmTimeout"));
  }

  async function pay() {
    if (!order) return;
    setBusy(true);
    setError(null);
    try {
      if (!isConnected || !address) {
        throw new Error(t("connectFirst"));
      }
      if (chainId !== order.chainId) {
        await switchChainAsync({ chainId: order.chainId as 8453 | 84532 });
      }

      const amount = BigInt(order.amountUsdcUnits);
      let txHash: Hex;

      if (supportsDataSuffix) {
        setStatus(t("awaitingWallet"));
        const sent = await sendCallsAsync({
          calls: [
            {
              to: order.tokenAddress,
              data: encodeFunctionData({
                abi: erc20Abi,
                functionName: "transfer",
                args: [order.treasuryAddress, amount],
              }),
            },
          ],
          capabilities: {
            dataSuffix: {
              value: order.dataSuffix,
              optional: true,
            },
          },
        });
        txHash = await waitForCallsTx(sent.id);
      } else if (capabilities) {
        // Smart wallet without dataSuffix: append the ERC-8021 suffix to calldata.
        setStatus(t("awaitingWallet"));
        const sent = await sendCallsAsync({
          calls: [
            {
              to: order.tokenAddress,
              data: concat([
                encodeFunctionData({
                  abi: erc20Abi,
                  functionName: "transfer",
                  args: [order.treasuryAddress, amount],
                }),
                order.dataSuffix,
              ]),
            },
          ],
        });
        txHash = await waitForCallsTx(sent.id);
      } else {
        setStatus(t("awaitingWallet"));
        txHash = await writeContractAsync({
          address: order.tokenAddress,
          abi: erc20Abi,
          functionName: "transfer",
          args: [order.treasuryAddress, amount],
          dataSuffix: order.dataSuffix,
        });
      }

      setStatus(t("verifying"));
      const token = await authHeader();
      const verifyRes = await fetch("/api/orders/base-usdc/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ orderId: order.orderId, txHash }),
      });
      const verifyData = await verifyRes.json().catch(() => null);
      if (!verifyRes.ok) {
        throw new Error(
          typeof verifyData?.error === "string" ? verifyData.error : t("verifyFailed"),
        );
      }
      props.onPaid({
        listingId: props.listingId ?? null,
        demandId: props.demandId ?? null,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("payFailed"));
    } finally {
      setBusy(false);
      setStatus(null);
    }
  }

  return (
    <div className="rounded-2xl border-[3px] border-black bg-[#FDFCF8] p-5 shadow-[6px_6px_0_0_rgba(0,0,0,1)]">
      <p className="text-[10px] font-black uppercase tracking-[0.22em] text-neutral-500">
        {t("eyebrow")}
      </p>
      <h3 className="mt-2 text-lg font-black uppercase italic text-black">{t("title")}</h3>
      <p className="mt-2 text-sm font-semibold leading-relaxed text-neutral-700">{t("subtitle")}</p>

      <label className="mt-4 block text-[10px] font-black uppercase tracking-widest text-neutral-500">
        {t("emailLabel")}
      </label>
      <input
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        placeholder={t("emailPlaceholder")}
        className="mt-2 w-full rounded-xl border-[3px] border-black bg-white px-4 py-3 text-sm font-semibold text-black outline-none focus:border-[#FFD100]"
        required
      />

      {!order ? (
        <button
          type="button"
          onClick={() => void createOrder()}
          disabled={busy || !email.trim()}
          className="mt-4 w-full rounded-2xl border-[3px] border-black bg-black py-3 text-xs font-black uppercase tracking-widest text-[#FFD100] disabled:opacity-50"
        >
          {busy ? t("lockingQuote") : t("lockQuote")}
        </button>
      ) : (
        <div className="mt-4 space-y-3">
          <p className="text-sm font-bold text-black">
            {t("quoteLine", {
              usdc: usdcLabel ?? "",
              ron: order.amountRon,
            })}
          </p>
          <p className="text-xs font-semibold text-neutral-600">
            {t("quoteExpires", {
              time: new Date(order.quoteExpiresAt).toLocaleTimeString(
                props.locale === "en" ? "en-GB" : "ro-RO",
              ),
            })}
          </p>

          {!isConnected ? (
            <div className="flex flex-col gap-2">
              {connectors.map((connector) => (
                <button
                  key={connector.uid}
                  type="button"
                  disabled={busy || isConnecting}
                  onClick={() => connect({ connector })}
                  className="w-full rounded-xl border-2 border-black bg-white py-2.5 text-xs font-black uppercase tracking-widest text-black disabled:opacity-50"
                >
                  {t("connectWallet", { name: connector.name })}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-bold text-neutral-700">
                {address?.slice(0, 6)}…{address?.slice(-4)}
              </p>
              <button
                type="button"
                onClick={() => disconnect()}
                className="text-[11px] font-black uppercase tracking-widest text-neutral-600 underline"
              >
                {t("disconnect")}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void pay()}
            disabled={busy || !isConnected}
            className="w-full rounded-2xl border-[3px] border-black bg-[#0052FF] py-3 text-xs font-black uppercase tracking-widest text-white disabled:opacity-50"
          >
            {busy ? status || t("paying") : t("payNow")}
          </button>
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-3 text-sm font-semibold text-red-800">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        onClick={props.onCancel}
        className="mt-3 w-full text-[11px] font-black uppercase tracking-widest text-neutral-600 underline"
      >
        {t("cancel")}
      </button>
    </div>
  );
}

export default function BaseUsdcCheckoutPanel(props: BaseUsdcCheckoutTarget) {
  return (
    <BaseUsdcProviders>
      <CheckoutInner {...props} />
    </BaseUsdcProviders>
  );
}
