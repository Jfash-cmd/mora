import { Keypair } from "mora-client";
import type { Contact } from "./checks";
import { ExpiryRule, sendPayment, setFinalOnly } from "./mora";
import { demoSigner } from "./signers";
import { fundWithFriendbot, loadAccount } from "./stellar";
import { store, type DemoAccount } from "./store";

/**
 * The demo's lookalike pair, found by scripts/find-lookalike.mjs in under a
 * second. Both share "GB4E" and "HNGL". Only the public addresses exist: no
 * secret key was ever created for either, so nobody can spend from them.
 */
export const CAROL = "GB4EZBBPHERGJUCUZAAEL24FK5OXKBZCYIRNDJLCFKC34DACFURKHNGL";
export const CAROL_IMPOSTOR = "GB4E4L4A75G2U5HNACW3XNYWLZGSRBDEIUFPDIJ33WAGB5UF2GC7HNGL";

export type Progress = (step: string) => void;

/**
 * Create the demo cast on testnet: Alice (sender), Bob (a new contact), Orbit
 * Exchange (an exchange deposit account in final-only mode), and Carol (a
 * contact Alice has paid twice, so she is trusted). Everything is real
 * testnet state.
 */
export async function setupDemo(progress: Progress): Promise<DemoAccount[]> {
  const make = (name: string, role: DemoAccount["role"]): DemoAccount => {
    const kp = Keypair.random();
    return { name, role, secret: kp.secret(), address: kp.publicKey() };
  };
  const accounts = [make("Alice", "sender"), make("Bob", "recipient"), make("Orbit Exchange", "exchange")];
  const [alice, , exchange] = accounts;

  progress("Creating testnet accounts with Friendbot…");
  const fundIfMissing = async (address: string) => {
    if (!(await loadAccount(address)).exists) await fundWithFriendbot(address);
  };
  await Promise.all([...accounts.map((a) => fundWithFriendbot(a.address)), fundIfMissing(CAROL), fundIfMissing(CAROL_IMPOSTOR)]);

  progress("Turning off undo for deposits to Orbit Exchange…");
  await setFinalOnly(demoSigner(exchange.secret), true);

  progress("Giving Alice a payment history with Carol…");
  const aliceSigner = demoSigner(alice.secret);
  for (const amount of [25_000_000n, 40_000_000n]) {
    await sendPayment(aliceSigner, CAROL, amount, 0, ExpiryRule.Release);
  }

  const contacts: Contact[] = [
    { name: "Bob", address: accounts[1].address },
    { name: "Carol", address: CAROL },
    { name: "Orbit Exchange", address: exchange.address },
  ];
  store.saveAccounts(accounts);
  store.saveContacts(contacts);
  return accounts;
}
