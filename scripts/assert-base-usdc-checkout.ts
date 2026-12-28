/**
 * Phase 1 Base USDC checkout asserts.
 * CI-safe: no RPC, no Supabase writes, no Stripe mutation.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Attribution } from "ox/erc8021";
import {
  BASE_USDC_QUOTE_TTL_MS,
  encodeBuilderDataSuffix,
  isQuoteExpired,
  quoteExpiresAtIso,
  resolveBaseRpcUrl,
  ronToUsdcUnits,
  txInputHasBuilderAttribution,
} from "../lib/baseAttribution";
import {
  isBaseUsdcCheckoutEnabled,
  resolvePublicBaseChainEnv,
} from "../lib/baseUsdcPublic";
import { classifyTxHashReplay } from "../lib/baseUsdcVerify";

function fail(message: string): never {
  console.error(`FAIL ${message}`);
  process.exit(1);
}

function assert(condition: unknown, message: string) {
  if (!condition) fail(message);
}

const builderCode = "bc_testcode";
const suffix = encodeBuilderDataSuffix(builderCode);
const oxSuffix = Attribution.toDataSuffix({ codes: [builderCode] });
assert(suffix.toLowerCase() === String(oxSuffix).toLowerCase(), "suffix matches ox Attribution.toDataSuffix");
assert(suffix.toLowerCase().endsWith("80218021802180218021802180218021"), "suffix ends with ERC-8021 marker");

const transferCalldata =
  "0xa9059cbb000000000000000000000000833589fcd6edb6e08f4c7c32d4f71b54bda029130000000000000000000000000000000000000000000000000000000000000001";
const attributed = `${transferCalldata}${suffix.slice(2)}`;
assert(
  txInputHasBuilderAttribution({
    txInput: attributed,
    dataSuffix: suffix,
    builderCode,
  }),
  "attributed calldata matches builder suffix",
);
assert(
  txInputHasBuilderAttribution({
    txInput: attributed.toUpperCase().replace("0X", "0x"),
    dataSuffix: suffix,
    builderCode,
  }),
  "suffix match is case-insensitive",
);
assert(
  !txInputHasBuilderAttribution({
    txInput: transferCalldata,
    dataSuffix: suffix,
    builderCode,
  }),
  "plain transfer without suffix is rejected",
);

const units = ronToUsdcUnits(179, 4.5);
assert(units === 39777778n, `179 RON at 4.5 RON/USD => 39.777778 USDC units, got ${units}`);
const mediaUnits = ronToUsdcUnits(49, 5);
assert(mediaUnits === 9800000n, "49 RON at 5 RON/USD is exact 9.8 USDC");

let threw = false;
try {
  ronToUsdcUnits(0, 4.5);
} catch {
  threw = true;
}
assert(threw, "zero RON is rejected");

const now = new Date("2026-12-23T12:00:00.000Z");
const expires = quoteExpiresAtIso(now);
assert(Date.parse(expires) - now.getTime() === BASE_USDC_QUOTE_TTL_MS, "quote lock is 15 minutes");
assert(!isQuoteExpired(expires, now), "fresh quote is valid");
assert(isQuoteExpired(expires, new Date(now.getTime() + BASE_USDC_QUOTE_TTL_MS)), "quote expires at ttl");

assert(
  classifyTxHashReplay({
    orderId: "order-a",
    orderStatus: "pending",
    orderTxHash: null,
    incomingTxHash: "0xabc",
    existingOrderIdForTx: null,
  }).action === "accept",
  "fresh pending order accepts unused tx",
);
assert(
  classifyTxHashReplay({
    orderId: "order-a",
    orderStatus: "paid",
    orderTxHash: "0xabc",
    incomingTxHash: "0xabc",
    existingOrderIdForTx: "order-a",
  }).action === "idempotent",
  "same order + same tx is idempotent",
);
const replay = classifyTxHashReplay({
  orderId: "order-b",
  orderStatus: "pending",
  orderTxHash: null,
  incomingTxHash: "0xabc",
  existingOrderIdForTx: "order-a",
});
assert(replay.action === "reject" && replay.code === "tx_hash_replay", "tx hash cannot pay a second order");

assert(
  !isBaseUsdcCheckoutEnabled({}),
  "checkout stays gated when Base env is missing",
);
assert(
  !isBaseUsdcCheckoutEnabled({
    NEXT_PUBLIC_BASE_BUILDER_CODE: "bc_testcode",
  }),
  "treasury address is required",
);
assert(
  isBaseUsdcCheckoutEnabled({
    NEXT_PUBLIC_BASE_BUILDER_CODE: "bc_testcode",
    NEXT_PUBLIC_BASE_TREASURY_ADDRESS: "0x1111111111111111111111111111111111111111",
  }),
  "builder code + treasury enables checkout",
);
assert(
  resolvePublicBaseChainEnv({ NODE_ENV: "development" }) === "sepolia",
  "non-prod defaults to Base Sepolia",
);
assert(
  resolvePublicBaseChainEnv({ NEXT_PUBLIC_BASE_CHAIN_ENV: "mainnet" }) === "mainnet",
  "explicit mainnet env is honored",
);
assert(
  resolveBaseRpcUrl("sepolia", {}) === "https://sepolia.base.org",
  "server RPC falls back to public Base Sepolia",
);
assert(
  resolveBaseRpcUrl("mainnet", { BASE_RPC_URL: "https://example.invalid/base" }) ===
    "https://example.invalid/base",
  "configured BASE_RPC_URL wins",
);

const rootLayout = readFileSync(resolve("app/layout.tsx"), "utf8");
const localeLayout = readFileSync(resolve("app/[locale]/layout.tsx"), "utf8");
assert(!rootLayout.includes("WagmiProvider"), "root layout does not wrap Wagmi");
assert(!localeLayout.includes("WagmiProvider"), "locale layout does not wrap Wagmi");
assert(!rootLayout.includes("wagmi"), "root layout stays free of wagmi");

const gate = readFileSync(resolve("app/components/base-usdc/BaseUsdcCheckoutGate.tsx"), "utf8");
assert(gate.includes("next/dynamic"), "checkout panel is dynamically imported");
assert(gate.includes("ssr: false"), "wallet UI is client-only");

const panel = readFileSync(resolve("app/components/base-usdc/BaseUsdcCheckoutPanel.tsx"), "utf8");
assert(panel.includes("dataSuffix: order.dataSuffix"), "writeContract receives dataSuffix");
assert(panel.includes("capabilities"), "smart-wallet sendCalls path is present");

const stripeCheckout = readFileSync(resolve("app/api/stripe/checkout/route.ts"), "utf8");
const stripeWebhook = readFileSync(resolve("app/api/stripe/webhook/route.ts"), "utf8");
const legacyCheckout = readFileSync(resolve("app/api/checkout/route.ts"), "utf8");
assert(!stripeCheckout.includes("base-usdc"), "stripe checkout route stays untouched");
assert(!stripeWebhook.includes("base-usdc"), "stripe webhook stays untouched");
assert(!legacyCheckout.includes("base-usdc"), "legacy checkout route stays untouched");

const migration = readFileSync(
  resolve("supabase/migrations/20261223120000_base_usdc_orders.sql"),
  "utf8",
);
assert(migration.includes("CREATE TABLE IF NOT EXISTS public.base_usdc_orders"), "additive table");
assert(migration.includes("tx_hash text UNIQUE"), "tx_hash unique for replay protection");
assert(migration.includes("NOT APPLIED"), "migration is marked not applied");
assert(!/DROP TABLE|ALTER TABLE public\.payments/i.test(migration), "does not alter Stripe payments table");

console.log("OK assert-base-usdc-checkout");
