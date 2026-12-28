/**
 * Client-safe Base USDC checkout gating.
 * Public env only. Missing builder code or treasury hides the option.
 * Never import ox/wagmi from this module — SEO pages must stay free of wallet JS.
 */

const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;
const BUILDER_CODE_RE = /^[a-zA-Z0-9._-]{3,64}$/;

export type BaseChainEnv = "sepolia" | "mainnet";

export function readPublicBaseBuilderCode(
  env: Record<string, string | undefined> = process.env,
): string | null {
  const raw = String(env.NEXT_PUBLIC_BASE_BUILDER_CODE ?? "").trim();
  if (!raw || !BUILDER_CODE_RE.test(raw)) return null;
  return raw;
}

export function readPublicBaseTreasuryAddress(
  env: Record<string, string | undefined> = process.env,
): `0x${string}` | null {
  const raw = String(env.NEXT_PUBLIC_BASE_TREASURY_ADDRESS ?? "").trim();
  if (!ADDRESS_RE.test(raw)) return null;
  return raw as `0x${string}`;
}

export function resolvePublicBaseChainEnv(
  env: Record<string, string | undefined> = process.env,
): BaseChainEnv {
  const raw = String(env.NEXT_PUBLIC_BASE_CHAIN_ENV ?? "")
    .trim()
    .toLowerCase();
  if (raw === "mainnet" || raw === "sepolia") return raw;
  const vercelEnv = String(env.NEXT_PUBLIC_VERCEL_ENV ?? env.VERCEL_ENV ?? "")
    .trim()
    .toLowerCase();
  if (vercelEnv === "production") return "mainnet";
  if (String(env.NODE_ENV ?? "").trim() === "production" && vercelEnv !== "preview") {
    return "mainnet";
  }
  return "sepolia";
}

export function isBaseUsdcCheckoutEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return Boolean(readPublicBaseBuilderCode(env) && readPublicBaseTreasuryAddress(env));
}

export function publicBaseChainId(chainEnv: BaseChainEnv = resolvePublicBaseChainEnv()): 8453 | 84532 {
  return chainEnv === "mainnet" ? 8453 : 84532;
}
