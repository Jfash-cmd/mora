import { useState } from "react";
import { TOKEN, type RiskLevel } from "../config";
import { formatAmount, formatCountdown } from "../lib/format";
import { ExpiryRule, Status, explainError, type PaymentView } from "../lib/mora";
import { Ring } from "./Ring";

/** Give the keeper this long before offering a manual finalize. */
const FINALIZE_GRACE_SECS = 15;

export type Perspective = "sender" | "recipient";

interface PaymentCardProps {
  payment: PaymentView;
  perspective: Perspective;
  level: RiskLevel;
  /** Display name of the other party. */
  counterparty: string;
  now: number;
  /** Actions this viewer may take; absent ones are hidden. */
  onUndo?: () => Promise<unknown>;
  onConfirm?: () => Promise<unknown>;
  onAcknowledge?: () => Promise<unknown>;
  /** Settle a payment whose window closed, in case no keeper is running. */
  onFinalize?: () => Promise<unknown>;
}

const STATE: Record<Status, "pending" | "final" | "undone" | "returned"> = {
  [Status.Pending]: "pending",
  [Status.Final]: "final",
  [Status.Undone]: "undone",
  [Status.Returned]: "returned",
};

export function PaymentCard(props: PaymentCardProps) {
  const { payment: p, perspective, level, counterparty, now, onUndo, onConfirm, onAcknowledge, onFinalize } = props;
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pending = p.status === Status.Pending;
  const window = Math.max(1, p.finalizeAt - p.sentAt);
  const left = p.finalizeAt - now;
  const open = pending && left > 0;
  const progress = 1 - Math.max(0, left) / window;

  async function act(name: string, action?: () => Promise<unknown>) {
    if (!action) return;
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(explainError(e));
    } finally {
      setBusy(null);
    }
  }

  const sign = perspective === "sender" ? "−" : "+";
  const amount = `${formatAmount(p.amount)} ${TOKEN.code}`;

  return (
    <article className={`payment payment--${STATE[p.status]}`}>
      <Ring progress={progress} level={level} label={counterparty[0] ?? "?"} state={STATE[p.status]} />
      <div className="payment__body">
        <div className="payment__head">
          <span className="payment__who">
            {perspective === "sender" ? "To" : "From"} {counterparty}
          </span>
          <span className={`payment__amount ${p.status === Status.Undone || p.status === Status.Returned ? "struck" : ""}`}>
            {sign}
            {amount}
          </span>
        </div>
        <div className="payment__status">{statusLine(p, perspective, open, left, counterparty)}</div>
        {open && (
          <div className="payment__actions">
            {onUndo && (
              <button className="button button--undo" onClick={() => act("undo", onUndo)} disabled={busy !== null}>
                {busy === "undo" ? "Undoing…" : "Undo"}
              </button>
            )}
            {onConfirm && (
              <button className="button" onClick={() => act("confirm", onConfirm)} disabled={busy !== null}>
                {busy === "confirm" ? "Sending…" : "It's right, send now"}
              </button>
            )}
            {onAcknowledge && !p.acknowledged && (
              <button className="button" onClick={() => act("ack", onAcknowledge)} disabled={busy !== null}>
                {busy === "ack" ? "Confirming…" : "Yes, that's me"}
              </button>
            )}
          </div>
        )}
        {pending && !open && onFinalize && left < -FINALIZE_GRACE_SECS && (
          <div className="payment__actions">
            <button className="button" onClick={() => act("finalize", onFinalize)} disabled={busy !== null}>
              {busy === "finalize" ? "Completing…" : "Complete the payment"}
            </button>
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </article>
  );
}

function statusLine(p: PaymentView, perspective: Perspective, open: boolean, left: number, who: string): string {
  switch (p.status) {
    case Status.Final:
      return p.finalizeAt === p.sentAt ? "Arrived instantly" : perspective === "sender" ? `Arrived · ${who} has it` : "Arrived · it's yours";
    case Status.Undone:
      return perspective === "sender" ? "Undone · all of it came back to you" : "The sender took this payment back";
    case Status.Returned:
      return perspective === "sender" ? "Came back to you: they never confirmed" : "Went back: you didn't confirm in time";
    case Status.Pending: {
      if (!open) return "Time's up · completing the payment…";
      const clock = formatCountdown(left);
      const ack = p.acknowledged ? ` · ${who} confirmed it's them` : "";
      const returns = p.expiry === ExpiryRule.ReturnUnlessAcknowledged && !p.acknowledged ? " · comes back unless they confirm" : "";
      return perspective === "sender" ? `You can undo for ${clock}${ack}${returns}` : `On its way · yours in ${clock}`;
    }
  }
}
