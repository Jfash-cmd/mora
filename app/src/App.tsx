import { useMemo, useState } from "react";
import { MORA_CONTRACT_ID, TOKEN } from "./config";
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

  if (accounts.length === 0) {
    return (
      <Shell>
        <Setup
          onReady={(list) => {
            setAccounts(list);
            setContacts(store.contacts());
          }}
        />
      </Shell>
    );
  }
  return (
    <Shell
      onReset={() => {
        store.reset();
        setAccounts([]);
        setContacts([]);
      }}
    >
      <Demo accounts={accounts} contacts={contacts} />
    </Shell>
  );
}

function Shell({ children, onReset }: { children: React.ReactNode; onReset?: () => void }) {
  return (
    <div className="shell">
      <header className="header">
        <div className="brand">
          <span className="brand__mark" aria-hidden />
          <div>
            <div className="brand__name">Mora</div>
            <div className="brand__tag">Send with an undo window</div>
          </div>
        </div>
        <nav className="header__meta">
          <span className="pill">Stellar testnet</span>
          <a className="pill pill--link" href={explorerAccount(MORA_CONTRACT_ID)} target="_blank" rel="noreferrer">
            Contract {shortAddress(MORA_CONTRACT_ID)}
          </a>
          {onReset && (
            <button className="pill pill--button" onClick={onReset}>
              Reset demo
            </button>
          )}
        </nav>
      </header>
      <main>{children}</main>
      <footer className="footer">
        Testnet only. Demo keys live in this browser and hold no real value.
      </footer>
    </div>
  );
}

function Setup({ onReady }: { onReady: (accounts: DemoAccount[]) => void }) {
  const [step, setStep] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <section className="setup card">
      <h1>Crypto payments can't be undone. Mora gives you a window.</h1>
      <p>
        Every payment goes through a Stellar smart contract that holds it for a short undo window. Checks before you send
        decide how long: 30 seconds for people you trust, longer for new or suspicious addresses.
      </p>
      <p className="muted">
        The demo creates real testnet accounts: Alice (you), Bob (new to Alice), Carol (paid twice before), and Corner
        Café (a shop that only takes final payments). It takes about 30 seconds.
      </p>
      <button
        className="button button--primary"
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
        {step ? "Setting up…" : "Set up the demo"}
      </button>
      {step && <p className="muted progress">{step}</p>}
      {error && <p className="error">{error}</p>}
    </section>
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
            <div className="eyebrow">Sender</div>
            <h2>{wallet ? "Your wallet" : alice.name}</h2>
            <a className="mono muted" href={explorerAccount(sender.address)} target="_blank" rel="noreferrer">
              {shortAddress(sender.address, 6, 6)}
            </a>
          </div>
          <Balance value={balances[sender.address]} />
        </div>

        <div className="toolbar">
          <Toggle
            label="Demo timing"
            hint="🟡 1 min, 🔴 3 min instead of 10 min and 24 h"
            checked={settings.timing === "demo"}
            onChange={(on) => updateSettings({ ...settings, timing: on ? "demo" : "real" })}
          />
          <Toggle
            label="Return unconfirmed 🔴"
            hint="A 🔴 payment comes back unless the recipient confirms it"
            checked={settings.returnUnconfirmed}
            onChange={(on) => updateSettings({ ...settings, returnUnconfirmed: on })}
          />
          {wallet ? (
            <button className="link" onClick={() => setWallet(null)}>
              Use demo Alice
            </button>
          ) : (
            <button
              className="link"
              onClick={async () => {
                setWalletError(null);
                try {
                  const signer = await connectWallet();
                  if (!signer) return setWalletError("No Freighter-compatible wallet found in this browser.");
                  await fundWithFriendbot(signer.address).catch(() => undefined);
                  setWallet(signer);
                } catch (e) {
                  setWalletError(explainError(e));
                }
              }}
            >
              Use my wallet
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
          empty="Payments you send show up here."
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
            <div className="eyebrow">Recipient</div>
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
          title="Incoming"
          empty={`Payments to ${recipientAccount.name} show up here.`}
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

      {error && <p className="error error--floating">Could not reach testnet: {error}</p>}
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

function Toggle(props: { label: string; hint: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="toggle" title={props.hint}>
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <span className="toggle__track" aria-hidden />
      {props.label}
    </label>
  );
}

function FinalOnlySetting({ signer, name }: { signer: Signer; name: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkedFor, setCheckedFor] = useState<string | null>(null);

  if (checkedFor !== signer.address) {
    setCheckedFor(signer.address);
    setEnabled(null);
    isFinalOnly(signer.address).then(setEnabled, () => setEnabled(false));
  }

  return (
    <div className="final-only">
      <Toggle
        label="Final payments only"
        hint="For shops: buyers cannot undo payments to this account"
        checked={enabled === true}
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
        {busy ? "Saving on-chain…" : enabled ? `${name} gets every payment at once; buyers can't undo.` : "Senders get an undo window."}
      </span>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
