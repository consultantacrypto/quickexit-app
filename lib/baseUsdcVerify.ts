/**
 * Pure Base USDC payment verification helpers.
 * Replay classification is independent of RPC so CI can assert it without a chain.
 */

import {
  decodeEventLog,
  getAddress,
  isAddressEqual,
  parseAbiItem,
  type Hex,
  type TransactionReceipt,
} from "viem";
import { txInputHasBuilderAttribution } from "@/lib/baseAttribution";

export const USDC_TRANSFER_EVENT = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

export type BaseUsdcOrderStatus = "pending" | "paid" | "expired" | "failed";

export type ReplayDecision =
  | { action: "accept" }
  | { action: "idempotent"; orderId: string }
  | { action: "reject"; code: "tx_hash_replay" | "order_already_paid" | "order_not_pending" };

export function classifyTxHashReplay(input: {
  orderId: string;
  orderStatus: string;
  orderTxHash: string | null | undefined;
  incomingTxHash: string;
  existingOrderIdForTx: string | null;
}): ReplayDecision {
  const incoming = input.incomingTxHash.trim().toLowerCase();
  const stored = String(input.orderTxHash ?? "")
    .trim()
    .toLowerCase();

  if (input.existingOrderIdForTx && input.existingOrderIdForTx !== input.orderId) {
    return { action: "reject", code: "tx_hash_replay" };
  }

  if (input.orderStatus === "paid") {
    if (stored && stored === incoming) {
      return { action: "idempotent", orderId: input.orderId };
    }
    return { action: "reject", code: "order_already_paid" };
  }

  if (input.orderStatus !== "pending") {
    return { action: "reject", code: "order_not_pending" };
  }

  if (input.existingOrderIdForTx === input.orderId && stored === incoming) {
    return { action: "idempotent", orderId: input.orderId };
  }

  return { action: "accept" };
}

export type TransferMatch =
  | { ok: true; from: `0x${string}`; to: `0x${string}`; value: bigint }
  | { ok: false; code: "missing_transfer" | "wrong_treasury" | "insufficient_amount" };

export function findTreasuryUsdcTransfer(input: {
  receipt: Pick<TransactionReceipt, "logs" | "status">;
  tokenAddress: string;
  treasuryAddress: string;
  expectedAmount: bigint;
}): TransferMatch {
  if (input.receipt.status !== "success") {
    return { ok: false, code: "missing_transfer" };
  }

  let sawTokenTransfer = false;
  let sawTreasury = false;

  for (const log of input.receipt.logs) {
    if (!isAddressEqual(log.address, getAddress(input.tokenAddress))) continue;
    try {
      const decoded = decodeEventLog({
        abi: [USDC_TRANSFER_EVENT],
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName !== "Transfer") continue;
      sawTokenTransfer = true;
      const to = decoded.args.to;
      const from = decoded.args.from;
      const value = decoded.args.value;
      if (!isAddressEqual(to, getAddress(input.treasuryAddress))) continue;
      sawTreasury = true;
      if (value >= input.expectedAmount) {
        return { ok: true, from, to, value };
      }
    } catch {
      continue;
    }
  }

  if (sawTreasury) return { ok: false, code: "insufficient_amount" };
  if (sawTokenTransfer) return { ok: false, code: "wrong_treasury" };
  return { ok: false, code: "missing_transfer" };
}

export function verifyUsdcPaymentCalldata(input: {
  txTo: string | null | undefined;
  txInput: string | null | undefined;
  tokenAddress: string;
  dataSuffix: Hex | string;
  builderCode: string;
}): { ok: true } | { ok: false; code: "wrong_token" | "missing_builder_suffix" } {
  if (!input.txTo || !isAddressEqual(getAddress(input.txTo), getAddress(input.tokenAddress))) {
    return { ok: false, code: "wrong_token" };
  }
  if (
    !txInputHasBuilderAttribution({
      txInput: input.txInput,
      dataSuffix: String(input.dataSuffix),
      builderCode: input.builderCode,
    })
  ) {
    return { ok: false, code: "missing_builder_suffix" };
  }
  return { ok: true };
}
