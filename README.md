<p align="center">
  <img src="app/public/mora.svg" width="64" height="64" alt="Mora logo">
</p>

<h1 align="center">Mora</h1>

<p align="center"><b>An undo button for Stellar payments: a Soroban contract holds each payment for a short window, and only the sender can take it back.</b></p>

<p align="center">
  <a href="https://mora-undo.vercel.app"><b>Live demo: mora-undo.vercel.app</b></a>
</p>

<p align="center">
  <a href="https://mora-undo.vercel.app"><img src="https://img.shields.io/badge/live_demo-mora--undo.vercel.app-000000?logo=vercel" alt="Live demo"></a>
  <img src="https://img.shields.io/badge/Stellar-testnet-000000?logo=stellar&logoColor=white" alt="Stellar testnet">
  <img src="https://img.shields.io/badge/Soroban-Rust_SDK_30-7d00ff" alt="Soroban">
  <a href="https://github.com/Jfash-cmd/mora/actions/workflows/ci.yml"><img src="https://github.com/Jfash-cmd/mora/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/contract_tests-18_of_18-2ea043" alt="18 of 18 contract tests pass">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT"></a>
  <a href="https://stellar.expert/explorer/testnet/contract/CCAKFXWQIG22SBVB54ARYWTWIIXSI2PECHH6CL2EWZKSZRTGIEXX6OWU"><img src="https://img.shields.io/badge/contract-live_on_testnet-16a06a" alt="Contract on testnet"></a>
</p>

A crypto payment is final the moment you press send. Paste the wrong address, or a scammer's copy of your friend's, and the money is gone: no bank, no support line, no chargeback. Mora puts a pause in between. Your payment waits in a smart contract for **30 seconds** if you've paid the person before, **2 minutes** if they're new, and **24 hours** if something looks wrong. Until then you can undo it and **every stroop comes back**. After that it lands on its own and is final, like any Stellar payment.

![Mora landing page: Sent money to the wrong person? Undo it before it lands.](docs/img/hero.png)

### For judges: one screen

