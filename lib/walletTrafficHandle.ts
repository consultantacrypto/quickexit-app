import {
  MAX_WALLET_TRAFFIC_BODY_BYTES,
  parseWalletTrafficBody,
  recordWalletTrafficEvent,
  walletTrafficWriteAllowed,
  type WalletTrafficStore,
} from "./walletTraffic";

export type WalletTrafficHandleResult = {
  status: 204;
  outcome: "ignored" | "inserted" | "duplicate" | "failed";
};

/** Always resolves. The route turns every outcome into an empty 204. */
export async function handleWalletTrafficPost(input: {
  sameOrigin: boolean;
  rateAllowed: boolean;
  bodyText: string;
  vercelEnv?: string | null;
  supabaseUrl?: string | null;
  openStore: () => WalletTrafficStore | null;
}): Promise<WalletTrafficHandleResult> {
  const ignored = (): WalletTrafficHandleResult => ({ status: 204, outcome: "ignored" });
  try {
    if (!input.sameOrigin || !input.rateAllowed) return ignored();
    if (input.bodyText.length > MAX_WALLET_TRAFFIC_BODY_BYTES) return ignored();

    let raw: unknown = null;
    if (input.bodyText) {
      try {
        raw = JSON.parse(input.bodyText) as unknown;
      } catch {
        return ignored();
      }
    }

    const parsed = parseWalletTrafficBody(raw);
    if (!parsed.ok) return ignored();
    if (
      !walletTrafficWriteAllowed({
        vercelEnv: input.vercelEnv,
        supabaseUrl: input.supabaseUrl,
      })
    ) {
      return ignored();
    }

    const store = input.openStore();
    if (!store) return ignored();
    const outcome = await recordWalletTrafficEvent(store, parsed.event);
    if (outcome === "inserted" || outcome === "duplicate" || outcome === "failed") {
      return { status: 204, outcome };
    }
    return ignored();
  } catch {
    return ignored();
  }
}
