import { motion } from "framer-motion";
import { type GroupId } from "../lib/groups";
import { ease } from "../lib/motion";
import { Heading } from "./ui";
import { ErrorBoundary } from "./ErrorBoundary";
import { DiffusionTerminal } from "./DiffusionTerminal";
import { QueryPlanViz } from "./viz/QueryPlanViz";
import { RecommenderGate } from "./viz/RecommenderGate";
import { RequestFlowViz } from "./viz/RequestFlowViz";
import { MinHashDedupViz } from "./viz/MinHashDedupViz";
import { GemmPipelineViz } from "./viz/GemmPipelineViz";
import { DemoGate } from "./viz/DemoGate";
import { TechLogo } from "./TechLogo";
import { Copy, ShoppingCart } from "lucide-react";

export type Showcase = {
  eyebrow: string;
  title: string;
  body: string;
  node: React.ReactNode;
  wide?: boolean;
};

/** The interactive demo for each domain, shown on its page and on /visualizations. */
export const SHOWCASES: Partial<Record<GroupId, Showcase>> = {
  systems: {
    eyebrow: "Under the hood",
    title: "From SQL to pages in memory.",
    body: "Run the query to watch the optimizer cost three plans and pick an index nested-loop join. Both sides are B+ tree index scans: one descent to the first September leaf, then a walk along the leaf chain, with a root-to-leaf probe into the customers index for every order. Every page the executor touches then goes through a 4-frame buffer pool managed by ARC, the replacement policy I built for BusTub. Hot customer pages earn a place in T2, revisited heap pages compete through T1, and the target p shifts each time a ghost list proves one side wrong.",
    node: <QueryPlanViz />,
    wide: true,
  },
  ml: {
    eyebrow: "Under the hood",
    title: "Matrix factorization, trained in front of you.",
    body: "A Manim-style walkthrough of collaborative filtering. Sparse ratings are factored into user and item embeddings in ℝ³, trained with SGD on the observed entries only, and each missing rating is predicted as the average rating plus a user·item dot product. The training is real and runs in your browser.",
    node: <RecommenderGate />,
    wide: true,
  },
  web: {
    eyebrow: "Under the hood",
    title: "From one app to CQRS, in four moves.",
    body: "The Cloud Bookstore I built across four assignments in CMU 17-647, replayed stage by stage: a FastAPI monolith on EC2, then services behind web and mobile BFFs, then Kubernetes with Kafka, a CRM mailer and a circuit breaker, and finally CQRS with a MongoDB read model synced from Aurora. New books get their summaries from an LLM on OpenRouter in the background. Take the recommendations service down and watch the breaker open, fail fast, and recover.",
    node: (
      <DemoGate
        color="--web"
        icon={<ShoppingCart size={28} />}
        stat="Black Friday, 9:02 a.m."
        title="The recommendations service just crashed. Does checkout crash with it?"
        body="In a well-built system, no. Follow live requests through a CQRS bookstore: reads and writes take separate paths, new customers ripple out through Kafka, and a circuit breaker trips, fails fast, and heals while the rest of the store keeps selling. Watch it grow there from a single app."
        cta="Pull the plug"
        meta="send requests · break things on purpose"
      >
        <RequestFlowViz />
      </DemoGate>
    ),
    wide: true,
  },
  ai: {
    eyebrow: "Try it",
    title: "Ask me something.",
    body: "This answer renders like a masked text diffusion model: every token starts as noise and is refined in parallel over denoising steps, instead of being written left to right one token at a time.",
    node: <DiffusionTerminal />,
  },
};

/** Further demos shown after a domain's main one, on /visualizations only. */
export const EXTRA_SHOWCASES: Partial<
  Record<GroupId, (Showcase & { id: string; label: string })[]>
> = {
  systems: [
    {
      id: "gemm",
      label: "GEMM",
      eyebrow: "Under the hood",
      title: "Ten steps to a busy tensor core.",
      body: "The FP16 GEMM I built for NVIDIA Blackwell in CMU 15-642, replayed as a timeline of one SM. Each step removes whatever the tensor core was waiting on: synchronous copies become TMA loads, one buffer becomes a 4-stage pipeline, warps split into producer, MMA, and writeback roles, and finally 2-CTA clusters and two MMA consumers double the math per byte. Raise the load latency and watch which pipelines hold up.",
      node: (
        <DemoGate
          color="--systems"
          icon={<TechLogo name="nvidia" size={30} />}
          stat="11% → 89%"
          title="Your GPU's fastest part spends most of its time waiting."
          body="Every token an LLM writes is mostly matrix multiplication. On an NVIDIA Blackwell, the tensor core finishes a tile in a blink, then sits idle until the next one arrives. Watch six tricks take it from 11% busy to 89%."
          cta="Feed the tensor core"
          meta="plays itself · ~2 min tour"
        >
          <GemmPipelineViz />
        </DemoGate>
      ),
      wide: true,
    },
  ],
  ml: [
    {
      id: "dedup",
      label: "Dedup",
      eyebrow: "Under the hood",
      title: "Deduplicating the web, one bucket at a time.",
      body: "The near-duplicate filter I ran over 5 million Common Crawl documents for CMU 10-805, shrunk to eight. Each document becomes a set of character shingles, then a MinHash signature. Banded LSH buckets likely duplicates without comparing every pair, and min-label propagation over the bucket graph keeps one document per cluster. It all recomputes in your browser, so edit a document and watch it join or leave a cluster.",
      node: (
        <DemoGate
          color="--ml"
          icon={<Copy size={28} />}
          stat="12,499,997,500,000 pairs"
          title="LLMs learn from the web. The web repeats itself."
          body="Common Crawl is full of copied articles, mirrored pages, and boilerplate, and training on them wastes compute and teaches models to memorize. Checking 5 million pages pairwise means 12.5 trillion comparisons. MinHash and LSH find the copies while skipping nearly all of them."
          cta="Hunt the duplicates"
          meta="8 documents · edit them and watch"
        >
          <MinHashDedupViz />
        </DemoGate>
      ),
      wide: true,
    },
  ],
};

/** Heading plus demo, laid out wide (stacked) or side by side. */
export function ShowcaseBlock({
  showcase,
  color,
  kicker = showcase.eyebrow,
  footer,
}: {
  showcase: Showcase;
  /** CSS variable holding the accent, e.g. "--systems" */
  color: string;
  kicker?: string;
  /** Extra content under the heading text, e.g. a link */
  footer?: React.ReactNode;
}) {
  const heading = (
    <div>
      <Heading kicker={kicker} color={color} lead={showcase.body}>
        {showcase.title}
      </Heading>
      {footer && <div className="-mt-4 mb-8 md:-mt-5 md:mb-10">{footer}</div>}
    </div>
  );
  const demo = (
    <motion.div
      className="min-w-0"
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.7, ease }}
    >
      <ErrorBoundary
        fallback={(reset) => (
          <div
            role="alert"
            className="card flex flex-col items-center gap-3 px-6 py-10 text-center"
          >
            <p className="text-lg font-bold text-fg">
              This demo hit a problem on this device.
            </p>
            <p className="text-sm text-muted">
              The rest of the page is unaffected.
            </p>
            <button onClick={reset} className="btn-ghost">
              Try again
            </button>
          </div>
        )}
      >
        {showcase.node}
      </ErrorBoundary>
    </motion.div>
  );
  return showcase.wide ? (
    <>
      {heading}
      {demo}
    </>
  ) : (
    <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      {heading}
      {demo}
    </div>
  );
}
