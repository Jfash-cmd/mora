# Agent instructions

Mora: Stellar payments with an undo window. A Soroban contract holds each payment for a window chosen by risk checks; the sender can undo it, and anyone can finalize it once the window closes.

## Layout

- `contracts/mora/` — the Soroban contract (Rust, `#![no_std]`): `src/lib.rs` logic, `src/types.rs` storage types and errors, `src/events.rs` events, `src/test.rs` tests
- `packages/mora-client/` — TypeScript bindings generated from the deployed contract
- `app/` — the web app (Vite + React): pre-send checks, undo, the recipient's view
- `keeper/` — a Node service that finalizes payments when their window closes
- `scripts/find-lookalike.mjs` — finds a lookalike address pair for the demo
- `docs/testnet-run.md` — contract ID and transactions that verify each path

## Run the demo

```sh
npm install      # also builds packages/mora-client
npm run demo     # app on http://127.0.0.1:5173 plus the keeper
```

No environment variables are needed. Optional: `VITE_MORA_CONTRACT_ID`, `VITE_RPC_URL`, `VITE_HORIZON_URL` (app); `MORA_CONTRACT_ID`, `RPC_URL`, `KEEPER_SECRET` (keeper). Without `KEEPER_SECRET`, the keeper creates a testnet key, funds it with Friendbot, and keeps it in `keeper/.keeper-key` (git-ignored).

## Contract: build, test, deploy

```sh
cargo test                      # contract tests
stellar contract build          # wasm in target/wasm32v1-none/release/mora.wasm
stellar contract deploy --wasm target/wasm32v1-none/release/mora.wasm \
  --source-account <identity> --network testnet --alias mora
```

Use `stellar contract build`, not `cargo build --target wasm32v1-none`. It needs the `wasm32v1-none` target (`rustup target add wasm32v1-none`).

After changing the contract's interface, regenerate the bindings:

```sh
stellar contract bindings typescript --network testnet --contract-id <id> \
  --output-dir packages/mora-client --overwrite
```

## Type checks

```sh
npm run typecheck -w app
npm run typecheck -w keeper
```
