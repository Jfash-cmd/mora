import { useCallback, useEffect, useRef, useState } from "react";
import { POLL_MS, WINDOWS, type RiskLevel } from "./config";
import { readRecentPayments, type PaymentView } from "./lib/mora";
import { loadAccount } from "./lib/stellar";
import { store, type PaymentMeta } from "./lib/store";

/** The current time in seconds, updated several times a second. */
export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now() / 1000);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now() / 1000), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

/** Payments through Mora and the balances of `addresses`, re-read every few seconds. */
export function useLedger(addresses: string[]) {
  const [payments, setPayments] = useState<PaymentView[]>([]);
  const [balances, setBalances] = useState<Record<string, bigint>>({});
  const [error, setError] = useState<string | null>(null);
  const key = addresses.join(",");
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const list = key ? key.split(",") : [];
      const [recent, accounts] = await Promise.all([readRecentPayments(), Promise.all(list.map(loadAccount))]);
      setPayments(recent);
      setBalances(Object.fromEntries(list.map((a, i) => [a, accounts[i].nativeBalance])));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      busy.current = false;
    }
  }, [key]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return { payments, balances, error, refresh };
}

/** The risk level a payment was sent with: remembered, or read off its window. */
export function paymentLevel(p: PaymentView, meta: Record<number, PaymentMeta>): RiskLevel {
  const known = meta[p.id]?.level;
  if (known) return known;
  const window = p.finalizeAt - p.sentAt;
  const { real, demo } = WINDOWS;
  if (window <= Math.max(real.trusted, demo.trusted)) return "trusted";
  if (window <= Math.max(real.check, demo.check)) return "check";
  return "caution";
}

export function usePaymentMeta() {
  const [meta, setMeta] = useState(store.meta);
  const remember = useCallback((id: number, value: PaymentMeta) => {
    store.saveMeta(id, value);
    setMeta(store.meta());
  }, []);
  return { meta, remember };
}
