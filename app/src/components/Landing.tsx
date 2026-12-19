import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MORA_CONTRACT_ID, REPO_URL } from "../config";
import { CAROL, CAROL_IMPOSTOR } from "../lib/demo";
import { explorerAccount } from "../lib/stellar";

/** Adds the "in" class once the element scrolls into view, which starts its animations. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, inView] as const;
}

/** What fades up as you scroll to it. Items in a group appear one after another. */
const REVEAL: { sel: string; group?: boolean; fade?: boolean }[] = [
  { sel: ".lp-section > .lp-eyebrow" },
  { sel: ".lp-section > h2" },
  { sel: ".lp-card", group: true },
  { sel: ".lp-tabs" },
  { sel: ".lp-stat", group: true },
  { sel: ".lp-band" },
  { sel: ".lp-keys li", group: true },
  { sel: ".lp-panel--tree" },
  { sel: ".lp-faq details", group: true },
  { sel: ".lp-cta-grid article", group: true },
  // The demo holds fixed-position bars (undo, errors): fade only, never transform it.
  { sel: ".lp-stage figure", fade: true },
  { sel: ".lp-stage__note", fade: true },
  { sel: ".lp-footer__top" },
  { sel: ".lp-footer__big" },
];

/** Scroll animations for the page. Content stays visible if this never runs. */
export function useScrollReveal() {
  useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("rv-in");
          io.unobserve(e.target);
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
    );
    for (const { sel, group, fade } of REVEAL) {
      document.querySelectorAll<HTMLElement>(sel).forEach((el) => {
        el.classList.add("rv");
        if (fade) el.classList.add("rv--fade");
        if (group && el.parentElement) {
          const i = Array.from(el.parentElement.children).indexOf(el);
          el.style.setProperty("--rv-d", `${Math.min(i, 8) * 0.08}s`);
        }
        io.observe(el);
      });
    }
    document.documentElement.classList.add("rv-ready");
    return () => io.disconnect();
  }, []);
}

const d = (s: number) => ({ "--d": `${s}s` }) as CSSProperties;
const beam = (color: string, delay: number, dur = 3.2) =>
  ({ "--c": color, "--d": `${delay}s`, "--dur": `${dur}s` }) as CSSProperties;

/* ─────────────────────────── Nav ─────────────────────────── */

export function Nav() {
  return (
    <div className="lp-nav-wrap">
      <nav className="lp-nav" aria-label="Main">
        <a className="lp-brand" href="#top" aria-label="Mora home">
          <span className="lp-brand__mark" aria-hidden />
          mora
        </a>
        <ul>
          <li><a href="#try">Demo</a></li>
          <li><a href="#problem">Why</a></li>
          <li><a href="#how">How it works</a></li>
          <li><a href="#faq">FAQ</a></li>
          <li><a href={REPO_URL} target="_blank" rel="noreferrer">GitHub</a></li>
        </ul>
        <a className="lp-btn dark sm" href="#try">
          Try the demo
        </a>
      </nav>
    </div>
  );
}

/* ─────────────────────────── Hero ─────────────────────────── */