**The contract:** one Soroban contract, [267 lines of Rust](contracts/mora/src/lib.rs), with no owner, no admin key and no upgrade function. Money can only go back to the sender or on to the person paid. Live on testnet at [`CCAKFX…6OWU`](https://stellar.expert/explorer/testnet/contract/CCAKFXWQIG22SBVB54ARYWTWIIXSI2PECHH6CL2EWZKSZRTGIEXX6OWU).<br>
**Every path proven on testnet:** sent and undone, sent and finalized by someone with no special rights, confirmed early, and deposited to an account that turned undo off, the way an exchange would. Each has its transactions linked in [docs/testnet-run.md](docs/testnet-run.md).<br>
**Refused on testnet, too:** undoing twice (`NotPending`), finalizing early (`WindowOpen`), undoing a payment that doesn't exist (`NotFound`).<br>
**What runs on testnet is this code:** `stellar contract build` on this repo gives wasm hash `1ea06804…47d2`, the same hash as the deployed contract.<br>
**18 of 18 contract tests pass** (`cargo test`), clippy reports nothing, and CI runs both on every push. The tests go from "only the sender can undo" to "a payment that can't be delivered comes back instead of getting stuck".<br>
**Cost:** a send is about **0.108 XLM** in network fees, most of it rent for the payment record; an undo about **0.0008 XLM**. Mora itself charges nothing.<br>
**Six checks before you send** decide the window: the account exists, it can accept XLM, it doesn't need a memo, you've paid it before, it isn't a lookalike of a contact, and the amount is normal.<br>
**Why Stellar, in four lines:**<br>
1. Ledgers close in about 5 seconds, so a 30 second undo window is real, not a rounding error.<br>
2. Fees are a fraction of a cent, so holding a payment for a few minutes costs about a tenth of an XLM.<br>
3. The Stellar Asset Contract makes plain XLM usable inside a contract, so nobody needs a wrapped token.<br>
4. Anyone can call `finalize`, so the money never depends on Mora's servers being up.<br>
**Try it:** open **[mora-undo.vercel.app](https://mora-undo.vercel.app)** and click **Create practice accounts**. No wallet or install needed. To run it yourself: `npm install && npm run demo`.<br>
**Links:** [testnet run](docs/testnet-run.md) · [contract](contracts/mora/src/lib.rs) · [contract tests](contracts/mora/src/test.rs) · [keeper](keeper/src/keeper.ts) · [the pre-send checks](app/src/lib/checks.ts)

## What it does

1. You type who you're paying and how much.
2. Mora runs six checks on the address and picks an undo window: 30 seconds for someone you've paid before, 2 minutes for someone new, 24 hours if something looks wrong.
3. If the address copies the first and last four characters of a contact's address, Mora shows both side by side and won't send until you tick that you've checked with them.
4. The payment goes into the Mora contract. You see a countdown and an **Undo** button. The person you're paying sees it on its way, and can tap **Yes, that's me**.
5. Press undo before the time runs out and the full amount comes back to you.
6. When the time runs out, the payment goes to the person you paid. A small helper program, the keeper, completes it within seconds, but anyone can.
7. Exchanges, OTC desks and protocols can turn undo off for their own address. Deposits to them are final at once, so nobody can deposit, trade or withdraw against the balance, then pull the deposit back. Senders see that before they pay.

**Why it matters.** Sending to the wrong address is one of the most common ways people lose crypto, and address poisoning makes it easy: a scammer creates an address that starts and ends like one you've used, so it passes the quick glance most people give a 56 character string. On every chain the payment is final at once. Mora gives people what card payments and bank transfers have always had: a moment to notice.

**Who it is for.** Wallets and payment apps on Stellar that want a safer send button: the contract is the reusable part, and any app can call it. People paying someone for the first time. Exchanges and protocols, whose deposit addresses stay final at once, so an undo button can't be used to double-spend against them.

**What is missing for real use.** A security audit of the contract. Mainnet deployment. Tested support for real wallets beyond the demo accounts. Lookalike detection that knows more than your own contacts and past payments. These are listed under [Scope of this build](#scope-of-this-build).

## Judges: start here

| Path | What you see | Sign in | Minutes |
|---|---|---|---|
| **A. Try the live demo** | Open [mora-undo.vercel.app](https://mora-undo.vercel.app). Click **Create practice accounts** and you get Alice (you), Bob (someone new), Carol (a friend you've paid twice) and Orbit Exchange (an exchange that turned undo off for deposits), all funded with test XLM. Pay Bob and undo it, pay Carol, then paste the scam copy of Carol's address and watch it get caught. On the live site no keeper runs, so when a window closes you finish the payment with **Complete the payment**; locally, `npm run demo` also starts the keeper. | None | 5 |
| **B. Check it on chain** | [docs/testnet-run.md](docs/testnet-run.md) links every transaction on Stellar Expert: a send and undo, a send finalized by the recipient, an early confirm, and a deposit to a final-only account. | None | 3 |
| **C. Read the contract** | [contracts/mora/src/lib.rs](contracts/mora/src/lib.rs), 267 lines, and its [18 tests](contracts/mora/src/test.rs). | None | 10 |

<p align="center">
  <img src="docs/img/demo.png" width="49%" alt="The demo: a payment to Bob waiting with 0:56 left to undo; Bob sees it on its way and can tap Yes, that's me">
  <img src="docs/img/scam.png" width="49%" alt="A scam copy of Carol's address caught: same start, same end, different middle, shown side by side">
</p>

## How it works

<p align="center">
  <img src="docs/img/flow.png" width="80%" alt="You send; the Mora contract holds it; it goes back to you if you undo, or to Bob when time is up; anywhere else is refused">
</p>

**The tour, one payment from start to finish**

1. **The app checks the address.** [`runChecks()`](app/src/lib/checks.ts#L48) reads the recipient's account from Stellar RPC with [`loadAccounts()`](app/src/lib/stellar.ts#L39): does it exist, can it hold the token, has it set the exchange "memo required" flag (SEP-29). It compares the address with your contacts and past recipients using [`findLookalike()`](app/src/lib/checks.ts#L140), and the amount with what you've sent them before. Any failed check makes it a risky payment, any warning a new one ([checks.ts#L122](app/src/lib/checks.ts#L122)).
2. **The risk level picks the window.** [SendFlow.tsx#L75](app/src/components/SendFlow.tsx#L75) maps the level to 30 s, 2 min or 24 h (`WINDOWS` in [config.ts](app/src/config.ts)), or to 0 if the recipient is final-only.
3. **The contract takes the money.** [`send()`](contracts/mora/src/lib.rs#L49) checks the sender signed, moves the tokens from the sender into the contract, and records the payment with its deadline. A zero window, or a final-only recipient, pays the recipient directly instead.
4. **The sender can undo.** [`undo()`](contracts/mora/src/lib.rs#L109) needs the sender's signature and an open window, and sends the full amount back. It works once: afterwards the payment is no longer pending.
5. **The recipient can say "that's me".** [`acknowledge()`](contracts/mora/src/lib.rs#L141) records it. With "Risky payments need a yes" turned on, a risky payment nobody acknowledged comes back instead of being delivered.
6. **The sender can skip the wait.** [`confirm()`](contracts/mora/src/lib.rs#L126) makes the payment final at once.
7. **When time is up, anyone completes it.** [`finalize()`](contracts/mora/src/lib.rs#L161) needs no signature. It pays the recipient, or returns the money if the recipient can't receive it, so funds can never get stuck. The [keeper](keeper/src/keeper.ts#L64) watches for pending payments and calls it 2 seconds after each deadline; if the keeper is down, the app offers a **Complete the payment** button.
8. **Exchanges opt out.** [`set_final_only()`](contracts/mora/src/lib.rs#L198) needs the account's own signature, so only an exchange can turn undo off for its own deposit address. From then on every payment to it is delivered at once.
9. **The app reads it all back.** [`readRecentPayments()`](app/src/lib/mora.ts#L151) reads payment records straight from contract storage through Stellar RPC, and [`useLedger()`](app/src/hooks.ts#L18) refreshes them every 3 seconds. Every change also emits a contract event (`Sent`, `Undone`, `Finalized`, `Returned`, `Acknowledged`, `FinalOnlySet`, in [events.rs](contracts/mora/src/events.rs)).

## Measured, not guessed

### On Stellar testnet

Run on 19 December 2026 against the deployed contract ([docs/testnet-run.md](docs/testnet-run.md)).

| Result | What it means | Evidence |
|---|---|---|
| **10 XLM sent, 10 XLM back** | A payment with a 10 minute window, undone by the sender. The full amount came back. | [send](https://stellar.expert/explorer/testnet/tx/b5bd2d484596ad20bdff6250c355e248540a5a7bce059894731677bfc56858e9), [undo](https://stellar.expert/explorer/testnet/tx/c5b0e7725841f8257b0429f987804372ec81caf44b4c941fee5800dca8a5bce9) |
| **Finalized by the recipient** | A 5 XLM payment with a 20 second window, completed after the deadline by an account with no special rights. | [send](https://stellar.expert/explorer/testnet/tx/9615dff38990ee703c9a8da20481138b1bf97154d71d427f5cfde8af4421b667), [finalize](https://stellar.expert/explorer/testnet/tx/cb9ad617ad9066bf2f2b3d535ddd0ad16a00de25535cc41535ea633950451849) |
| **Final early** | A 3 XLM payment with a 24 hour window, made final at once by the sender's confirm. | [send](https://stellar.expert/explorer/testnet/tx/ca5014d10086ad8ad1523a62c84ad4c54be48462bc3f709410b1bef47e5a7338), [confirm](https://stellar.expert/explorer/testnet/tx/b5183afcdc40757c8885108db72c6f010b387f79034eaeb8105fdd7a9ad3a289) |
| **No undo for exchange deposits** | The recipient turned on final-only, as an exchange would. A 2 XLM payment that asked for a 24 hour window was final at once. | [final-only on](https://stellar.expert/explorer/testnet/tx/6722766383b8e4b64796909262cb3b2fc21561c8f4df662e233b5efe976455ae), [payment](https://stellar.expert/explorer/testnet/tx/d3a6615466bb9e5e679f05dcc2a782370135999459275554a11b06cdd9488286) |
| **3 of 3 bad calls refused** | Undo twice: `NotPending` (#4). Finalize before the deadline: `WindowOpen` (#6). Undo a payment that doesn't exist: `NotFound` (#3). | [docs/testnet-run.md](docs/testnet-run.md) |
| **0.108 XLM a send, 0.0008 XLM an undo** | Network fees. Most of a send is rent for the payment record, which is kept for 7 days of ledgers so any payment can still be settled. | [docs/testnet-run.md](docs/testnet-run.md), [lib.rs#L27](contracts/mora/src/lib.rs#L27) |

### Same code as on chain

| Check | Result |
|---|---|
| `stellar contract build` (Stellar CLI 30.1.0, Rust 1.100.1) | Wasm hash `1ea068042fec1dbfe209d6f9ae138ce60169f02f2561c91051bdc2a2ddd547d2` |
| Hash of the contract deployed at `CCAKFX…6OWU` | `1ea068042fec1dbfe209d6f9ae138ce60169f02f2561c91051bdc2a2ddd547d2` ([deploy record](docs/testnet-run.md)) |

### Contract tests

`cargo test`: **18 of 18 pass.** They cover: funds stay in the contract until final; only the sender can send and undo; undo returns the full amount and works once; undo fails once the window closes; finalize waits for the deadline and needs no signature; a zero window delivers at once; final-only recipients are paid at once, and only the account itself can turn that on; an unacknowledged risky payment comes back and an acknowledged one is delivered; a payment that can't be delivered comes back instead of getting stuck; bad input is refused; payments don't affect each other. All in [test.rs](contracts/mora/src/test.rs).

## Why Stellar

1. **Fast, cheap ledgers make short windows real.** Ledgers close in about 5 seconds, so a 30 second window is six ledgers, and holding a payment costs about 0.1 XLM. On a slow or expensive chain, an undo window would be too long to be useful or cost more than the payment.
2. **Native XLM works inside the contract.** The Stellar Asset Contract (`CDLZFC…CYSC`) is XLM as a Soroban token, so Mora holds real XLM, not a wrapped copy.
3. **Authorization is built in.** `require_auth()` makes "only the sender can undo" and "only the exchange can turn undo off for its own address" one line each, and Soroban checks the signatures.
4. **Nobody has to be trusted to finish a payment.** `finalize` needs no signature, so the keeper is a convenience: if it's down, the sender, the recipient or anyone else can complete the payment.

## Stellar evidence

Each Stellar feature is there for one outcome.

| Stellar feature | Where in the code | Output that shows it |
|---|---|---|
| **Soroban contract with no admin** | [lib.rs](contracts/mora/src/lib.rs): no owner, no upgrade function, no admin key. Money moves only in `send`, `undo`, `confirm` and `finalize`. | Contract [`CCAKFX…6OWU`](https://stellar.expert/explorer/testnet/contract/CCAKFXWQIG22SBVB54ARYWTWIIXSI2PECHH6CL2EWZKSZRTGIEXX6OWU) on testnet |
| **`require_auth`** | `from.require_auth()` in [`send()`](contracts/mora/src/lib.rs#L49), `payment.from.require_auth()` in [`undo()`](contracts/mora/src/lib.rs#L109), `account.require_auth()` in [`set_final_only()`](contracts/mora/src/lib.rs#L198). `finalize()` has none, on purpose. | Tests `send_requires_sender_auth`, `finalize_needs_no_auth`, `set_final_only_requires_the_account_itself`; on testnet the recipient finalized a payment |
| **Stellar Asset Contract** | `TOKEN` in [config.ts](app/src/config.ts): native XLM through its asset contract. | Every payment in [docs/testnet-run.md](docs/testnet-run.md) |
| **Contract events** | Six events in [events.rs](contracts/mora/src/events.rs), published on every change. | Shown on each transaction in Stellar Expert |
| **Storage rent (TTL)** | Payment records kept for 7 days of ledgers, the contract instance extended in small steps ([lib.rs#L27](contracts/mora/src/lib.rs#L27)), so no user pays for a long extension. | 0.108 XLM per send, measured |
| **Stellar RPC `getLedgerEntries`** | [`loadAccounts()`](app/src/lib/stellar.ts#L39) reads every account in one request; [`readPayments()`](app/src/lib/mora.ts#L134) reads payment records straight from contract storage. | The app runs on Stellar RPC alone, with no Horizon |
| **SEP-29 memo required** | `config.memo_required` read in [`loadAccounts()`](app/src/lib/stellar.ts#L39). | The "No extra note needed" check |
| **Friendbot** | [`setupDemo()`](app/src/lib/demo.ts#L23) creates and funds the practice accounts. | "Create practice accounts" in the demo |
| **TypeScript bindings** | [packages/mora-client](packages/mora-client), generated with `stellar contract bindings typescript`. | Used by the app and the keeper |
| **Freighter** | [`connectWallet()`](app/src/lib/signers.ts#L25). | "Connect my wallet" in the demo (see [Scope](#scope-of-this-build)) |

## Build and run

| You need | For |
|---|---|
| Node 22.12 or later | The app and the keeper |
| Rust with the `wasm32v1-none` target, and the Stellar CLI | Only to build, test or redeploy the contract |

### 1. Run the demo

```sh
npm install      # also builds packages/mora-client
npm run demo     # the app on http://127.0.0.1:5173, and the keeper
```

No environment variables are needed: the app uses the deployed testnet contract. Without `KEEPER_SECRET`, the keeper creates a testnet key, funds it with Friendbot and keeps it in `keeper/.keeper-key` (git-ignored).

Optional settings: `VITE_MORA_CONTRACT_ID` and `VITE_RPC_URL` for the app; `MORA_CONTRACT_ID`, `RPC_URL` and `KEEPER_SECRET` for the keeper.

### 2. Test

```sh
cargo test       # the 18 contract tests
cargo clippy --all-targets -- -D warnings
npm test         # cargo test, then type-check the app and the keeper
```

### 3. Build and deploy your own copy

```sh
stellar contract build
stellar contract deploy --wasm target/wasm32v1-none/release/mora.wasm \
  --source-account <identity> --network testnet --alias mora
```

Use `stellar contract build`, not `cargo build`. After changing the contract's interface, regenerate the bindings:

```sh
stellar contract bindings typescript --network testnet --contract-id <id> \
  --output-dir packages/mora-client --overwrite
```

Then start the demo against your copy with `VITE_MORA_CONTRACT_ID=<id>` and `MORA_CONTRACT_ID=<id>`.

## Repo map

| Folder | What is in it |
|---|---|
| [contracts/mora](contracts/mora) | The Soroban contract: [lib.rs](contracts/mora/src/lib.rs) logic, [types.rs](contracts/mora/src/types.rs) storage and errors, [events.rs](contracts/mora/src/events.rs) events, [test.rs](contracts/mora/src/test.rs) tests |
| [app](app) | The web app (Vite, React, TypeScript): the landing page, the live demo, and the pre-send checks in [lib/checks.ts](app/src/lib/checks.ts) |
| [keeper](keeper) | The Node service that completes payments when their window closes |
| [packages/mora-client](packages/mora-client) | TypeScript bindings generated from the deployed contract |
| [scripts](scripts) | [find-lookalike.mjs](scripts/find-lookalike.mjs), which generated the scam copy of Carol's address for the demo |
| [docs](docs) | [testnet-run.md](docs/testnet-run.md) with every transaction, and the README images |

## Scope of this build

- Mora runs on Stellar testnet with practice money. It is not deployed to mainnet, and the contract has not been audited.
- The demo creates practice accounts in your browser and keeps their testnet keys in local storage. Never put a real key there.
- "Connect my wallet" uses Freighter on testnet. It is built, but it was not tested end to end for this submission; the demo accounts were.
- Lookalike detection compares against your own contacts and past recipients only. An address you've never seen can't be compared with anything.
- The windows Mora uses for real are 30 seconds, 2 minutes and 24 hours. The demo shortens the last two to 1 and 3 minutes, with a switch to turn that off.
- The keeper is a convenience, not a trusted party: it has no special rights, and payments can be completed without it.
- An undo window protects against mistakes you notice in time. Once a payment is final, it is final.

## Licence

MIT, see [LICENSE](LICENSE).

Built for Stellar Hacks: Full Orbit.
