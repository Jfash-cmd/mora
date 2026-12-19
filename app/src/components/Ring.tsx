import type { RiskLevel } from "../config";

interface RingProps {
  /** 0 to 1: how much of the undo window has passed. */
  progress: number;
  level: RiskLevel;
  /** Text inside the ring: the recipient's initial. */
  label: string;
  state: "pending" | "final" | "undone" | "returned";
  size?: number;
}

/** The settlement ring: it fills as the undo window runs out, in the colour of
 * the payment's risk level, and becomes a check mark when final. */
export function Ring({ progress, level, label, state, size = 64 }: RingProps) {
  const stroke = 5;
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const fill = state === "final" ? 1 : state === "pending" ? Math.min(1, Math.max(0, progress)) : 0;

  return (
    <div className={`ring ring--${level} ring--${state}`} style={{ width: size, height: size }} aria-hidden>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="ring__track" cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} />
        <circle
          className="ring__fill"
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fill)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ring__label">
        {state === "final" ? "✓" : state === "undone" || state === "returned" ? "↩" : label}
      </span>
    </div>
  );
}
