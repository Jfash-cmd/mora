import type { RiskLevel } from "../config";
import type { Contact } from "./checks";

/** Browser storage for the demo. Nothing here leaves the browser. */

export interface DemoAccount {
  name: string;
  role: "sender" | "recipient" | "exchange";
  /** Testnet-only secret key, created in this browser. Never use it for real funds. */
  secret: string;
  address: string;
}

export interface Settings {
  /** "demo" shortens the 🟡 and 🔴 windows so they finish on screen. */
  timing: "demo" | "real";
  /** 🔴 payments go back to the sender unless the recipient acknowledges them. */
  returnUnconfirmed: boolean;
}

/** What the app remembers about a payment the contract does not store. */
export interface PaymentMeta {
  level: RiskLevel;
  reason: string;
}

const KEYS = {
  accounts: "mora.accounts",
  contacts: "mora.contacts",
  settings: "mora.settings",
  meta: "mora.paymentMeta",
};

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value));
}

/** Older demos called the final-only account "Corner Café"; it is now an exchange. */
const renamed = <T extends { name: string }>(list: T[]): T[] =>
  list.map((x) => (x.name === "Corner Café" ? { ...x, name: "Orbit Exchange" } : x));

export const store = {
  accounts: () => renamed(read<DemoAccount[]>(KEYS.accounts, [])),
  saveAccounts: (accounts: DemoAccount[]) => write(KEYS.accounts, accounts),

  contacts: () => renamed(read<Contact[]>(KEYS.contacts, [])),
  saveContacts: (contacts: Contact[]) => write(KEYS.contacts, contacts),

  settings: () => read<Settings>(KEYS.settings, { timing: "demo", returnUnconfirmed: false }),
  saveSettings: (settings: Settings) => write(KEYS.settings, settings),

  meta: () => read<Record<number, PaymentMeta>>(KEYS.meta, {}),
  saveMeta: (id: number, meta: PaymentMeta) => write(KEYS.meta, { ...store.meta(), [id]: meta }),

  /** Forget the demo cast so the next start sets up fresh accounts. */
  reset: () => Object.values(KEYS).forEach((k) => localStorage.removeItem(k)),
};
