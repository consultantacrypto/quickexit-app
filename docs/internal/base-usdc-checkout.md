# Base USDC checkout (Phase 1)

Native USDC checkout on Base is additive. Stripe Checkout stays the primary path.

## Gating

The USDC option is hidden unless both public variables are set:

- `NEXT_PUBLIC_BASE_BUILDER_CODE` (`bc_…`)
- `NEXT_PUBLIC_BASE_TREASURY_ADDRESS` (`0x…`)

Optional:

- `NEXT_PUBLIC_BASE_CHAIN_ENV` = `sepolia` | `mainnet` (defaults to `sepolia` outside production)
- `BASE_RPC_URL` (server). Falls back to the public Base RPC for the active chain.
- `BASE_USDC_FX_RON_PER_USD` locks the RON/USD quote rate. If omitted, the server fetches a live USD→RON rate.

Do not apply `supabase/migrations/20261223120000_base_usdc_orders.sql` from this pull request.

## Out of scope

x402 endpoints are Phase 2 and are not part of this change.
