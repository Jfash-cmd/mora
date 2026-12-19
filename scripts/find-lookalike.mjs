// Finds two Stellar addresses that share their first 4 and last 4 characters,
// the way address-poisoning scammers make a lookalike of an address you trust.
//
// Usage: node scripts/find-lookalike.mjs
//
// It draws random 32-byte keys and stops at the first pair whose short form
// ("GABC…WXYZ") collides. Only public addresses are printed: no secret key is
// ever created, so nobody can spend from either address. The demo funds both
// with Friendbot so they exist on testnet, then uses them as "Carol" (a
// trusted contact) and the impostor.
import { randomBytes } from "node:crypto";
import { StrKey } from "@stellar/stellar-sdk";

const PREFIX = 4; // "G" plus three characters
const SUFFIX = 4;
const MAX_TRIES = 5_000_000;

const seen = new Map();
const started = Date.now();
for (let i = 1; i <= MAX_TRIES; i++) {
  const address = StrKey.encodeEd25519PublicKey(randomBytes(32));
  const short = address.slice(0, PREFIX) + address.slice(-SUFFIX);
  const twin = seen.get(short);
  if (twin && twin !== address) {
    console.log(`Found after ${i.toLocaleString()} keys in ${((Date.now() - started) / 1000).toFixed(1)} s`);
    console.log(`trusted:  ${twin}`);
    console.log(`impostor: ${address}`);
    process.exit(0);
  }
  seen.set(short, address);
}
console.error(`No pair in ${MAX_TRIES.toLocaleString()} keys; run it again.`);
process.exit(1);
