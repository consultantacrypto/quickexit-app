"use client";

import { createConfig, http } from "wagmi";
import { coinbaseWallet, injected } from "wagmi/connectors";
import { base, baseSepolia } from "viem/chains";
import {
  publicBaseChainId,
  resolvePublicBaseChainEnv,
} from "@/lib/baseUsdcPublic";

const chainEnv = resolvePublicBaseChainEnv();
const chain = publicBaseChainId(chainEnv) === 8453 ? base : baseSepolia;

export const baseUsdcWagmiConfig = createConfig({
  chains: [base, baseSepolia],
  connectors: [
    injected({ shimDisconnect: true }),
    coinbaseWallet({ appName: "QuickExit" }),
  ],
  transports: {
    [base.id]: http(),
    [baseSepolia.id]: http(),
  },
  ssr: true,
});

export const baseUsdcActiveChain = chain;
