import { useEffect, useMemo, useState } from "react";
import { TOKEN } from "./config";
import { Cta, Faq, Footer, Hero, HowItWorks, Marquee, MoneyFlow, Nav, Problem, Quote, Stats, useScrollReveal } from "./components/Landing";
import { PaymentCard } from "./components/PaymentCard";
import { SendFlow } from "./components/SendFlow";
import { UndoBar } from "./components/UndoBar";
import { paymentLevel, useLedger, useNow, usePaymentMeta } from "./hooks";
import type { Contact } from "./lib/checks";
import { CAROL, CAROL_IMPOSTOR, setupDemo } from "./lib/demo";
import { formatAmount, shortAddress } from "./lib/format";
import {
  acknowledgePayment,
  confirmPayment,
  explainError,
  finalizePayment,
  isFinalOnly,
  setFinalOnly,
  Status,
  undoPayment,
  type PaymentView,
} from "./lib/mora";
import { connectWallet, demoSigner, type Signer } from "./lib/signers";
import { explorerAccount, fundWithFriendbot } from "./lib/stellar";
import { store, type DemoAccount, type Settings } from "./lib/store";

export function App() {
  const [accounts, setAccounts] = useState<DemoAccount[]>(store.accounts);
  const [contacts, setContacts] = useState<Contact[]>(store.contacts);
  useScrollReveal();

  return (
    <div className="lp">
      <Nav />
      <main>
        <Hero />
        <Marquee />
        <section className="lp-stage" id="try" aria-label="Live demo">
          <figure>
            {accounts.length === 0 ? (
              <Setup
                onReady={(list) => {
                  setAccounts(list);
                  setContacts(store.contacts());
                }}
              />
            ) : (
              <Demo accounts={accounts} contacts={contacts} />
            )}
          </figure>
          <p className="lp-stage__note">
            {accounts.length === 0 ? (
              "The real app, on Stellar's test network with practice money. Nothing here has any value."
            ) : (
              <>
                Try it: pay Bob and undo it · pay Carol, who you've paid before · paste the address "Carol" sent you.{" "}
                <button
                  className="lp-textlink"
                  onClick={() => {
                    store.reset();
                    setAccounts([]);
                    setContacts([]);
                  }}
                >
                  Start over
                </button>
              </>
            )}
          </p>
        </section>
        <Problem />
        <HowItWorks />
        <Stats />
        <Quote />
        <MoneyFlow />
        <Faq />
        <Cta />
      </main>
      <Footer />
    </div>
  );
}

