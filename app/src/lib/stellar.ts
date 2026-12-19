import { Asset, Keypair, rpc, StrKey, xdr } from "mora-client";
import { NETWORK, TOKEN } from "../config";

export const server = new rpc.Server(NETWORK.rpcUrl);

/** What we know about an account that the checks need. */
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

/** Read one account. A missing account is not an error. */
export async function loadAccount(address: string): Promise<AccountInfo> {
  return (await loadAccounts([address]))[0];
}

/**
 * Read several accounts in one request to Stellar RPC: the account entry (balance), the SEP-29
 * memo flag, and the token's trustline when the token isn't XLM. Missing accounts are not errors.
 */
export async function loadAccounts(addresses: string[]): Promise<AccountInfo[]> {
  const asks = addresses.map((address) => {
    const accountId = Keypair.fromPublicKey(address).xdrPublicKey();
    const account = xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId }));
    const memo = xdr.LedgerKey.data(new xdr.LedgerKeyData({ accountId, dataName: "config.memo_required" }));
    const trustline = TOKEN.native
      ? null
      : xdr.LedgerKey.trustline(
          new xdr.LedgerKeyTrustLine({ accountId, asset: new Asset(...(TOKEN.asset.split(":") as [string, string])).toTrustLineXDRObject() }),
        );
    return { account, memo, trustline };
  });
  const keys = asks.flatMap((k) => [k.account, k.memo, ...(k.trustline ? [k.trustline] : [])]);
  if (keys.length === 0) return [];

  const found = new Map<string, xdr.LedgerEntryData>();
  const { entries } = await server.getLedgerEntries(...keys);
  for (const e of entries) found.set(e.key.toXDR("base64"), e.val);

  return asks.map(({ account, memo, trustline }) => {
    const entry = found.get(account.toXDR("base64"));
    if (!entry) return { ...MISSING, trustlines: new Set<string>() };
    const flag = found.get(memo.toXDR("base64"));
    const trustlines = new Set<string>();
    if (trustline && found.has(trustline.toXDR("base64"))) trustlines.add(TOKEN.asset);
    return {
      exists: true,
      nativeBalance: (entry.value as xdr.AccountEntry).balance,
      trustlines,
      memoRequired: flag !== undefined && new TextDecoder().decode((flag.value as xdr.DataEntry).dataValue.value) === "1",
    };
  });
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
