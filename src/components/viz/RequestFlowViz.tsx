import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "framer-motion";
import { Pause, Play, Power, Repeat, Sparkles } from "lucide-react";
import { useDarkMode } from "../../contexts/DarkModeContext";
import { brandColor, iconFor } from "../../lib/techIcons";

/*
 * The Cloud Bookstore (CMU 17-647) as it grew across four assignments:
 *   A1  one FastAPI app on two EC2 instances behind an ALB, one Aurora MySQL DB
 *   A2  split into book and customer services behind web and mobile BFFs
 *   A3  moved to EKS; a DB per service; customer sign-ups go through Kafka to a
 *       CRM service that emails them; related books sit behind a circuit breaker
 *   A4  CQRS: command service writes Aurora, query service reads a MongoDB read
 *       model that a CronJob syncs every minute; Terraform replaces CloudFormation
 * Adding a book always returns at once with a placeholder summary, and a
 * background task asks an LLM on OpenRouter for the real one.
 * The breaker matches the real code: the first 3 s timeout returns 504 and
 * opens it, calls fail fast with 503 for 60 s, then one probe decides.
 */

type NodeId =
  | "client"
  | "edge"
  | "api"
  | "book"
  | "qry"
  | "cust"
  | "db"
  | "custdb"
  | "mongo"
  | "llm"
  | "recs"
  | "kafka"
  | "crm";

type Spec = { c: number; r: number; label: string; sub: string; logo?: string };
type Route = "auto" | "up" | "under" | "sync";
type ActionId =
  | "getBook"
  | "getBookMobile"
  | "search"
  | "postBook"
  | "postCustomer"
  | "related"
  | "recsDown"
  | "recsUp"
  | "wait";

type Era = {
  tab: string;
  title: string;
  story: string;
  runsOn: string;
  iac: string;
  nodes: Partial<Record<NodeId, Spec>>;
  edges: [NodeId, NodeId, Route?][];
  buttons: [string, ActionId][];
  script: ActionId[];
};

const COL = [85, 262, 455, 655, 860];
const ROW = [36, 110, 184, 258, 332];
const W = 960;
const H = 368;
const NW = 150;
const NH = 46;

const client: Spec = {
  c: 0,
  r: 2,
  label: "Clients",
  sub: "web · mobile",
  logo: "React",
};
const bff: Spec = {
  c: 1,
  r: 2,
  label: "BFFs",
  sub: "web + mobile",
  logo: "FastAPI",
};
const llm: Spec = { c: 4, r: 0, label: "OpenRouter", sub: "LLM summaries" };
const recs: Spec = {
  c: 4,
  r: 2,
  label: "Recs svc",
  sub: "external · 3 s",
};
const kafka: Spec = {
  c: 3,
  r: 3,
  label: "Kafka",
  sub: "customer events",
  logo: "Kafka",
};
const crm: Spec = {
  c: 4,
  r: 3,
  label: "CRM svc",
  sub: "welcome email",
  logo: "Gmail",
};
const custdb: Spec = {
  c: 3,
  r: 4,
  label: "Aurora",
  sub: "customers DB",
  logo: "MySQL",
};
const cust4: Spec = {
  c: 2,
  r: 4,
  label: "Customer svc",
  sub: "FastAPI",
  logo: "FastAPI",
};