function Setup({ onReady }: { onReady: (accounts: DemoAccount[]) => void }) {
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="setup">
      <h3>Set up your practice accounts</h3>
      <p>
        We'll create four accounts on Stellar's test network and fill them with practice money. It takes about 30
        seconds.
      </p>
      <div className="cast">
        <div><strong>Alice</strong>You, the sender</div>
        <div><strong>Bob</strong>Someone new to you</div>
        <div><strong>Carol</strong>A friend you've paid twice</div>
        <div><strong>Orbit Exchange</strong>An exchange that turned undo off for deposits</div>
      </div>
      <button
        className="lp-btn dark"
        disabled={step !== null}
        onClick={async () => {
          setError(null);
          try {
            onReady(await setupDemo(setStep));
          } catch (e) {
            setError(explainError(e));
          } finally {
            setStep(null);
          }
        }}
      >
        {step ? "Setting up…" : "Create practice accounts"}
      </button>
      {step && <p className="muted progress">{step}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}

function Demo({ accounts, contacts }: { accounts: DemoAccount[]; contacts: Contact[] }) {
  const alice = accounts.find((a) => a.role === "sender")!;
  const recipients = accounts.filter((a) => a.role !== "sender");

  const [wallet, setWallet] = useState<Signer | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(store.settings);
  const [recipientIndex, setRecipientIndex] = useState(0);
  const [lastSent, setLastSent] = useState<number | null>(null);

  const sender = useMemo(() => wallet ?? demoSigner(alice.secret), [wallet, alice.secret]);
  const recipientAccount = recipients[recipientIndex];
  const recipient = useMemo(() => demoSigner(recipientAccount.secret), [recipientAccount.secret]);

  const now = useNow();
  const { payments, balances, error, refresh } = useLedger([sender.address, recipient.address]);
  const { meta, remember } = usePaymentMeta();

  const names = useMemo(() => {
    const map = new Map<string, string>();
    accounts.forEach((a) => map.set(a.address, a.name));
    contacts.forEach((c) => map.set(c.address, c.name));
    return map;
  }, [accounts, contacts]);
  const nameOf = (address: string) => names.get(address) ?? shortAddress(address);

  const sent = payments.filter((p) => p.from === sender.address);
  const received = payments.filter((p) => p.to === recipient.address);
  const trustedPending = sent.find((p) => p.id === lastSent && meta[p.id]?.level === "trusted");

  const updateSettings = (next: Settings) => {
    setSettings(next);
    store.saveSettings(next);
  };
  const run = (action: () => Promise<unknown>) => async () => {
    await action();
    await refresh();
  };

  return (
    <div className="demo">
      <section className="panel">
        <div className="panel__head">
          <div>
            <div className="eyebrow">You are sending</div>
            <h2>{wallet ? "Your wallet" : alice.name}</h2>
            <a className="mono muted" href={explorerAccount(sender.address)} target="_blank" rel="noreferrer">
              {shortAddress(sender.address, 6, 6)}
            </a>
          </div>
          <Balance value={balances[sender.address]} />
        </div>

        <div className="toolbar">
          <Toggle
            label="Short timers for the demo"
            hint="Undo windows of 1 and 3 minutes instead of 2 minutes and 24 hours"
            checked={settings.timing === "demo"}
            onChange={(on) => updateSettings({ ...settings, timing: on ? "demo" : "real" })}
          />
          <Toggle
            label="Risky payments need a yes"
            hint="A risky payment comes back to you unless the person you paid confirms it's them"
            checked={settings.returnUnconfirmed}
            onChange={(on) => updateSettings({ ...settings, returnUnconfirmed: on })}
          />
          {wallet ? (
            <button className="link" onClick={() => setWallet(null)}>
              Back to Alice
            </button>
          ) : (
            <button
              className="link"
              onClick={async () => {
                setWalletError(null);
                try {
                  const signer = await connectWallet();
                  if (!signer) return setWalletError("No Freighter wallet found in this browser.");
                  await fundWithFriendbot(signer.address).catch(() => undefined);
                  setWallet(signer);
                } catch (e) {
                  setWalletError(explainError(e));
                }
              }}
            >
              Connect my wallet
            </button>
          )}
        </div>
        {walletError && <p className="error">{walletError}</p>}

        <SendFlow
          signer={sender}
          contacts={contacts}
          payments={payments}
          settings={settings}
          lookalikeDemo={contacts.some((c) => c.address === CAROL) ? { address: CAROL_IMPOSTOR, of: "Carol" } : undefined}
          onSent={(id, m) => {
            remember(id, m);
            setLastSent(id);
            refresh();
          }}
        />

        <PaymentList
          title="Your payments"
          empty="Payments you send will show up here."
          payments={sent}
          render={(p) => (
            <PaymentCard
              key={p.id}
              payment={p}
              perspective="sender"
              level={paymentLevel(p, meta)}
              counterparty={nameOf(p.to)}
              now={now}
              onUndo={run(() => undoPayment(sender, p.id))}
              onConfirm={run(() => confirmPayment(sender, p.id))}
              onFinalize={run(() => finalizePayment(sender, p.id))}
            />
          )}
        />

        {trustedPending && (
          <UndoBar
            payment={trustedPending}
            recipient={nameOf(trustedPending.to)}
            now={now}
            onUndo={run(() => undoPayment(sender, trustedPending.id))}
          />
        )}
      </section>

      <section className="panel panel--recipient">
        <div className="panel__head">
          <div>
            <div className="eyebrow">What they see</div>
            <div className="switch">
              {recipients.map((r, i) => (
                <button key={r.address} className={`switch__item ${i === recipientIndex ? "switch__item--on" : ""}`} onClick={() => setRecipientIndex(i)}>
                  {r.name}
                </button>
              ))}
            </div>
            <a className="mono muted" href={explorerAccount(recipient.address)} target="_blank" rel="noreferrer">
              {shortAddress(recipient.address, 6, 6)}
            </a>
          </div>
          <Balance value={balances[recipient.address]} />
        </div>

        <FinalOnlySetting signer={recipient} name={recipientAccount.name} />

        <PaymentList
          title="Coming in"
          empty={`Payments to ${recipientAccount.name} will show up here.`}
          payments={received}
          render={(p) => (
            <PaymentCard
              key={p.id}
              payment={p}
              perspective="recipient"
              level={paymentLevel(p, meta)}
              counterparty={nameOf(p.from)}
              now={now}
              onAcknowledge={run(() => acknowledgePayment(recipient, p.id))}
              onFinalize={run(() => finalizePayment(recipient, p.id))}
            />
          )}
        />
      </section>

      {error && (
        <p className="error error--floating" title={error}>
          Stellar's test network isn't answering right now. Trying again…
        </p>
      )}
    </div>
  );
}

function PaymentList(props: {
  title: string;
  empty: string;
  payments: PaymentView[];
  render: (p: PaymentView) => React.ReactNode;
}) {
  const pending = props.payments.filter((p) => p.status === Status.Pending);
  const settled = props.payments.filter((p) => p.status !== Status.Pending).slice(0, 8);
  return (
    <section className="list">
      <h3 className="list__title">{props.title}</h3>
      {props.payments.length === 0 && <p className="muted">{props.empty}</p>}
      {pending.map(props.render)}
      {settled.map(props.render)}
    </section>
  );
}

function Balance({ value }: { value?: bigint }) {
  return (
    <div className="balance">
      <div className="balance__value">{value === undefined ? "…" : formatAmount(value)}</div>
      <div className="balance__unit">{TOKEN.code}</div>
    </div>
  );
}

function Toggle(props: { label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle" title={props.hint}>
      <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="toggle__track" aria-hidden />
      {props.label}
    </label>
  );
}

function FinalOnlySetting({ signer, name }: { signer: Signer; name: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Look up this account's setting; ignore a late answer for an account we've since switched away from.
  useEffect(() => {
    let current = true;
    setEnabled(null);
    setError(null);
    isFinalOnly(signer.address).then(
      (on) => current && setEnabled(on),
      () => current && setEnabled(false),
    );
    return () => {
      current = false;
    };
  }, [signer.address]);

  return (
    <div className="final-only">
      <Toggle
        label="Turn off undo for payments to me"
        hint="For exchanges, OTC desks and protocols: payments to this account can't be taken back"
        checked={enabled === true}
        disabled={busy || enabled === null}
        onChange={async (on) => {
          setBusy(true);
          setError(null);
          try {
            await setFinalOnly(signer, on);
            setEnabled(on);
          } catch (e) {
            setError(explainError(e));
          } finally {
            setBusy(false);
          }
        }}
      />
      <span className="muted">
        {busy
          ? "Saving…"
          : enabled
            ? `Payments to ${name} arrive instantly. Nobody can undo them.`
            : "People who pay you get a short undo window."}
      </span>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
