/**
 * Mora keeper: finalizes pending payments as soon as their undo window closes.
 *
 * `finalize` needs no special rights, so this is a convenience, not a trusted
 * party: if the keeper stops, the sender, the recipient or anyone else can
 * still finalize, and the app offers a "Finalize now" button for that.
 *
 * Configuration (all optional):
 *   KEEPER_SECRET     testnet secret key to pay fees from; otherwise one is
 *                     created, funded by Friendbot, and kept in keeper/.keeper-key
 *   MORA_CONTRACT_ID  contract to watch (defaults to the deployed testnet one)
 *   RPC_URL           Stellar RPC endpoint
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client, Keypair, Status, contract, networks } from "mora-client";

const RPC_URL = process.env.RPC_URL ?? "https://soroban-testnet.stellar.org";
const CONTRACT_ID = process.env.MORA_CONTRACT_ID ?? networks.testnet.contractId;
const PASSPHRASE = networks.testnet.networkPassphrase;
const TICK_MS = 4000;
/** Ledger time can trail the wall clock by a ledger or two. */
const CLOCK_MARGIN_SECS = 2;
const KEY_FILE = join(dirname(fileURLToPath(import.meta.url)), "..", ".keeper-key");

const STATUS_NAME: Record<number, string> = { 0: "pending", 1: "final", 2: "undone", 3: "returned" };

async function loadKeypair(): Promise<Keypair> {
  if (process.env.KEEPER_SECRET) return Keypair.fromSecret(process.env.KEEPER_SECRET);
  if (existsSync(KEY_FILE)) return Keypair.fromSecret(readFileSync(KEY_FILE, "utf8").trim());

  const keypair = Keypair.random();
  const response = await fetch(`https://friendbot.stellar.org/?addr=${keypair.publicKey()}`);
  if (!response.ok) throw new Error(`Friendbot could not fund the keeper (${response.status})`);
  writeFileSync(KEY_FILE, keypair.secret() + "\n", { mode: 0o600 });
  log(`created and funded a testnet keeper account, saved to ${KEY_FILE}`);
  return keypair;
}

function log(message: string): void {
  console.log(`${new Date().toISOString().slice(11, 19)}  ${message}`);
}

async function main(): Promise<void> {
  const keypair = await loadKeypair();
  const { signTransaction } = contract.basicNodeSigner(keypair, PASSPHRASE);
  const mora = new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: keypair.publicKey(),
    signTransaction,
  });

  /** Pending payments by id, with the time their window closes. */
  const pending = new Map<number, number>();
  let scanned = 0;
  // Start a little back so payments still pending from before a restart are picked up.
  const count = Number((await mora.payment_count()).result);
  scanned = Math.max(0, count - 200);
  log(`watching ${CONTRACT_ID} as ${keypair.publicKey()} (payments so far: ${count})`);

  async function tick(): Promise<void> {
    const total = Number((await mora.payment_count()).result);
    for (; scanned < total; scanned++) {
      const p = (await mora.get_payment({ id: BigInt(scanned) })).result;
      if (p.status === Status.Pending) {
        pending.set(scanned, Number(p.finalize_at));
        log(`#${scanned} pending, window closes in ${Math.max(0, Number(p.finalize_at) - Math.floor(Date.now() / 1000))} s`);
      }
    }

    const now = Date.now() / 1000;
    for (const [id, finalizeAt] of pending) {
      if (now < finalizeAt + CLOCK_MARGIN_SECS) continue;
      const current = (await mora.get_payment({ id: BigInt(id) })).result;
      if (current.status !== Status.Pending) {
        log(`#${id} already ${STATUS_NAME[current.status]}, nothing to do`);
        pending.delete(id);
        continue;
      }
      try {
        const sent = await (await mora.finalize({ id: BigInt(id) })).signAndSend();
        log(`#${id} finalized → ${STATUS_NAME[sent.result]}  tx ${sent.sendTransactionResponse?.hash ?? "?"}`);
        pending.delete(id);
      } catch (error) {
        // Usually the ledger clock has not reached the deadline yet; try again next tick.
        log(`#${id} not finalized yet: ${(error as Error).message.split("\n")[0]}`);
      }
    }
  }

  for (;;) {
    try {
      await tick();
    } catch (error) {
      log(`tick failed, retrying: ${(error as Error).message.split("\n")[0]}`);
    }
    await new Promise((resolve) => setTimeout(resolve, TICK_MS));
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
