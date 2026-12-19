import { rpc, StrKey } from "mora-client";
import { NETWORK } from "../config";

export const server = new rpc.Server(NETWORK.rpcUrl);

/** What Horizon tells us about an account that the checks need. */
export interface AccountInfo {
  exists: boolean;
  nativeBalance: bigint;
  /** "CODE:ISSUER" for every trustline the account holds. */
  trustlines: Set<string>;
  /** SEP-29: exchanges set this so senders do not forget the memo. */
  memoRequired: boolean;
}

const MISSING: AccountInfo = { exists: false, nativeBalance: 0n, trustlines: new Set(), memoRequired: false };

export function isAccountAddress(address: string): boolean {
  return StrKey.isValidEd25519PublicKey(address);
}

export function isContractAddress(address: string): boolean {
  return StrKey.isValidContract(address);
}

export function isValidAddress(address: string): boolean {
  return isAccountAddress(address) || isContractAddress(address);
}

/** Read an account from Horizon. A missing account is not an error. */
export async function loadAccount(address: string): Promise<AccountInfo> {
  const response = await fetch(`${NETWORK.horizonUrl}/accounts/${address}`);
  if (response.status === 404) return MISSING;
  if (!response.ok) throw new Error(`Horizon returned ${response.status} for ${address}`);
  const account: HorizonAccount = await response.json();

  let nativeBalance = 0n;
  const trustlines = new Set<string>();
  for (const b of account.balances) {
    if (b.asset_type === "native") nativeBalance = toStroops(b.balance);
    else if (b.asset_code && b.asset_issuer) trustlines.add(`${b.asset_code}:${b.asset_issuer}`);
  }
  const memoFlag = account.data?.["config.memo_required"];
  return { exists: true, nativeBalance, trustlines, memoRequired: memoFlag !== undefined && atob(memoFlag) === "1" };
}

/** Create and fund a testnet account. Friendbot ignores accounts it already funded. */
export async function fundWithFriendbot(address: string): Promise<void> {
  const response = await fetch(`${NETWORK.friendbotUrl}/?addr=${encodeURIComponent(address)}`);
  if (response.ok) return;
  const body = await response.text();
  if (body.includes("createAccountAlreadyExist") || body.includes("already funded")) return;
  throw new Error(`Friendbot could not fund ${address}`);
}

export function explorerTx(hash: string): string {
  return `${NETWORK.explorer}/tx/${hash}`;
}

export function explorerAccount(address: string): string {
  return `${NETWORK.explorer}/${isContractAddress(address) ? "contract" : "account"}/${address}`;
}

/** "123.4567890" (Horizon's balance format) to stroops. */
function toStroops(balance: string): bigint {
  const [whole, fraction = ""] = balance.split(".");
  return BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0").slice(0, 7));
}

interface HorizonAccount {
  balances: { asset_type: string; balance: string; asset_code?: string; asset_issuer?: string }[];
  data?: Record<string, string>;
}