/** Mora's mark: a ring that is almost closed, like time running out. Drag it to turn it. */
function MoraMark() {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const release = () => {
    start.current = null;
    setDragging(false);
    setTilt({ x: 0, y: 0 });
  };

  return (
    <div className="mora-mark">
      <div
        className={`mora-mark__stage ${dragging ? "is-dragging" : ""}`}
        role="img"
        aria-label="Mora mark"
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture(e.pointerId);
          start.current = { px: e.clientX, py: e.clientY, ...tilt };
          setDragging(true);
        }}
        onPointerMove={(e) => {
          if (!start.current) return;
          const { px, py, x, y } = start.current;
          setTilt({ x: Math.max(-55, Math.min(55, x - (e.clientY - py) * 0.5)), y: y + (e.clientX - px) * 0.6 });
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <svg
          className="mora-mark__ring"
          viewBox="0 0 200 200"
          style={{ transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }}
          aria-hidden
        >
          <defs>
            <linearGradient id="mm-metal" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#f2f2f2" />
              <stop offset="0.35" stopColor="#9a9a9a" />
              <stop offset="0.55" stopColor="#2b2b2b" />
              <stop offset="0.8" stopColor="#bdbdbd" />
              <stop offset="1" stopColor="#575757" />
            </linearGradient>
            <linearGradient id="mm-accent" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#16a06a" />
              <stop offset="1" stopColor="#7de2ae" />
            </linearGradient>
          </defs>
          <circle cx="100" cy="100" r="72" fill="none" stroke="url(#mm-metal)" strokeWidth="30" pathLength={1} strokeDasharray="0.8 0.2" strokeDashoffset="-0.05" strokeLinecap="round" transform="rotate(-90 100 100)" />
          <circle className="mora-mark__tick" cx="100" cy="100" r="72" fill="none" stroke="url(#mm-accent)" strokeWidth="30" pathLength={1} strokeDasharray="0.06 0.94" strokeDashoffset="0.04" strokeLinecap="round" transform="rotate(-90 100 100)" />
        </svg>
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="lp-hero" id="top">
      <MoraMark />
      <h1>
        Sent money to the wrong person?
        <br />
        <em className="lp-hero__undo">Undo</em> it before it lands.
      </h1>
      <p>
        Mora holds your Stellar payment for a short time before it arrives. Spot a mistake in that time? Press undo and
        every cent comes back. If not, it lands on its own and is final.
      </p>
      <div className="lp-actions">
        <a className="lp-btn dark" href="#try">
          Try the live demo
        </a>
        <a className="lp-btn light" href="#how">
          See how it works
        </a>
      </div>
      <a className="lp-wl-link" href={REPO_URL} target="_blank" rel="noreferrer">
        Read the code on GitHub →
      </a>
    </section>
  );
}

const MARQUEE = [
  "Undo any payment",
  "Six checks before you send",
  "Scam address warnings",
  "Recipient confirms it's them",
  "Final deposits for exchanges",
  "No admin keys",
  "Open source",
  "Runs on Stellar",
];