const ERAS: Era[] = [
  {
    tab: "A1 · Monolith",
    title: "One app, one database",
    story:
      "A single FastAPI app on two EC2 instances behind a load balancer, with one Aurora MySQL database for books and customers. Adding a book returns right away; a background task asks an LLM on OpenRouter to write its summary.",
    runsOn: "2 × EC2 behind an ALB",
    iac: "CloudFormation",
    nodes: {
      client: { ...client, sub: "browser" },
      edge: {
        c: 1,
        r: 2,
        label: "Load balancer",
        sub: "ALB → 2 × EC2",
        logo: "AWS",
      },
      api: {
        c: 2,
        r: 2,
        label: "Bookstore API",
        sub: "FastAPI monolith",
        logo: "FastAPI",
      },
      db: {
        c: 3,
        r: 2,
        label: "Aurora MySQL",
        sub: "books, customers",
        logo: "MySQL",
      },
      llm,
    },
    edges: [
      ["client", "edge"],
      ["edge", "api"],
      ["api", "db"],
      ["api", "llm"],
    ],
    buttons: [
      ["GET /books/:isbn", "getBook"],
      ["POST /books", "postBook"],
      ["POST /customers", "postCustomer"],
    ],
    script: [
      "getBook",
      "postBook",
      "wait",
      "wait",
      "postCustomer",
      "getBook",
      "wait",
    ],
  },
  {
    tab: "A2 · BFFs",
    title: "Split by domain, fronted per client",
    story:
      "Books and customers become separate services. Web and mobile clients each get a backend-for-frontend that checks the JWT and X-Client-Type header; the mobile one trims responses for phones, swapping genre for an id and dropping addresses.",
    runsOn: "EC2 per service + ALB",
    iac: "CloudFormation",
    nodes: {
      client,
      edge: { ...bff, logo: "AWS" },
      book: { c: 2, r: 1, label: "Book svc", sub: "FastAPI", logo: "FastAPI" },
      cust: {
        c: 2,
        r: 3,
        label: "Customer svc",
        sub: "FastAPI",
        logo: "FastAPI",
      },
      db: {
        c: 3,
        r: 2,
        label: "Aurora MySQL",
        sub: "books, customers",
        logo: "MySQL",
      },
      llm,
    },
    edges: [
      ["client", "edge"],
      ["edge", "book"],
      ["edge", "cust"],
      ["book", "db"],
      ["cust", "db"],
      ["book", "llm"],
    ],
    buttons: [
      ["GET /books (web)", "getBook"],
      ["GET /books (iOS)", "getBookMobile"],
      ["POST /books", "postBook"],
      ["POST /customers", "postCustomer"],
    ],
    script: [
      "getBook",
      "getBookMobile",
      "postBook",
      "wait",
      "wait",
      "postCustomer",
      "wait",
    ],
  },
  {
    tab: "A3 · Events",
    title: "Kubernetes, Kafka, and a circuit breaker",
    story:
      "Everything moves to EKS and each service gets its own database. A new customer publishes a Kafka event that a CRM service turns into a welcome email. Related books come from an external service behind a circuit breaker: one 3 s timeout opens it, and requests fail fast for 60 s.",
    runsOn: "EKS (Kubernetes)",
    iac: "CloudFormation",
    nodes: {
      client,
      edge: { ...bff, logo: "Kubernetes" },
      book: { c: 2, r: 1, label: "Book svc", sub: "FastAPI", logo: "FastAPI" },
      cust: cust4,
      db: { c: 3, r: 1, label: "Aurora", sub: "books DB", logo: "MySQL" },
      custdb,
      llm,
      recs,
      kafka,
      crm,
    },
    edges: [
      ["client", "edge"],
      ["edge", "book"],
      ["edge", "cust"],
      ["book", "db"],
      ["book", "llm"],
      ["book", "recs", "under"],
      ["cust", "custdb"],
      ["cust", "kafka", "up"],
      ["kafka", "crm"],
    ],
    buttons: [
      ["GET /books/:isbn", "getBook"],
      ["POST /customers", "postCustomer"],
      ["GET related-books", "related"],
    ],
    script: [
      "postCustomer",
      "wait",
      "related",
      "recsDown",
      "related",
      "wait",
      "related",
      "getBook",
      "wait",
      "wait",
      "recsUp",
      "wait",
      "related",
      "wait",
    ],
  },
  {
    tab: "A4 · CQRS",
    title: "Writes and reads take different roads",
    story:
      "The book service splits in two. The command service writes to Aurora; the query service answers reads and keyword search from a MongoDB read model, which a CronJob upserts from Aurora every minute. The cluster is now provisioned with Terraform.",
    runsOn: "EKS + sync CronJob",
    iac: "Terraform",
    nodes: {
      client,
      edge: { ...bff, logo: "Kubernetes" },
      book: {
        c: 2,
        r: 0,
        label: "Command svc",
        sub: "POST /cmd/books",
        logo: "FastAPI",
      },
      qry: {
        c: 2,
        r: 2,
        label: "Query svc",
        sub: "reads · search",
        logo: "FastAPI",
      },
      cust: cust4,
      db: { c: 3, r: 1, label: "Aurora", sub: "books · source", logo: "MySQL" },
      mongo: {
        c: 3,
        r: 2,
        label: "MongoDB",
        sub: "read model",
        logo: "MongoDB",
      },
      custdb,
      llm,
      recs,
      kafka,
      crm,
    },
    edges: [
      ["client", "edge"],
      ["edge", "book"],
      ["edge", "qry"],
      ["edge", "cust"],
      ["book", "db"],
      ["book", "llm"],
      ["db", "mongo", "sync"],
      ["qry", "mongo"],
      ["qry", "recs", "under"],
      ["cust", "custdb"],
      ["cust", "kafka", "up"],
      ["kafka", "crm"],
    ],
    buttons: [
      ["POST /cmd/books", "postBook"],
      ["GET /books?keyword=", "search"],
      ["GET related-books", "related"],
      ["POST /customers", "postCustomer"],
    ],
    script: [
      "postBook",
      "wait",
      "wait",
      "search",
      "related",
      "postCustomer",
      "wait",
      "getBook",
      "wait",
    ],
  },
];

