import { LOOKALIKE, TOKEN, TRUST_AFTER_PAYMENTS, UNUSUAL_AMOUNT_FACTOR, type RiskLevel } from "../config";
import { formatAmount, formatDate } from "./format";
import { isFinalOnly, Status, type PaymentView } from "./mora";
import { isContractAddress, loadAccount } from "./stellar";

export type CheckState = "pass" | "warn" | "fail" | "info";

export interface Check {
  id: string;
  label: string;
  state: CheckState;
  detail: string;
}

export interface Contact {
  name: string;
  address: string;
}

export interface Lookalike {
  contact: Contact;
  /** Index range [start, end) of the characters that differ, in the candidate. */
  differs: [number, number];
}

export interface CheckReport {
  checks: Check[];
  level: RiskLevel;
  /** One line for the risk banner. */
  reason: string;
  lookalike?: Lookalike;
  /** The recipient only accepts final payments, so there is no undo window. */
  finalOnly: boolean;
  /** Something blocks the send unless the sender overrides it. */
  blocked: boolean;
}

export interface CheckInput {
  from: string;
  to: string;
  amount: bigint;
  /** Payments made through Mora, newest first. */
  history: PaymentView[];
  contacts: Contact[];
}

/** Run every pre-send check and fold the results into one risk level. */
export async function runChecks(input: CheckInput): Promise<CheckReport> {
  const { from, to, amount, history, contacts } = input;
  const isContract = isContractAddress(to);
  const [account, finalOnly] = await Promise.all([
    isContract ? null : loadAccount(to),
    isFinalOnly(to).catch(() => false),
  ]);

  const sent = history.filter((p) => p.from === from);
  const delivered = sent.filter((p) => p.to === to && p.status === Status.Final);
  const acknowledged = sent.some((p) => p.to === to && p.acknowledged);
  const lookalike = findLookalike(to, knownRecipients(from, history, contacts));

  const checks: Check[] = [];

  // 1. The account exists.
  if (isContract) {
    checks.push({ id: "exists", label: "Account exists", state: "pass", detail: "Smart contract account" });
  } else if (account?.exists) {
    checks.push({ id: "exists", label: "Account exists", state: "pass", detail: "Active on Stellar" });
  } else {
    checks.push({
      id: "exists",
      label: "Account exists",
      state: "fail",
      detail: "No account at this address. The payment could not be delivered and would come back to you.",
    });
  }

  // 2. It can hold the token (a trustline, for anything but XLM).
  if (TOKEN.native || isContract) {
    checks.push({ id: "trustline", label: `Can receive ${TOKEN.code}`, state: account?.exists === false ? "fail" : "pass", detail: account?.exists === false ? "Needs an account first" : `${TOKEN.code} needs no trustline` });
  } else {
    const ok = account?.trustlines.has(TOKEN.asset) ?? false;
    checks.push({ id: "trustline", label: `Can receive ${TOKEN.code}`, state: ok ? "pass" : "fail", detail: ok ? "Has a trustline" : `No ${TOKEN.code} trustline: the payment would bounce` });
  }

  // 3. No memo required (exchanges set the SEP-29 flag).
  checks.push(
    account?.memoRequired
      ? { id: "memo", label: "No memo required", state: "fail", detail: "This address asks for a memo, usually an exchange. Without one they may not credit you." }
      : { id: "memo", label: "No memo required", state: "pass", detail: "Not an exchange deposit address" },
  );

  // 4. You have paid this address before.
  if (delivered.length >= TRUST_AFTER_PAYMENTS || (delivered.length > 0 && acknowledged)) {
    checks.push({ id: "history", label: "Paid before", state: "pass", detail: `${delivered.length} payments, last on ${formatDate(delivered[0].settledAt)}` });
  } else if (acknowledged) {
    checks.push({ id: "history", label: "Paid before", state: "pass", detail: "The recipient confirmed an earlier payment" });
  } else if (delivered.length > 0) {
    checks.push({ id: "history", label: "Paid before", state: "warn", detail: `Only once, on ${formatDate(delivered[0].settledAt)}` });
  } else {
    checks.push({ id: "history", label: "Paid before", state: "warn", detail: "First payment to this address" });
  }

  // 5. Not a lookalike of someone you trust.
  checks.push(
    lookalike
      ? { id: "lookalike", label: "Not a lookalike", state: "fail", detail: `Starts and ends like ${lookalike.contact.name}'s address, but the middle is different.` }
      : { id: "lookalike", label: "Not a lookalike", state: "pass", detail: "No near match among your contacts" },
  );

  // 6. The amount is normal for this recipient.
  const largest = delivered.reduce((max, p) => (p.amount > max ? p.amount : max), 0n);
  if (largest > 0n && amount > largest * BigInt(UNUSUAL_AMOUNT_FACTOR)) {
    checks.push({ id: "amount", label: "Usual amount", state: "warn", detail: `${Number(amount / largest)}× your largest payment to them (${formatAmount(largest)} ${TOKEN.code})` });
  } else if (largest > 0n) {
    checks.push({ id: "amount", label: "Usual amount", state: "pass", detail: `In line with earlier payments` });
  } else {
    checks.push({ id: "amount", label: "Usual amount", state: "info", detail: "No earlier payments to compare" });
  }

  const failed = checks.filter((c) => c.state === "fail");
  const warned = checks.filter((c) => c.state === "warn");
  const level: RiskLevel = failed.length ? "caution" : warned.length ? "check" : "trusted";
  const reason = failed[0]?.detail ?? warned[0]?.detail ?? `${checks.filter((c) => c.state === "pass").length} checks passed`;

  return { checks, level, reason, lookalike, finalOnly, blocked: failed.length > 0 };
}

/** Contacts plus everyone this sender has paid. */
function knownRecipients(from: string, history: PaymentView[], contacts: Contact[]): Contact[] {
  const known = new Map(contacts.map((c) => [c.address, c]));
  for (const p of history) {
    if (p.from === from && p.status === Status.Final && !known.has(p.to)) {
      known.set(p.to, { name: `${p.to.slice(0, 4)}…${p.to.slice(-4)}`, address: p.to });
    }
  }
  return [...known.values()];
}

/** A known address with the same start and end as `candidate` but a different middle. */
export function findLookalike(candidate: string, known: Contact[]): Lookalike | undefined {
  const { prefix, suffix } = LOOKALIKE;
  for (const contact of known) {
    const a = contact.address;
    if (a === candidate || a.length !== candidate.length) continue;
    if (a.slice(0, prefix) !== candidate.slice(0, prefix) || a.slice(-suffix) !== candidate.slice(-suffix)) continue;
    let start = 0;
    while (a[start] === candidate[start]) start++;
    let end = candidate.length;
    while (a[end - 1] === candidate[end - 1]) end--;
    return { contact, differs: [start, end] };
  }
  return undefined;
}
