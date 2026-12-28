/**
 * Base USDC checkout + ERC-8021 Builder Code helpers.
 * Addresses, builder codes, and RPC URLs come from env — never hardcoded secrets.
 */

import { Attribution } from "ox/erc8021";
import type { Hex } from "viem";
import { base, baseSepolia } from "viem/chains";
import {
  isBaseUsdcCheckoutEnabled,
  publicBaseChainId,
  readPublicBaseBuilderCode,
  readPublicBaseTreasuryAddress,
  resolvePublicBaseChainEnv,
  type BaseChainEnv,
} from "@/lib/baseUsdcPublic";

export const BASE_USDC_DECIMALS = 6;
export const BASE_USDC_QUOTE_TTL_MS = 15 * 60 * 1000;

export const BASE_MAINNET_USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as const;
export const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e" as const;

export const BASE_MAINNET_PUBLIC_RPC = "https://mainnet.base.org";
export const BASE_SEPOLIA_PUBLIC_RPC = "https://sepolia.base.org";

export type BaseUsdcChainConfig = {
  chainEnv: BaseChainEnv;
  chainId: 8453 | 84532;
  chain: typeof base | typeof baseSepolia;
  usdcAddress: typeof BASE_MAINNET_USDC | typeof BASE_SEPOLIA_USDC;
  rpcUrl: string;
  treasuryAddress: `0x${string}`;
  builderCode: string;
  dataSuffix: Hex;
};

export function resolveBaseRpcUrl(
  chainEnv: BaseChainEnv,
  env: Record<string, string | undefined> = process.env,
): string {
  const configured = String(env.BASE_RPC_URL ?? "").trim();
  if (configured) return configured;
  return chainEnv === "mainnet" ? BASE_MAINNET_PUBLIC_RPC : BASE_SEPOLIA_PUBLIC_RPC;
}

export function encodeBuilderDataSuffix(builderCode: string): Hex {
  return Attribution.toDataSuffix({ codes: [builderCode] }) as Hex;
}

export function normalizeHex(value: string | null | undefined): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/^0x/, "");
}

export function txInputHasBuilderAttribution(input: {
  txInput: string | null | undefined;
  dataSuffix: string;
  builderCode: string;
}): boolean {
  const raw = String(input.txInput ?? "").trim();
  if (!raw || raw === "0x") return false;
  const haystack = normalizeHex(raw);
  const suffix = normalizeHex(input.dataSuffix);
  if (suffix && haystack.endsWith(suffix)) return true;

  try {
    const decoded = Attribution.fromData(
      (raw.startsWith("0x") ? raw : `0x${raw}`) as Hex,
    );
    const codes = decoded && "codes" in decoded ? decoded.codes : [];
    if (Array.isArray(codes) && codes.includes(input.builderCode)) return true;
    if (decoded && "appCode" in decoded && decoded.appCode === input.builderCode) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function ronToUsdcUnits(amountRon: number, fxRateRonPerUsd: number): bigint {
  if (!Number.isFinite(amountRon) || amountRon <= 0) {
    throw new Error("invalid_amount_ron");
  }
  if (!Number.isFinite(fxRateRonPerUsd) || fxRateRonPerUsd <= 0) {
    throw new Error("invalid_fx_rate");
  }
  const usd = amountRon / fxRateRonPerUsd;
  const units = Math.ceil(usd * 10 ** BASE_USDC_DECIMALS - Number.EPSILON);
  if (!Number.isFinite(units) || units <= 0) {
    throw new Error("invalid_usdc_units");
  }
  return BigInt(units);
}

export function quoteExpiresAtIso(now: Date = new Date(), ttlMs = BASE_USDC_QUOTE_TTL_MS): string {
  return new Date(now.getTime() + ttlMs).toISOString();
}

export function isQuoteExpired(quoteExpiresAt: string, now: Date = new Date()): boolean {
  const expires = Date.parse(quoteExpiresAt);
  if (!Number.isFinite(expires)) return true;
  return expires <= now.getTime();
}

export function parseFxRateRonPerUsd(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : Number(String(raw ?? "").trim());
  if (!Number.isFinite(n) || n <= 0 || n > 20) return null;
  return n;
}

export async function resolveFxRateRonPerUsd(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<number> {
  const fromEnv = parseFxRateRonPerUsd(env.BASE_USDC_FX_RON_PER_USD);
  if (fromEnv) return fromEnv;

  const response = await fetchImpl("https://api.frankfurter.app/latest?from=USD&to=RON", {
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error("fx_rate_unavailable");
  }
  const body = (await response.json().catch(() => null)) as
    | { rates?: { RON?: unknown } }
    | null;
  const rate = parseFxRateRonPerUsd(body?.rates?.RON);
  if (!rate) throw new Error("fx_rate_unavailable");
  return rate;
}

export function readBaseUsdcChainConfig(
  env: Record<string, string | undefined> = process.env,
): BaseUsdcChainConfig | null {
  if (!isBaseUsdcCheckoutEnabled(env)) return null;
  const builderCode = readPublicBaseBuilderCode(env);
  const treasuryAddress = readPublicBaseTreasuryAddress(env);
  if (!builderCode || !treasuryAddress) return null;

  const chainEnv = resolvePublicBaseChainEnv(env);
  const chainId = publicBaseChainId(chainEnv);
  return {
    chainEnv,
    chainId,
    chain: chainEnv === "mainnet" ? base : baseSepolia,
    usdcAddress: chainEnv === "mainnet" ? BASE_MAINNET_USDC : BASE_SEPOLIA_USDC,
    rpcUrl: resolveBaseRpcUrl(chainEnv, env),
    treasuryAddress,
    builderCode,
    dataSuffix: encodeBuilderDataSuffix(builderCode),
  };
}

export function usdcAmountLabel(units: bigint | number | string): string {
  const value = typeof units === "bigint" ? units : BigInt(String(units));
  const scale = BigInt(1_000_000);
  const whole = value / scale;
  const frac = (value % scale).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole.toString()}.${frac}` : whole.toString();
}