type Pt = [number, number];
const pos = (s: Spec): Pt => [COL[s.c], ROW[s.r]];

/** Orthogonal route between two placed nodes, boundary to boundary. */
function route(a: Spec, b: Spec, kind: Route = "auto"): Pt[] {
  const [ax, ay] = pos(a);
  const [bx, by] = pos(b);
  if (kind === "sync")
    return [
      [ax, ay + NH / 2],
      [bx, by - NH / 2],
    ];
  if (kind === "under") {
    const y = ay + NH / 2 + 14 + (by - ay);
    return [
      [ax, ay + NH / 2],
      [ax, y],
      [bx, y],
      [bx, by + NH / 2],
    ];
  }
  if (kind === "up")
    return [
      [ax, ay - NH / 2],
      [ax, by],
      [bx - NW / 2, by],
    ];
  if (ay === by)
    return [
      [ax + NW / 2, ay],
      [bx - NW / 2, by],
    ];
  if (b.c === a.c + 1) {
    const mx = (ax + NW / 2 + bx - NW / 2) / 2;
    return [
      [ax + NW / 2, ay],
      [mx, ay],
      [mx, by],
      [bx - NW / 2, by],
    ];
  }
  return [
    [ax, by < ay ? ay - NH / 2 : ay + NH / 2],
    [ax, by],
    [bx - NW / 2, by],
  ];
}

const poly = (pts: Pt[]) => pts.map((p) => p.join(",")).join(" ");

type Flight = {
  id: number;
  d: string;
  color: string;
  dur: number;
  outcome: "ok" | "fail" | "short" | "oneway";
};
type Entry = {
  id: number;
  method: string;
  url: string;
  status: number;
  ms: string;
  note: string;
};
type Breaker = "closed" | "open";

const WEB = "rgb(var(--web))";
const BAD = "rgb(var(--systems))";
const AI = "rgb(var(--ai))";
const EVT = "rgb(var(--ml))";
/** stands in for the real 60 s open window */
const COOLDOWN_MS = 8000;
const STEP_MS = 1600;
const ISBN = "0441013597";

const jitter = (base: number) =>
  Math.round(base * (0.8 + Math.random() * 0.45));