export function Marquee() {
  const list = (hidden?: boolean) => (
    <ul aria-hidden={hidden}>
      {MARQUEE.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  );
  return (
    <section className="lp-marquee" aria-label="What Mora does">
      <div className="lp-marquee-track">
        {list()}
        {list(true)}
      </div>
    </section>
  );
}

/* ─────────────────────────── The problem ─────────────────────────── */

function Art({ children, viewBox = "0 0 360 240", label }: { children: ReactNode; viewBox?: string; label: string }) {
  const [ref, inView] = useInView<SVGSVGElement>();
  return (
    <svg ref={ref} className={`lp-art ${inView ? "in" : ""}`} viewBox={viewBox} role="img" aria-label={label}>
      {children}
    </svg>
  );
}

const CHARS = (s: string) => s.match(/.{1,4}/g) ?? [];

function UnreadableArt() {
  const groups = CHARS(CAROL);
  return (
    <Art label="A long Stellar address, where people only check the first and last few characters">
      <rect className="draw" style={d(0)} x="20" y="40" width="320" height="150" rx="18" fill="none" stroke="#d6d6d6" pathLength={1} />
      <text className="lp-art-label node" style={d(0.2)} x="40" y="70">PASTED ADDRESS</text>
      {groups.map((g, i) => {
        const row = Math.floor(i / 5);
        const col = i % 5;
        const edge = i === 0 || i === groups.length - 1;
        return (
          <text
            key={i}
            className={`lp-art-mono node ${edge ? "edge" : ""}`}
            style={d(0.3 + i * 0.05)}
            x={40 + col * 58}
            y={100 + row * 24}
          >
            {g}
          </text>
        );
      })}
      <rect className="fill" x="40" y="106" width="34" height="3" rx="1.5" fill="#000" />
      <rect className="fill" style={{ animationDelay: "1.2s" }} x={40 + ((groups.length - 1) % 5) * 58} y={106 + Math.floor((groups.length - 1) / 5) * 24} width="34" height="3" rx="1.5" fill="#000" />
      <text className="lp-art-node node" style={d(1.2)} x="20" y="214">People only check the first and last four</text>
    </Art>
  );
}

function CopyArt() {
  const row = (addr: string, y: number, fake: boolean, delay: number) => (
    <g className="node" style={d(delay)}>
      <text className="lp-art-label" x="30" y={y - 14}>{fake ? "SENT IN A CHAT" : "CAROL'S REAL ADDRESS"}</text>
      <rect x="24" y={y - 4} width="312" height="34" rx="10" fill={fake ? "#fdecea" : "#f2f2f2"} />
      <text className="lp-art-mono" x="36" y={y + 18} textLength="288" lengthAdjust="spacing">
        <tspan fill="#000">{addr.slice(0, 4)}</tspan>
        <tspan className={fake ? "pop-text" : ""} fill={fake ? "#d93025" : "#9a9a9a"}>{addr.slice(4, 22)}…</tspan>
        <tspan fill="#000">{addr.slice(-4)}</tspan>
      </text>
    </g>
  );
  return (
    <Art label="Carol's real address next to a scam copy that starts and ends the same">
      {row(CAROL, 70, false, 0.1)}
      {row(CAROL_IMPOSTOR, 150, true, 0.5)}
      <path className="draw" style={d(0.9)} d="M44 104 V 124" stroke="#000" strokeWidth="1.2" fill="none" pathLength={1} />
      <path className="draw" style={d(1.0)} d="M314 104 V 124" stroke="#000" strokeWidth="1.2" fill="none" pathLength={1} />
      <g className="node pop" style={d(1.3)}>
        <rect x="128" y="200" width="104" height="22" rx="11" fill="#000" />
        <text className="lp-art-chip" x="180" y="215" textAnchor="middle">Same ends</text>
      </g>
    </Art>
  );
}

function NoOneArt() {
  return (
    <Art label="A payment going to the wrong address, with no way to reverse it">
      <g className="node" style={d(0)}>
        <rect x="20" y="96" width="86" height="40" rx="20" fill="#000" />
        <text className="lp-art-chip" x="63" y="120" textAnchor="middle">You</text>
      </g>
      <path className="draw" style={d(0.3)} d="M106 116 C 170 116, 190 70, 252 70" stroke="#c8c8c8" strokeWidth="1.5" fill="none" pathLength={1} />
      <path className="beam" style={beam("#e8552d", 1.2, 3.6)} d="M106 116 C 170 116, 190 70, 252 70" stroke="#e8552d" strokeWidth="2.5" fill="none" pathLength={1} strokeLinecap="round" />
      <g className="node lit" style={{ ...beam("#e8552d", 1.2, 3.6) }}>
        <rect x="252" y="50" width="96" height="40" rx="12" fill="#fff" stroke="#d6d6d6" />
        <text className="lp-art-node" x="300" y="74" textAnchor="middle">Wrong address</text>
      </g>
      <path className="draw" style={d(0.6)} d="M300 90 V 150" stroke="#d6d6d6" strokeDasharray="0.02 0.03" fill="none" pathLength={1} />
      <g className="node" style={d(0.9)}>
        <rect x="236" y="150" width="128" height="34" rx="17" fill="#f2f2f2" />
        <text className="lp-art-node" x="300" y="171" textAnchor="middle">Bank? Support? None</text>
      </g>
      <text className="lp-art-refuse node" style={d(1.6)} x="300" y="210" textAnchor="middle">✕ Can't be reversed</text>
    </Art>
  );
}

export function Problem() {
  return (
    <section className="lp-section" id="problem">
      <p className="lp-eyebrow">The problem</p>
      <h2>Crypto has no undo button</h2>
      <div className="lp-cards">
        <article className="lp-card">
          <div className="lp-card-copy">
            <h3>Addresses are unreadable</h3>
            <p>A Stellar address is 56 random-looking characters. Nobody checks them all. People copy, paste and hope.</p>
          </div>
          <div className="lp-card-art"><UnreadableArt /></div>
        </article>
        <article className="lp-card">
          <div className="lp-card-copy">
            <h3>Scammers make copies</h3>
            <p>They create addresses that start and end like your friend's, because that's the only part people look at.</p>
          </div>
          <div className="lp-card-art"><CopyArt /></div>
        </article>
        <article className="lp-card">
          <div className="lp-card-copy">
            <h3>There's no one to call</h3>
            <p>No bank, no support line, no chargeback. A mistake you notice ten seconds later is just as final.</p>
          </div>
          <div className="lp-card-art"><NoOneArt /></div>
        </article>
      </div>
    </section>
  );
}

/* ─────────────────────────── How it works (tabs) ─────────────────────────── */

const CHECKS: [string, "ok" | "warn"][] = [
  ["The account exists", "ok"],
  ["It can accept XLM", "ok"],
  ["No extra note needed", "ok"],
  ["You've paid them before", "warn"],
  ["Not a copy of a contact", "ok"],
  ["A normal amount", "ok"],
];

const TABS: { title: string; text: string; mock: ReactNode }[] = [
  {
    title: "Check",
    text: "Before you send, Mora runs six quick checks on who you're paying. The result decides how long you get to undo.",
    mock: (
      <div className="mock">
        <div className="mock-head">
          <span>Paying Bob</span>
          <i className="mock-pill dark">Someone new</i>
        </div>
        <ul className="mock-checks">
          {CHECKS.map(([label, state]) => (
            <li key={label}>
              <span className={`mock-tick ${state}`}>{state === "ok" ? "✓" : "!"}</span>
              {label}
            </li>
          ))}
        </ul>
        <div className="mock-foot">You can undo for 2 minutes</div>
      </div>
    ),
  },
  {
    title: "Undo",
    text: "Your payment waits for a short time. Changed your mind or spotted a typo? Undo it and all of it comes back.",
    mock: (
      <div className="mock">
        <div className="mock-head">
          <span>To Bob</span>
          <i className="mock-pill amber">Undo for 1:42</i>
        </div>
        <div className="mock-big">−50 XLM</div>
        <div className="mock-bar"><i /></div>
        <div className="mock-two">
          <span className="mock-btn">Undo</span>
          <span className="mock-btn light">It's right, send now</span>
        </div>
        <div className="mock-foot">The money is held by the contract, not by us</div>
      </div>
    ),
  },
  {
    title: "Confirm",
    text: "The person you pay sees the payment on its way. They can tap \"Yes, that's me\" so you know it reached the right person.",
    mock: (
      <div className="mock">
        <div className="mock-head">
          <span>From Alice</span>
          <i className="mock-pill">On its way</i>
        </div>
        <div className="mock-big">+50 XLM</div>
        <div className="mock-field">
          <small>Status</small>
          <b>Yours in 1:42</b>
        </div>
        <span className="mock-btn">Yes, that's me</span>
        <div className="mock-foot">Alice will see that you confirmed</div>
      </div>
    ),
  },
  {
    title: "Catch scams",
    text: "If an address copies the start and end of a contact's, Mora shows both side by side and won't send until you've checked.",
    mock: (
      <div className="mock">
        <div className="mock-head">
          <span>Paying "Carol"</span>
          <i className="mock-pill red">Looks wrong</i>
        </div>
        <div className="mock-field">
          <small>The address you pasted</small>
          <b className="mock-addr">
            GB4E<em>4L4A75G2U5…</em>HNGL
          </b>
        </div>
        <div className="mock-field">
          <small>Carol's real address</small>
          <b className="mock-addr">
            GB4E<em className="ok">ZBBPHERGJU…</em>HNGL
          </b>
        </div>
        <span className="mock-btn light">Call Carol before you send</span>
      </div>
    ),
  },
  {
    title: "Exchanges",
    text: "An undo button shouldn't let someone deposit, trade, then pull the deposit back. Exchanges and OTC desks turn undo off, and senders see that before they pay.",
    mock: (
      <div className="mock">
        <div className="mock-head">
          <span>Orbit Exchange</span>
          <i className="mock-pill green">Final deposits</i>
        </div>
        <div className="mock-row">
          <span className="mock-switch on" />
          <div>
            <b>Turn off undo for payments to me</b>
            <small>Deposits are final the moment they land</small>
          </div>
        </div>
        <div className="mock-total">
          <span>Deposit from Alice</span>
          <b>250 XLM</b>
        </div>
        <div className="mock-foot">Arrived instantly</div>
      </div>
    ),
  },
];

export function HowItWorks() {
  const [on, setOn] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    // Don't auto-switch when the tabs sit above the panel (narrow screens): the page would jump while you read.
    if (touched || window.matchMedia("(max-width: 1100px)").matches) return;
    const t = setInterval(() => setOn((i) => (i + 1) % TABS.length), 5000);
    return () => clearInterval(t);
  }, [touched]);

  return (
    <section className="lp-section" id="how">
      <p className="lp-eyebrow">How it works</p>
      <h2>A short pause before every payment lands</h2>
      <div className="lp-tabs">
        <div className="lp-tab-list" role="tablist" aria-label="How Mora works">
          {TABS.map((t, i) => (
            <button
              key={t.title}
              role="tab"
              aria-selected={on === i}
              className={on === i ? "on" : ""}
              onClick={() => {
                setOn(i);
                setTouched(true);
              }}
            >
              <span className="lp-tab__title">{t.title}</span>
              {on === i && <span className="lp-tab__text">{t.text}</span>}
            </button>
          ))}
        </div>
        <div className="lp-panel" role="tabpanel">
          <div key={on} className="lp-panel__in">
            {TABS[on].mock}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────── Stats ─────────────────────────── */

export function Stats() {
  return (
    <section className="lp-section">
      <p className="lp-eyebrow">Built on Stellar</p>
      <h2>Rules written into the contract, not promises</h2>
      <dl className="lp-stats">
        <div className="lp-stat">
          <dd>30 sec</dd>
          <dt>to undo a payment to someone you've paid before</dt>
        </div>
        <div className="lp-stat">
          <dd>24 hrs</dd>
          <dt>to undo when something looks wrong, like a scam copy of an address</dt>
        </div>
        <div className="lp-stat">
          <dd>0 admin keys</dd>
          <dt>Nobody, including us, can move a payment anywhere you didn't choose</dt>
        </div>
      </dl>
    </section>
  );
}

/* ─────────────────────────── Quote band ─────────────────────────── */

export function Quote() {
  return (
    <section className="lp-band-wrap">
      <div className="lp-band">
        <blockquote>
          “Send it. Spot the mistake.
          <br />
          <em>Undo</em> it in time.”
        </blockquote>
        <p>How Mora works, in one line</p>
      </div>
    </section>
  );
}

/* ─────────────────────────── Where the money goes ─────────────────────────── */

type TreeLayout = {
  className: string;
  viewBox: string;
  inbound: string;
  back: string;
  ahead: string;
  other: string;
  you: { x: number; y: number };
  contract: { x: number; y: number };
  ends: [{ x: number; y: number }, { x: number; y: number }, { x: number; y: number }];
  endW: number;
  refuse: { x: number; y: number; anchor: "start" | "middle" | "end" };
};

/** Wide screens: left to right. */
const TREE_WIDE: TreeLayout = {
  className: "lp-tree--wide",
  viewBox: "0 0 560 380",
  inbound: "M120 190 H 220",
  back: "M330 190 C 380 190, 380 80, 420 80",
  ahead: "M330 190 H 420",
  other: "M330 190 C 380 190, 380 300, 420 300",
  you: { x: 20, y: 170 },
  contract: { x: 220, y: 164 },
  ends: [{ x: 420, y: 58 }, { x: 420, y: 168 }, { x: 420, y: 278 }],
  endW: 124,
  refuse: { x: 398, y: 262, anchor: "middle" },
};

/** Phones: top to bottom, so the words stay readable. */
const TREE_TALL: TreeLayout = {
  className: "lp-tree--tall",
  viewBox: "0 0 360 400",
  inbound: "M180 60 V 130",
  back: "M180 182 C 180 240, 57 240, 57 300",
  ahead: "M180 182 V 300",
  other: "M180 182 C 180 240, 303 240, 303 300",
  you: { x: 130, y: 20 },
  contract: { x: 125, y: 130 },
  ends: [{ x: 0, y: 300 }, { x: 123, y: 300 }, { x: 246, y: 300 }],
  endW: 114,
  refuse: { x: 303, y: 370, anchor: "middle" },
};

function FlowTree({ layout: L }: { layout: TreeLayout }) {
  const [ref, inView] = useInView<SVGSVGElement>();
  const green = "#16a06a";
  const dark = "#000";
  const red = "#d93025";
  const [back, ahead, other] = L.ends;
  return (
    <svg ref={ref} className={`lp-tree ${L.className} ${inView ? "in" : ""}`} viewBox={L.viewBox} role="img" aria-label="Your payment goes into the Mora contract, then either to the person you paid or back to you. It can't go anywhere else.">
      {/* lines */}
      <path className="draw" style={d(0.2)} d={L.inbound} stroke="#cfcfcf" strokeWidth="1.5" fill="none" pathLength={1} />
      <path className="draw" style={d(0.5)} d={L.back} stroke="#cfcfcf" strokeWidth="1.5" fill="none" pathLength={1} />
      <path className="draw" style={d(0.6)} d={L.ahead} stroke="#cfcfcf" strokeWidth="1.5" fill="none" pathLength={1} />
      <path className="draw" style={d(0.7)} d={L.other} stroke="#e3e3e3" strokeWidth="1.5" strokeDasharray="0.015 0.015" fill="none" pathLength={1} />
      {/* beams */}
      <path className="beam" style={beam(dark, 1.4, 4)} d={L.inbound} stroke={dark} strokeWidth="2.5" fill="none" pathLength={1} strokeLinecap="round" />
      <path className="beam" style={beam(green, 2.4, 4)} d={L.back} stroke={green} strokeWidth="2.5" fill="none" pathLength={1} strokeLinecap="round" />
      <path className="beam" style={beam(dark, 4.4, 4)} d={L.ahead} stroke={dark} strokeWidth="2.5" fill="none" pathLength={1} strokeLinecap="round" />
      <path className="beam stop" style={beam(red, 3.4, 4)} d={L.other} stroke={red} strokeWidth="2.5" fill="none" pathLength={1} strokeLinecap="round" />
      {/* nodes */}
      <g className="node" style={d(0)}>
        <rect x={L.you.x} y={L.you.y} width="100" height="40" rx="20" fill="#000" />
        <text className="lp-tree-chip" x={L.you.x + 50} y={L.you.y + 25} textAnchor="middle">You send</text>
      </g>
      <g className="node lit" style={{ ...beam(dark, 1.4, 4) }}>
        <rect x={L.contract.x} y={L.contract.y} width="110" height="52" rx="14" fill="#fff" stroke="#d6d6d6" />
        <text className="lp-tree-node" x={L.contract.x + 55} y={L.contract.y + 22} textAnchor="middle">Mora contract</text>
        <text className="lp-tree-small" x={L.contract.x + 55} y={L.contract.y + 39} textAnchor="middle">holds it for now</text>
      </g>
      <g className="node lit" style={{ ...beam(green, 2.4, 4), ...d(0.8) }}>
        <rect x={back.x} y={back.y} width={L.endW} height="44" rx="12" fill="#fff" stroke="#d6d6d6" />
        <text className="lp-tree-node" x={back.x + L.endW / 2} y={back.y + 20} textAnchor="middle">Back to you</text>
        <text className="lp-tree-small" x={back.x + L.endW / 2} y={back.y + 35} textAnchor="middle">if you undo</text>
      </g>
      <g className="node lit" style={{ ...beam(dark, 4.4, 4), ...d(0.9) }}>
        <rect x={ahead.x} y={ahead.y} width={L.endW} height="44" rx="12" fill="#fff" stroke="#d6d6d6" />
        <text className="lp-tree-node" x={ahead.x + L.endW / 2} y={ahead.y + 20} textAnchor="middle">To Bob</text>
        <text className="lp-tree-small" x={ahead.x + L.endW / 2} y={ahead.y + 35} textAnchor="middle">when time is up</text>
      </g>
      <g className="node" style={d(1)}>
        <rect x={other.x} y={other.y} width={L.endW} height="44" rx="12" fill="#f7f7f7" stroke="#e6e6e6" strokeDasharray="4 4" />
        <text className="lp-tree-node muted" x={other.x + L.endW / 2} y={other.y + 27} textAnchor="middle">Anywhere else</text>
      </g>
      <text className="refuse lp-tree-refuse" style={beam(red, 3.4, 4)} x={L.refuse.x} y={L.refuse.y} textAnchor={L.refuse.anchor}>✕ Refused</text>
    </svg>
  );
}

export function MoneyFlow() {
  return (
    <section className="lp-section">
      <p className="lp-eyebrow">Where your money goes</p>
      <h2>Two ways out. Nothing else.</h2>
      <div className="lp-keys">
        <ol>
          <li>
            <h3>You send</h3>
            <p>Your payment goes into the Mora smart contract: a public program on Stellar that anyone can read.</p>
          </li>
          <li>
            <h3>It waits</h3>
            <p>The contract has no owner and no admin key. Nobody can touch the money while it waits, including us.</p>
          </li>
          <li>
            <h3>You undo</h3>
            <p>Before time is up, only you can take it back, and only once. All of it comes back to you.</p>
          </li>
          <li>
            <h3>Or it arrives</h3>
            <p>When time is up, anyone can complete it, but the money can only go to the person you paid.</p>
          </li>
        </ol>
        <div className="lp-panel lp-panel--tree">
          <FlowTree layout={TREE_WIDE} />
          <FlowTree layout={TREE_TALL} />
        </div>
      </div>
    </section>
  );
}

/* ─────────────────────────── FAQ ─────────────────────────── */

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: "Is this real money?",
    a: <p>Not yet. Everything here runs on Stellar's test network, which uses practice money (test XLM) with no value. The same contract would work with real money on Stellar's main network.</p>,
  },
  {
    q: "Where is my money while I can still undo it?",
    a: <p>In the Mora smart contract on Stellar: a public program anyone can inspect. It has no owner, no admin and no way to be changed. It can only send the money back to you, or on to the person you paid.</p>,
  },
  {
    q: "Can the person I paid undo it, or take it twice?",
    a: <p>No. Only the sender can undo, only once, and only before the time runs out.</p>,
  },
  {
    q: "Can someone deposit to an exchange, trade, and then undo the deposit?",
    a: <p>No. Exchanges, OTC desks and protocols can turn undo off for their own address. Deposits to them are final the moment they arrive, and the sender is told so before paying.</p>,
  },
  {
    q: "How long do I get to undo?",
    a: (
      <p>
        It depends on how sure Mora is about the person you're paying: 30 seconds for people you've paid before, 2 minutes
        for someone new, and 24 hours if something looks wrong. In the demo, the longer times are cut to 1 and 3 minutes
        so you don't have to wait.
      </p>
    ),
  },
  {
    q: "What if nobody completes the payment when time is up?",
    a: <p>Anyone can complete it: the sender, the person being paid, or a small helper program we run. Whoever does it, the rules are the same, so the money can only end up where it was meant to.</p>,
  },
  {
    q: "What exactly does Mora check?",
    a: <p>That the account exists; that it can accept the money you're sending; that it isn't an exchange account that needs an extra note (a "memo"); whether you've paid it before; whether it copies a contact's address; and whether the amount is far bigger than you usually send them.</p>,
  },
  {
    q: "What does it cost?",
    a: <p>Only Stellar's own network fees. On the test network, sending through Mora cost about 0.1 XLM and an undo far less. Mora itself charges nothing.</p>,
  },
  {
    q: "Do I need a wallet to try it?",
    a: <p>No. The demo creates practice accounts for you in your browser. If you have the Freighter wallet set to the test network, you can connect it instead.</p>,
  },
  {
    q: "Is Mora open source?",
    a: (
      <p>
        Yes, all of it: the smart contract, this app and the helper program, under the MIT licence.{" "}
        <a href={REPO_URL} target="_blank" rel="noreferrer">Read the code on GitHub</a>.
      </p>
    ),
  },
];

