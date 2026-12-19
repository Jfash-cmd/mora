import { useEffect, useState } from "react";
import { TOKEN, WINDOWS, type RiskLevel } from "../config";
import { runChecks, type Check, type CheckReport, type Contact } from "../lib/checks";
import { formatAmount, formatDuration, parseAmount } from "../lib/format";
import { ExpiryRule, explainError, sendPayment, type PaymentView } from "../lib/mora";
import type { Signer } from "../lib/signers";
import { isValidAddress } from "../lib/stellar";
import type { PaymentMeta, Settings } from "../lib/store";

const LEVEL_COPY: Record<RiskLevel, { icon: string; title: string }> = {
  trusted: { icon: "🟢", title: "Trusted" },
  check: { icon: "🟡", title: "Check" },
  caution: { icon: "🔴", title: "Caution" },
};

const STATE_ICON: Record<Check["state"], string> = { pass: "✓", warn: "!", fail: "✕", info: "i" };
const REVEAL_MS = 230;

interface SendFlowProps {
  signer: Signer;
  contacts: Contact[];
  payments: PaymentView[];
  settings: Settings;
  /** Demo helper: an address that imitates a trusted contact. */
  lookalikeDemo?: { address: string; of: string };
  onSent: (id: number, meta: PaymentMeta, hash: string) => void;
}

type Stage = "compose" | "checking" | "review" | "sending";

