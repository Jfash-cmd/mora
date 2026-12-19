import { TOKEN } from "../config";

const UNIT = 10n ** BigInt(TOKEN.decimals);

/** Parse a decimal amount ("12.5") into the token's smallest unit. */
export function parseAmount(text: string): bigint | null {
  const match = /^\s*(\d+)(?:\.(\d*))?\s*$/.exec(text);
  if (!match) return null;
  const fraction = (match[2] ?? "").slice(0, TOKEN.decimals).padEnd(TOKEN.decimals, "0");
  const value = BigInt(match[1]) * UNIT + BigInt(fraction || "0");
  return value > 0n ? value : null;
}

/** Format a smallest-unit amount for display, trimming trailing zeros. */
export function formatAmount(value: bigint, maxDecimals = 2): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / UNIT;
  const fraction = (abs % UNIT).toString().padStart(TOKEN.decimals, "0").slice(0, maxDecimals);
  const trimmed = fraction.replace(/0+$/, "");
  const text = whole.toLocaleString("en-US") + (trimmed ? "." + trimmed : "");
  return (negative ? "-" : "") + text;
}

/** "GB4E…HNGL" */
export function shortAddress(address: string, head = 4, tail = 4): string {
  return address.length <= head + tail + 1 ? address : `${address.slice(0, head)}…${address.slice(-tail)}`;
}

/** "8:42", "1:02:05" */
export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

/** "30 seconds", "10 minutes", "24 hours" */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  if (seconds < 3600) {
    const m = Math.round(seconds / 60);
    return `${m} minute${m === 1 ? "" : "s"}`;
  }
  const h = Math.round(seconds / 3600);
  return `${h} hour${h === 1 ? "" : "s"}`;
}

/** "Dec 12" */
export function formatDate(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}