export function Faq() {
  return (
    <section className="lp-section" id="faq">
      <p className="lp-eyebrow">Questions</p>
      <h2>Questions, answered plainly</h2>
      <div className="lp-faq">
        {FAQS.map((item) => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <div className="lp-faq__a">{item.a}</div>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ─────────────────────────── CTA ─────────────────────────── */

export function Cta() {
  return (
    <section className="lp-section lp-cta">
      <p className="lp-eyebrow">Start using Mora</p>
      <h2>See it run on Stellar</h2>
      <div className="lp-cta-grid">
        <article>
          <p className="lp-eyebrow">Demo</p>
          <h3>Try it with practice money</h3>
          <p>Pay a friend, undo it, and fall for a scam address on purpose. Everything runs on Stellar's test network.</p>
          <a className="lp-btn dark" href="#try">Open the demo</a>
        </article>
        <article>
          <p className="lp-eyebrow">Code</p>
          <h3>Read how it's built</h3>
          <p>The smart contract, the app and the helper program are all open source under the MIT licence.</p>
          <a className="lp-btn light" href={REPO_URL} target="_blank" rel="noreferrer">View the source</a>
        </article>
      </div>
    </section>
  );
}

/* ─────────────────────────── Footer ─────────────────────────── */

export function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-footer__top">
        <div>
          <a className="lp-brand lp-brand--light" href="#top">
            <span className="lp-brand__mark" aria-hidden />
            mora
          </a>
          <p className="lp-footer__pitch">An undo button for Stellar payments. Free and open source.</p>
        </div>
        <div className="lp-foot-cols">
          <div>
            <h4>Product</h4>
            <a href="#try">Live demo</a>
            <a href="#how">How it works</a>
            <a href="#faq">FAQ</a>
          </div>
          <div>
            <h4>Open source</h4>
            <a href={REPO_URL} target="_blank" rel="noreferrer">Source code</a>
            <a href={explorerAccount(MORA_CONTRACT_ID)} target="_blank" rel="noreferrer">The contract, live</a>
            <a href={`${REPO_URL}/blob/main/docs/testnet-run.md`} target="_blank" rel="noreferrer">Test transactions</a>
            <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">MIT licence</a>
          </div>
          <div>
            <h4>Built for</h4>
            <span>Stellar Hacks: Full Orbit</span>
            <a href="https://stellar.org" target="_blank" rel="noreferrer">Stellar</a>
          </div>
        </div>
      </div>
      <div className="lp-footer__big" aria-hidden>
        Mora
      </div>
      <p className="lp-footer__note">Runs on Stellar's test network with practice money. Not financial advice.</p>
    </footer>
  );
}
