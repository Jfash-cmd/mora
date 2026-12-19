import {
  Address,
  Client,
  ExpiryRule,
  Errors,
  nativeToScVal,
  scValToNative,
  Status,
  xdr,
  contract,
} from "mora-client";
import { MORA_CONTRACT_ID, NETWORK, TOKEN } from "../config";
import type { Signer } from "./signers";
import { server } from "./stellar";

export { ExpiryRule, Status };

/** A payment as the app uses it: numbers instead of bigints for times. */
export interface PaymentView {
  id: number;
  from: string;
  to: string;
  token: string;
  amount: bigint;
  sentAt: number;
  finalizeAt: number;
  settledAt: number;
  expiry: ExpiryRule;
  acknowledged: boolean;
  status: Status;
}

function client(signer?: Signer): Client {
  return new Client({
    contractId: MORA_CONTRACT_ID,
    networkPassphrase: NETWORK.passphrase,
    rpcUrl: NETWORK.rpcUrl,
    publicKey: signer?.address,
    signTransaction: signer?.signTransaction,
  });
}

/** Sign and submit a prepared contract call; returns its result and hash. */
async function submit<T>(tx: contract.AssembledTransaction<T>): Promise<{ result: T; hash: string }> {
  try {
    const sent = await tx.signAndSend();
    return { result: sent.result, hash: sent.sendTransactionResponse?.hash ?? "" };
  } catch (error) {
    throw new Error(explainError(error));
  }
}

/** Turn a contract error into a sentence a person can act on. */
export function explainError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  const code = /Error\(Contract, #(\d+)\)/.exec(text)?.[1];
  const name = code ? (Errors as Record<number, { message: string }>)[Number(code)]?.message : undefined;
  const friendly: Record<string, string> = {
    InvalidAmount: "Enter an amount greater than zero.",
    WindowTooLong: "The undo window can be 24 hours at most.",
    NotFound: "That payment does not exist.",
    NotPending: "This payment is already settled.",
    WindowClosed: "Too late to undo: the window has closed.",
    WindowOpen: "The undo window is still open.",
    SelfPayment: "You cannot send to yourself.",
  };
  if (name && friendly[name]) return friendly[name];
  if (/insufficient|underfunded|balance is not sufficient/i.test(text)) return "Not enough balance for this payment and its fee.";
  if (/rejected|declined|denied/i.test(text)) return "The wallet did not sign.";
  return text.length > 160 ? text.slice(0, 160) + "…" : text;
}

export async function sendPayment(
  signer: Signer,
  to: string,
  amount: bigint,
  windowSecs: number,
  expiry: ExpiryRule,
): Promise<{ id: number; hash: string }> {
  const tx = await client(signer).send({
    from: signer.address,
    to,
    token: TOKEN.contractId,
    amount,
    window_secs: BigInt(windowSecs),
    expiry,
  });
  const { result, hash } = await submit(tx);
  return { id: Number(result), hash };
}

export async function undoPayment(signer: Signer, id: number): Promise<string> {
  return (await submit(await client(signer).undo({ id: BigInt(id) }))).hash;
}

/** "Looks right": the sender makes the payment final now. */
export async function confirmPayment(signer: Signer, id: number): Promise<string> {
  return (await submit(await client(signer).confirm({ id: BigInt(id) }))).hash;
}

/** "It's me": the recipient acknowledges a pending payment. */
export async function acknowledgePayment(signer: Signer, id: number): Promise<string> {
  return (await submit(await client(signer).acknowledge({ id: BigInt(id) }))).hash;
}

export async function finalizePayment(signer: Signer, id: number): Promise<string> {
  return (await submit(await client(signer).finalize({ id: BigInt(id) }))).hash;
}

export async function setFinalOnly(signer: Signer, enabled: boolean): Promise<string> {
  return (await submit(await client(signer).set_final_only({ account: signer.address, enabled }))).hash;
}

export async function isFinalOnly(account: string): Promise<boolean> {
  return (await client().is_final_only({ account })).result;
}

export async function paymentCount(): Promise<number> {
  return Number((await client().payment_count()).result);
}

/** Ledger key of payment `id` in the contract's persistent storage. */
function paymentKey(id: number): xdr.LedgerKey {
  return xdr.LedgerKey.contractData(
    new xdr.LedgerKeyContractData({
      contract: new Address(MORA_CONTRACT_ID).toScAddress(),
      key: xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Payment"), nativeToScVal(id, { type: "u64" })]),
      durability: xdr.ContractDataDurability.persistent,
    }),
  );
}

/** Read many payments in a few RPC calls instead of one simulation each. */
export async function readPayments(ids: number[]): Promise<PaymentView[]> {
  const BATCH = 100; // getLedgerEntries accepts up to 200 keys
  const views: PaymentView[] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const keys = ids.slice(i, i + BATCH).map(paymentKey);
    const { entries } = await server.getLedgerEntries(...keys);
    for (const entry of entries) {
      if (entry.val.type !== "contractData") continue;
      const data = entry.val.contractData;
      const id = Number(scValToNative(data.key)[1]);
      views.push(toView(id, scValToNative(data.val)));
    }
  }
  return views.sort((a, b) => b.id - a.id);
}

/** The most recent `limit` payments made through the contract. */
export async function readRecentPayments(limit = 200): Promise<PaymentView[]> {
  const count = await paymentCount();
  const first = Math.max(0, count - limit);
  return readPayments(Array.from({ length: count - first }, (_, k) => first + k));
}

interface RawPayment {
  from: string;
  to: string;
  token: string;
  amount: bigint;
  sent_at: bigint;
  finalize_at: bigint;
  settled_at: bigint;
  expiry: number;
  acknowledged: boolean;
  status: number;
}

function toView(id: number, raw: RawPayment): PaymentView {
  return {
    id,
    from: raw.from,
    to: raw.to,
    token: raw.token,
    amount: BigInt(raw.amount),
    sentAt: Number(raw.sent_at),
    finalizeAt: Number(raw.finalize_at),
    settledAt: Number(raw.settled_at),
    expiry: Number(raw.expiry) as ExpiryRule,
    acknowledged: raw.acknowledged,
    status: Number(raw.status) as Status,
  };
}
