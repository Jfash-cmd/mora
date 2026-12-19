import { useState } from "react";
import { formatCountdown } from "../lib/format";
import { explainError, Status, type PaymentView } from "../lib/mora";

interface UndoBarProps {
  payment: PaymentView;
  recipient: string;
  now: number;
  onUndo: () => Promise<unknown>;
}

/** The quick "Sent · Undo" bar for trusted sends, like undo send in email. */
export function UndoBar({ payment, recipient, now, onUndo }: UndoBarProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = payment.finalizeAt - now;
  if (payment.status !== Status.Pending || left <= 0) return null;

  return (
    <div className="undobar" role="status">
      <span>
        Sent to {recipient} <span className="muted">· undo for {formatCountdown(left)}</span>
      </span>
      {error && <span className="error">{error}</span>}
      <button
        className="undobar__button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await onUndo();
          } catch (e) {
            setError(explainError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Undoing…" : "Undo"}
      </button>
    </div>
  );
}
