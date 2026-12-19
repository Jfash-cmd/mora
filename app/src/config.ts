import { networks } from "mora-client";

/** Stellar testnet endpoints. Override any of them with a VITE_ variable. */
export const NETWORK = {
  passphrase: networks.testnet.networkPassphrase,
  rpcUrl: import.meta.env.VITE_RPC_URL ?? "https://soroban-testnet.stellar.org",
  friendbotUrl: "https://friendbot.stellar.org",
  explorer: "https://stellar.expert/explorer/testnet",
};

/** Where Mora's source code lives. */
export const REPO_URL = "https://github.com/Jfash-cmd/mora";

/** The deployed Mora contract (see docs/testnet-run.md). */
export const MORA_CONTRACT_ID: string =
  import.meta.env.VITE_MORA_CONTRACT_ID ?? networks.testnet.contractId;

/** The token the demo sends: native XLM through its Stellar Asset Contract. */
export const TOKEN = {
  code: "XLM",
  contractId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  decimals: 7,
  native: true,
  /** "CODE:ISSUER" of the classic asset behind the token, or "native". */
  asset: "native",
};

export type RiskLevel = "trusted" | "check" | "caution";

/** Undo windows in seconds for each risk level. */
export const WINDOWS: Record<"real" | "demo", Record<RiskLevel, number>> = {
  // What Mora would use for real money.
  real: { trusted: 30, check: 10 * 60, caution: 24 * 60 * 60 },
  // Shorter windows so a demo can show every level finishing on screen.
  demo: { trusted: 30, check: 60, caution: 3 * 60 },
};

/** Lookalike rule: same first and last characters, different middle. */
export const LOOKALIKE = { prefix: 4, suffix: 4 };

/** A payment this many times larger than the largest earlier one to the same
 * recipient gets flagged. */
export const UNUSUAL_AMOUNT_FACTOR = 3;

/** Final payments needed before a new address counts as trusted. */
export const TRUST_AFTER_PAYMENTS = 2;

/** How often the app re-reads payments and balances, in ms. */
export const POLL_MS = 3000;