export function SendFlow({ signer, contacts, payments, settings, lookalikeDemo, onSent }: SendFlowProps) {
  const [to, setTo] = useState("");
  const [amountText, setAmountText] = useState("");
  const [stage, setStage] = useState<Stage>("compose");
  const [report, setReport] = useState<CheckReport | null>(null);
  const [revealed, setRevealed] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [override, setOverride] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amount = parseAmount(amountText);
  const recipient = to.trim();
  const contact = contacts.find((c) => c.address === recipient);
  const canReview = isValidAddress(recipient) && amount !== null && recipient !== signer.address;

  // Reveal the checks one by one so the sender sees each being made.
  useEffect(() => {
    if (stage !== "checking" || !report) return;
    if (revealed >= report.checks.length) {
      const done = setTimeout(() => setStage("review"), REVEAL_MS);
      return () => clearTimeout(done);
    }
    const next = setTimeout(() => setRevealed((n) => n + 1), REVEAL_MS);
    return () => clearTimeout(next);
  }, [stage, report, revealed]);

  async function review() {
    if (!canReview || amount === null) return;
    setError(null);
    setReport(null);
    setRevealed(0);
    setExpanded(false);
    setOverride(false);
    setStage("checking");
    try {
      setReport(await runChecks({ from: signer.address, to: recipient, amount, history: payments, contacts }));
    } catch (e) {
      setError(explainError(e));
      setStage("compose");
    }
  }

  async function send() {
    if (!report || amount === null) return;
    const windowSecs = report.finalOnly ? 0 : WINDOWS[settings.timing][report.level];
    const expiry =
      report.level === "caution" && settings.returnUnconfirmed ? ExpiryRule.ReturnUnlessAcknowledged : ExpiryRule.Release;
    setStage("sending");
    setError(null);
    try {
      const { id, hash } = await sendPayment(signer, recipient, amount, windowSecs, expiry);
      onSent(id, { level: report.level, reason: report.reason }, hash);
      setTo("");
      setAmountText("");
      setReport(null);
      setStage("compose");
    } catch (e) {
      setError(explainError(e));
      setStage("review");
    }
  }

  const editing = stage === "compose";
  const windowSecs = report ? (report.finalOnly ? 0 : WINDOWS[settings.timing][report.level]) : 0;
  const allPassed = report?.level === "trusted" && !report.finalOnly;

  return (
    <section className="card send">
      <h3 className="card__title">Send {TOKEN.code}</h3>

      <div className="contacts" role="group" aria-label="Contacts">
        {contacts.map((c) => (
          <button
            key={c.address}
            aria-pressed={recipient === c.address}
            className={`chip ${recipient === c.address ? "chip--on" : ""}`}
            onClick={() => editing && setTo(c.address)}
            disabled={!editing}
          >
            <span className="avatar avatar--sm">{c.name[0]}</span>
            {c.name}
          </button>
        ))}
      </div>

      <label className="field">
        <span>To</span>
        <input
          value={to}
          onChange={(e) => setTo(e.target.value)}
          placeholder="Paste a Stellar address (G… or C…)"
          spellCheck={false}
          disabled={!editing}
        />
        {contact && <small className="field__hint">{contact.name}</small>}
      </label>
      {lookalikeDemo && editing && (
        <button className="link demo-hint" onClick={() => setTo(lookalikeDemo.address)}>
          Demo: paste the address “{lookalikeDemo.of}” sent you in a chat
        </button>
      )}

      <label className="field">
        <span>Amount</span>
        <div className="field__amount">
          <input
            value={amountText}
            onChange={(e) => setAmountText(e.target.value)}
            placeholder="0.00"
            inputMode="decimal"
            disabled={!editing}
          />
          <span>{TOKEN.code}</span>
        </div>
      </label>

      {editing && (
        <button className="button button--primary" disabled={!canReview} onClick={review}>
          Review
        </button>
      )}

      {stage !== "compose" && (
        <div className="checklist" aria-live="polite">
          {!report && <p className="muted">Checking the address…</p>}
          {report && allPassed && !expanded && stage !== "checking" ? (
            <button className="checklist__summary" onClick={() => setExpanded(true)}>
              <span className="tick tick--pass">✓</span> {report.checks.filter((c) => c.state === "pass").length} checks
              passed <span className="muted">· show</span>
            </button>
          ) : (
            report?.checks.map((check, i) => (
              <div key={check.id} className={`check ${i < revealed || stage !== "checking" ? "check--in" : ""}`}>
                <span className={`tick tick--${check.state}`}>{STATE_ICON[check.state]}</span>
                <div>
                  <div className="check__label">{check.label}</div>
                  <div className="check__detail">{check.detail}</div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {report && stage !== "checking" && stage !== "compose" && (
        <>
          {report.finalOnly ? (
            <div className="banner banner--final">
              <strong>{contact?.name ?? "This recipient"} accepts final payments only.</strong> It arrives at once and
              cannot be undone.
            </div>
          ) : (
            <div className={`banner banner--${report.level}`}>
              <strong>
                {LEVEL_COPY[report.level].icon} {LEVEL_COPY[report.level].title}
              </strong>{" "}
              · you can undo for {formatDuration(windowSecs)}
              {settings.timing === "demo" && report.level !== "trusted" && <span className="muted"> (demo timing)</span>}
              {report.level !== "trusted" && <div className="banner__reason">{report.reason}</div>}
            </div>
          )}

          {report.level === "caution" && report.lookalike && (
            <div className="compare">
              <div className="compare__row">
                <span className="compare__who">You are sending to</span>
                <AddressDiff address={recipient} differs={report.lookalike.differs} />
              </div>
              <div className="compare__row">
                <span className="compare__who">{report.lookalike.contact.name}'s saved address</span>
                <AddressDiff address={report.lookalike.contact.address} differs={report.lookalike.differs} />
              </div>
              <p className="compare__ask">
                Ask {report.lookalike.contact.name} to confirm the address another way, such as a call, before you
                send {amount !== null && `${formatAmount(amount)} ${TOKEN.code}`}.
              </p>
            </div>
          )}

          {report.blocked && (
            <label className="override">
              <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />I have checked
              this address. Send it with the longest undo window.
            </label>
          )}

          <div className="actions">
            <button className="button" onClick={() => setStage("compose")} disabled={stage === "sending"}>
              Edit
            </button>
            <button
              className={`button button--primary ${report.finalOnly ? "" : `button--${report.level}`}`}
              onClick={send}
              disabled={stage === "sending" || (report.blocked && !override)}
            >
              {stage === "sending"
                ? "Sending…"
                : `Send ${amount !== null ? formatAmount(amount) : ""} ${TOKEN.code}`}
            </button>
          </div>
        </>
      )}

      {error && <p className="error">{error}</p>}
    </section>
  );
}

/** An address with the part that differs from a lookalike highlighted. */
function AddressDiff({ address, differs: [start, end] }: { address: string; differs: [number, number] }) {
  return (
    <code className="address-diff">
      <span className="address-diff__same">{address.slice(0, start)}</span>
      <mark>{address.slice(start, end)}</mark>
      <span className="address-diff__same">{address.slice(end)}</span>
    </code>
  );
}
