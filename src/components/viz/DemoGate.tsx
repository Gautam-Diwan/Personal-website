import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { ease } from "../../lib/motion";

/**
 * A face plate in front of a demo: a hook question, a line of context, and one
 * button that starts the demo (which mounts, and starts animating, only then).
 * Same shape as the recommender's Netflix card.
 */
export function DemoGate({
  icon,
  color,
  stat,
  title,
  body,
  cta,
  meta,
  children,
}: {
  icon: React.ReactNode;
  /** CSS variable name holding the accent, e.g. "--systems" */
  color: string;
  /** a short teaser figure shown above the hook */
  stat?: React.ReactNode;
  title: React.ReactNode;
  body: React.ReactNode;
  cta: string;
  meta: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const reduced = useReducedMotion();
  const accent = (a = 1) => `rgb(var(${color}) / ${a})`;

  return (
    <AnimatePresence mode="wait" initial={false}>
      {!open ? (
        <motion.div
          key="ask"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8, transition: { duration: 0.2 } }}
          transition={{ duration: 0.4, ease }}
          className="card mx-auto flex max-w-3xl flex-col items-center gap-6 px-6 py-10 text-center sm:px-10"
        >
          <motion.div
            animate={reduced ? undefined : { y: [0, -6, 0] }}
            transition={{ repeat: Infinity, duration: 2.4, ease: "easeInOut" }}
            className="grid h-16 w-16 place-items-center rounded-2xl"
            style={{
              background: "rgb(var(--bg))",
              color: accent(),
              boxShadow: `0 12px 40px -8px ${accent(0.55)}`,
            }}
          >
            {icon}
          </motion.div>
          <div>
            {stat && (
              <p
                className="mb-3 font-mono text-xs font-semibold uppercase tracking-wider"
                style={{ color: accent() }}
              >
                {stat}
              </p>
            )}
            <p className="text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
              {title}
            </p>
            <p className="mx-auto mt-3 max-w-xl text-base leading-relaxed text-muted">
              {body}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              onClick={() => setOpen(true)}
              className="group inline-flex items-center gap-2 rounded-full px-6 py-3 text-base font-semibold transition-transform hover:scale-[1.03]"
              style={{ background: accent(), color: "rgb(var(--bg))" }}
            >
              {cta}
              <ArrowRight
                size={17}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </button>
            <span className="text-sm text-muted">{meta}</span>
          </div>
        </motion.div>
      ) : (
        <motion.div
          key="open"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