export function RequestFlowViz() {
  const { isDark } = useDarkMode();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-120px" });
  const reduced = useReducedMotion();
  const [era, setEra] = useState(0);
  const [auto, setAuto] = useState(!reduced);
  const [flights, setFlights] = useState<Flight[]>([]);
  const [hot, setHot] = useState<Record<string, number>>({});
  const [log, setLog] = useState<Entry[]>([]);
  const [recsUp, setRecsUp] = useState(true);
  const [breaker, setBreaker] = useState<Breaker>("closed");
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [mail, setMail] = useState(0);
  const [syncPulse, setSyncPulse] = useState(0);
  const nextId = useRef(1);
  const E = ERAS[era];
  const stateRef = useRef({ era, recsUp, breaker, openedAt });
  stateRef.current = { era, recsUp, breaker, openedAt };
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  // a fresh era starts clean
  useEffect(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setFlights([]);
    setHot({});
    setLog([]);
    setRecsUp(true);
    setBreaker("closed");
    setOpenedAt(null);
  }, [era]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** send a packet along a chain of nodes in the current era */
  const fly = useCallback(
    (
      chain: NodeId[],
      color: string,
      outcome: Flight["outcome"] = "ok",
      perHop = 0.42,
    ) => {
      const nodes = ERAS[stateRef.current.era].nodes;
      const edges = ERAS[stateRef.current.era].edges;
      const pts: Pt[] = [pos(nodes[chain[0]]!)];
      for (let i = 1; i < chain.length; i++) {
        const a = chain[i - 1];
        const b = chain[i];
        const fwd = edges.find(([x, y]) => x === a && y === b);
        const rev = edges.find(([x, y]) => x === b && y === a);
        const seg = fwd
          ? route(nodes[a]!, nodes[b]!, fwd[2])
          : rev
            ? route(nodes[b]!, nodes[a]!, rev[2]).reverse()
            : [];
        pts.push(...seg, pos(nodes[b]!));
      }
      const id = nextId.current++;
      const hops = chain.length - 1;
      const dur =
        (outcome === "oneway" ? 1 : 2) * hops * perHop +
        (outcome === "fail" ? 1.2 : 0);
      const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0]},${p[1]}`).join(" ");
      setFlights((f) => [...f, { id, d, color, dur, outcome }]);
      const keys = chain.slice(1).map((b, i) => [chain[i], b].sort().join("-"));
      setHot((h) => {
        const n = { ...h };
        keys.forEach((k) => (n[k] = (n[k] ?? 0) + 1));
        return n;
      });
      later(
        () => {
          setFlights((f) => f.filter((x) => x.id !== id));
          setHot((h) => {
            const n = { ...h };
            keys.forEach((k) => (n[k] = Math.max(0, (n[k] ?? 1) - 1)));
            return n;
          });
        },
        dur * 1000 + 80,
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const record = (e: Omit<Entry, "id">) => {
    const id = nextId.current++;
    setLog((l) => [{ ...e, id }, ...l].slice(0, 3));
    return id;
  };

  const act = useCallback(
    (a: ActionId) => {
      const { era, recsUp, breaker, openedAt } = stateRef.current;
      const svc: NodeId = era === 0 ? "api" : "book";
      const reader: NodeId = era === 3 ? "qry" : svc;
      const store: NodeId = era === 3 ? "mongo" : "db";
      const custStore: NodeId = era >= 2 ? "custdb" : "db";
      const custSvc: NodeId = era === 0 ? "api" : "cust";
      switch (a) {
        case "getBook":
        case "getBookMobile": {
          fly(["client", "edge", reader, store], WEB);
          record({
            method: "GET",
            url: `/books/${ISBN}`,
            status: 200,
            ms: `${jitter(era === 3 ? 18 : 26)}ms`,
            note:
              a === "getBookMobile"
                ? "mobile BFF: genre → 3, no address fields"
                : era === 3
                  ? "query svc → MongoDB read model"
                  : `${era === 0 ? "API" : "book svc"} → Aurora`,
          });
          break;
        }
        case "search":
          fly(["client", "edge", "qry", "mongo"], WEB);
          record({
            method: "GET",
            url: "/books?keyword=dune",
            status: 200,
            ms: `${jitter(22)}ms`,
            note: "keyword match across title, author, summary",
          });
          break;
        case "postBook": {
          fly(["client", "edge", svc, "db"], WEB);
          const entry = record({
            method: "POST",
            url: era === 3 ? "/cmd/books" : "/books",
            status: 201,
            ms: `${jitter(40)}ms`,
            note: "201 now with a placeholder; the LLM summary fills in later",
          });
          later(() => fly([svc, "llm"], AI, "oneway", 0.9), 1100);
          later(() => {
            fly(["llm", svc, "db"], AI, "oneway", 0.55);
            setLog((l) =>
              l.map((e) =>
                e.id === entry
                  ? {
                      ...e,
                      note:
                        era === 3
                          ? "OpenRouter summary saved · next sync copies it to Mongo"
                          : "OpenRouter summary saved in the background",
                    }
                  : e,
              ),
            );
          }, 2900);
          if (era === 3) later(() => setSyncPulse((p) => p + 1), 4300);
          break;
        }
        case "postCustomer": {
          fly(["client", "edge", custSvc, custStore], WEB);
          record({
            method: "POST",
            url: "/customers",
            status: 201,
            ms: `${jitter(34)}ms`,
            note:
              era >= 2
                ? "customer saved · event → Kafka → CRM"
                : "customer saved",
          });
          if (era >= 2) {
            later(
              () => fly(["cust", "kafka", "crm"], EVT, "oneway", 0.5),
              1300,
            );
            later(() => setMail((m) => m + 1), 2400);
          }
          break;
        }
        case "related": {
          const path: NodeId[] = ["client", "edge", reader, "recs"];
          const url = `/books/${ISBN}/related-books`;
          const t = Date.now();
          const open = breaker === "open" && openedAt !== null;
          if (open && t - openedAt! < COOLDOWN_MS) {
            fly(["client", "edge", reader], BAD, "short");
            record({
              method: "GET",
              url,
              status: 503,
              ms: `${jitter(5)}ms`,
              note: "breaker open: fail fast, recs not called",
            });
            return;
          }
          if (recsUp) {
            fly(path, WEB);
            record({
              method: "GET",
              url,
              status: 200,
              ms: `${jitter(60)}ms`,
              note: open
                ? "probe succeeded → breaker closed"
                : "3 related titles",
            });
            setBreaker("closed");
            setOpenedAt(null);
          } else {
            fly(path, BAD, "fail");
            record({
              method: "GET",
              url,
              status: open ? 503 : 504,
              ms: "3.0s",
              note: open
                ? "probe timed out → open for another 60 s"
                : "timed out after 3 s → breaker opens",
            });
            later(() => {
              setBreaker("open");
              setOpenedAt(Date.now());
            }, 1400);
          }
          break;
        }
        case "recsDown":
          setRecsUp(false);
          break;
        case "recsUp":
          setRecsUp(true);
          break;
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fly],
  );

  // breaker countdown
  useEffect(() => {
    if (breaker !== "open") return;
    const t = window.setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(t);
  }, [breaker]);

  // A4's CronJob: Aurora → Mongo every "minute"
  useEffect(() => {
    if (era !== 3 || !inView || reduced) return;
    const t = window.setInterval(() => setSyncPulse((p) => p + 1), 6000);
    return () => clearInterval(t);
  }, [era, inView, reduced]);

  // auto-tour: play each era's script, then move to the next era
  useEffect(() => {
    if (!auto || !inView || reduced) return;
    const script = ERAS[era].script;
    let i = 0;
    const t = window.setInterval(() => {
      if (i < script.length) {
        const a = script[i++];
        if (a !== "wait") act(a);
      } else {
        clearInterval(t);
        setEra((e) => (e + 1) % ERAS.length);
      }
    }, STEP_MS);
    return () => clearInterval(t);
  }, [auto, inView, reduced, era, act]);

  const manual = (fn: () => void) => () => {
    setAuto(false);
    fn();
  };

  const logo = (name?: string) => {
    const icon = name ? iconFor(name) : undefined;
    return icon ? { path: icon.path, color: brandColor(icon, isDark) } : null;
  };
  const breakerOn = era >= 2;
  const cooldown =
    breaker === "open" && openedAt
      ? Math.min(1, (now - openedAt) / COOLDOWN_MS)
      : 0;
  const breakerColor = breaker === "closed" ? WEB : BAD;
  const recsSpec = E.nodes.recs;
  const breakerAt: Pt | null = recsSpec
    ? [(COL[2] + COL[4]) / 2 + 40, ROW[2] + NH / 2 + 14]
    : null;

  return (
    <div ref={ref} className="card overflow-hidden">
      {/* ---------- eras + controls ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b hairline px-4 py-3 sm:px-6">
        <div
          className="flex flex-wrap items-center gap-1"
          role="tablist"
          aria-label="Architecture stage"
        >
          {ERAS.map((e, i) => {
            const on = era === i;
            return (
              <button
                key={e.tab}
                role="tab"
                aria-selected={on}
                onClick={manual(() => setEra(i))}
                className="rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors"
                style={{
                  color: on ? "rgb(var(--bg))" : WEB,
                  background: on ? WEB : "transparent",
                  borderColor: on ? WEB : "rgb(var(--web) / 0.4)",
                }}
              >
                {e.tab}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
          <button
            onClick={() => setAuto((a) => !a)}
            aria-pressed={auto}
            className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold"
            style={{
              color: auto ? "rgb(var(--bg))" : WEB,
              background: auto ? WEB : "transparent",
              borderColor: "rgb(var(--web) / 0.5)",
            }}
            title="Replay each stage's requests, then move to the next stage"
          >
            {auto ? <Pause size={12} /> : <Repeat size={12} />}
            Auto-tour
          </button>
          {breakerOn && (
            <button
              onClick={manual(() => setRecsUp((u) => !u))}
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-semibold"
              style={{
                color: recsUp ? "rgb(var(--fg))" : BAD,
                borderColor: recsUp
                  ? "rgb(var(--line) / 0.3)"
                  : "rgb(var(--systems) / 0.6)",
                background: recsUp
                  ? "transparent"
                  : "rgb(var(--systems) / 0.12)",
              }}
              aria-pressed={!recsUp}
            >
              <Power size={12} /> Recs svc: {recsUp ? "up" : "down"}
            </button>
          )}
        </div>
      </div>

      {/* ---------- what this stage changed ---------- */}
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3 px-4 pt-4 sm:px-6">
        <div
          className="min-w-0 max-w-[48rem] flex-1 basis-[24rem]"
          aria-live="polite"
        >
          <p
            className="font-mono text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: WEB }}
          >
            {E.title}
          </p>
          <p className="mt-1.5 text-[15px] leading-relaxed text-fg/90">
            {E.story}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {E.buttons.map(([label, a]) => (
            <button
              key={label}
              onClick={manual(() => act(a))}
              className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition-colors hover:bg-web/10"
              style={{ color: WEB, borderColor: "rgb(var(--web) / 0.45)" }}
            >
              <Play size={10} />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- the system ---------- */}
      <div className="overflow-x-auto px-3 pt-3 sm:px-6">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="mx-auto block w-full min-w-[640px]"
          style={{ maxWidth: `max(640px, calc((100svh - 470px) * ${W / H}))` }}
          role="img"
          aria-label={`${E.tab}: ${E.title}`}
        >
          {/* edges */}
          <AnimatePresence>
            {E.edges.map(([a, b, kind]) => {
              const key = [a, b].sort().join("-");
              const on = (hot[key] ?? 0) > 0;
              const sync = kind === "sync";
              return (
                <motion.polyline
                  // keyed by stage: old wiring fades out, new wiring fades in
                  // once the nodes have moved into place
                  key={`${era}-${a}-${b}`}
                  points={poly(route(E.nodes[a]!, E.nodes[b]!, kind))}
                  initial={{ opacity: 0 }}
                  animate={{
                    opacity: 1,
                    transition: { duration: 0.4, delay: 0.45 },
                  }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  fill="none"
                  stroke={
                    on
                      ? "rgb(var(--web) / 0.75)"
                      : sync
                        ? "rgb(var(--ml) / 0.55)"
                        : "rgb(var(--line) / 0.3)"
                  }
                  strokeWidth={on ? 2 : 1.5}
                  strokeDasharray={sync ? "5 5" : undefined}
                  style={{ transition: "stroke .25s" }}
                />
              );
            })}
          </AnimatePresence>

          {/* sync CronJob label + pulse (A4) */}
          <AnimatePresence>
            {E.nodes.mongo && (
              <motion.text
                key="synclabel"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                x={COL[3] + 12}
                y={(ROW[1] + ROW[2]) / 2 + 4}
                className="font-mono"
                fontSize={11}
                fill="rgb(var(--ml))"
              >
                sync CronJob · every 60 s
              </motion.text>
            )}
          </AnimatePresence>
          {E.nodes.mongo &&
            syncPulse > 0 &&
            [0, 0.2, 0.4].map((d) => (
              <motion.circle
                key={`${syncPulse}-${d}`}
                cx={COL[3]}
                r={3.5}
                fill="rgb(var(--ml))"
                initial={{ cy: ROW[1] + NH / 2, opacity: 1 }}
                animate={{ cy: ROW[2] - NH / 2, opacity: 0.2 }}
                transition={{ duration: 0.9, delay: d, ease: "easeInOut" }}
              />
            ))}

          {/* circuit breaker on the related-books route */}
          <AnimatePresence>
            {breakerAt && (
              <motion.g
                key="breaker"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transform={`translate(${breakerAt[0]} ${breakerAt[1]})`}
              >
                <rect
                  x={-58}
                  y={-12}
                  width={116}
                  height={24}
                  rx={12}
                  fill="rgb(var(--bg))"
                  stroke={breakerColor}
                  strokeWidth={1.8}
                />
                <text
                  textAnchor="middle"
                  y={4}
                  className="font-mono"
                  fontSize={10.5}
                  fontWeight={700}
                  fill={breakerColor}
                >
                  breaker: {breaker}
                </text>
              </motion.g>
            )}
          </AnimatePresence>

          {/* nodes */}
          <AnimatePresence>
            {(Object.keys(E.nodes) as NodeId[]).map((id) => {
              const n = E.nodes[id]!;
              const [x, y] = pos(n);
              const active =
                flights.length > 0 &&
                Object.entries(hot).some(
                  ([k, v]) => v > 0 && k.split("-").includes(id),
                );
              const down = id === "recs" && !recsUp;
              const lg = logo(n.logo);
              return (
                <motion.g
                  key={id}
                  initial={{ opacity: 0, x, y, scale: 0.85 }}
                  animate={{ opacity: 1, x, y, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                >
                  <rect
                    x={-NW / 2}
                    y={-NH / 2}
                    width={NW}
                    height={NH}
                    rx={11}
                    fill="rgb(var(--surface))"
                    stroke={
                      down ? BAD : active ? WEB : "rgb(var(--line) / 0.35)"
                    }
                    strokeWidth={active || down ? 2 : 1.2}
                    strokeDasharray={down ? "5 4" : undefined}
                    style={{ transition: "stroke .25s" }}
                  />
                  {id === "llm" ? (
                    <Sparkles
                      x={-NW / 2 + 11}
                      y={-9}
                      width={18}
                      height={18}
                      color={AI}
                    />
                  ) : (
                    lg && (
                      <g
                        transform={`translate(${-NW / 2 + 11} -9) scale(0.75)`}
                      >
                        <path d={lg.path} fill={lg.color} />
                      </g>
                    )
                  )}
                  <text
                    x={12}
                    y={-3}
                    textAnchor="middle"
                    fontSize={13.5}
                    fontWeight={600}
                    fill="rgb(var(--fg))"
                  >
                    {n.label}
                  </text>
                  <text
                    x={12}
                    y={13}
                    textAnchor="middle"
                    className="font-mono"
                    fontSize={10.5}
                    fill={down ? BAD : "rgb(var(--muted))"}
                  >
                    {down ? "not responding" : n.sub}
                  </text>
                </motion.g>
              );
            })}
          </AnimatePresence>

          {/* welcome email */}
          <AnimatePresence>
            {mail > 0 && E.nodes.crm && (
              <motion.text
                key={mail}
                x={COL[4]}
                textAnchor="middle"
                className="font-mono"
                fontSize={11}
                fontWeight={700}
                fill="rgb(var(--ml))"
                initial={{ y: ROW[3] + 36, opacity: 0 }}
                animate={{ y: ROW[3] + 50, opacity: [0, 1, 1, 0] }}
                transition={{ duration: 2.2, times: [0, 0.15, 0.75, 1] }}
              >
                ✉ welcome email sent
              </motion.text>
            )}
          </AnimatePresence>

          {/* request packets */}
          {flights.map((f) => {
            const keys =
              f.outcome === "oneway"
                ? ["0%", "100%"]
                : f.outcome === "fail"
                  ? ["0%", "100%", "100%", "0%"]
                  : ["0%", "100%", "0%"];
            return (
              <motion.circle
                key={f.id}
                r={6}
                fill={f.color}
                stroke="rgb(var(--bg))"
                strokeWidth={2}
                style={{ offsetPath: `path('${f.d}')` } as React.CSSProperties}
                initial={{ offsetDistance: "0%" }}
                animate={{ offsetDistance: keys }}
                transition={{
                  duration: f.dur,
                  ease: "easeInOut",
                  times:
                    keys.length === 4
                      ? [0, 0.35, 0.75, 1]
                      : keys.length === 3
                        ? [0, 0.5, 1]
                        : [0, 1],
                }}
              />
            );
          })}
        </svg>
      </div>

      {/* ---------- waterfall + platform ---------- */}
      <div className="grid gap-x-6 gap-y-4 px-4 pb-4 pt-2 sm:px-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="min-w-0">
          <div className="flex items-center justify-between">
            <p className="eyebrow">Requests</p>
            <span className="font-mono text-[11px] text-muted">
              {auto ? "auto-tour · click anything to take over" : "manual"}
            </span>
          </div>
          <ul className="mt-2 grid h-[118px] grid-cols-[minmax(0,1fr)] grid-rows-3 gap-1.5 overflow-hidden">
            {log.map((e) => (
              <motion.li
                key={e.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.25 }}
                className="flex h-[36px] items-center gap-3 rounded-lg border hairline bg-bg/70 px-3 font-mono text-xs"
              >
                <span className="w-9 shrink-0 font-semibold text-fg">
                  {e.method}
                </span>
                <span className="w-[13.5rem] shrink-0 truncate text-fg">
                  {e.url}
                </span>
                <span className="min-w-0 flex-1 truncate text-muted">
                  {e.note}
                </span>
                <span
                  className="shrink-0 rounded px-1.5 py-0.5 font-semibold"
                  style={{
                    color: e.status < 400 ? WEB : BAD,
                    background:
                      e.status < 400
                        ? "rgb(var(--web) / 0.12)"
                        : "rgb(var(--systems) / 0.14)",
                  }}
                >
                  {e.status}
                </span>
                <span className="w-11 shrink-0 text-right text-fg">{e.ms}</span>
              </motion.li>
            ))}
            {log.length === 0 && (
              <li className="self-center font-mono text-xs text-muted">
                Send a request to trace it…
              </li>
            )}
          </ul>
        </div>
        <div className="min-w-0">
          <p className="eyebrow">Platform</p>
          <dl className="mt-2 grid gap-1.5 rounded-lg border hairline p-3 font-mono text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">runs on</dt>
              <dd className="text-right text-fg">{E.runsOn}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">provisioned by</dt>
              <dd className="text-fg">{E.iac}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-muted">circuit breaker</dt>
              <dd
                className="font-semibold"
                style={{ color: breakerOn ? breakerColor : undefined }}
              >
                {breakerOn ? (
                  breaker
                ) : (
                  <span className="font-normal text-muted">from A3</span>
                )}
              </dd>
            </div>
            <div className="h-1 overflow-hidden rounded-full bg-fg/10">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${breaker === "open" ? (1 - cooldown) * 100 : 0}%`,
                  background: BAD,
                }}
              />
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
