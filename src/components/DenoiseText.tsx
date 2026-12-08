import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";

/*
 * Text that resolves out of noise in a few discrete steps, the way a few-step
 * diffusion sampler does: every step, a slice of the characters lock in to their
 * true value and the rest are re-sampled as noise.
 *
 * Layout never moves: each glyph's slot is measured at its final width before any
 * noise is shown, and the plain text is put back once it has resolved. Screen
 * readers only ever get the real text.
 */

const NOISE_UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ#%&@$";
const NOISE_LOWER = "abcdefghijkmnopqrstuvwxyz#%&*+=?";

const pick = (pool: string) => pool[Math.floor(Math.random() * pool.length)];
const noiseFor = (ch: string) =>
  ch === ch.toUpperCase() && ch !== ch.toLowerCase()
    ? pick(NOISE_UPPER)
    : pick(NOISE_LOWER);

type Glyph = { ch: string; noisy: boolean };

/** Group glyphs into words and single spaces, remembering each group's start index. */
function words(glyphs: Glyph[]) {
  const out: { start: number; items: Glyph[] }[] = [];
  glyphs.forEach((g, i) => {
    const space = g.ch === " " && !g.noisy;
    const prev = out[out.length - 1];
    const prevSpace = prev && prev.items[0].ch === " " && !prev.items[0].noisy;
    if (!prev || space || prevSpace) out.push({ start: i, items: [g] });
    else prev.items.push(g);
  });
  return out;
}

export function DenoiseText({
  text,
  steps = 8,
  stepMs = 70,
  delay = 250,
  className,
}: {
  text: string;
  steps?: number;
  stepMs?: number;
  delay?: number;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  // null = plain text (before measuring, and after resolving)
  const [glyphs, setGlyphs] = useState<Glyph[] | null>(null);
  const [widths, setWidths] = useState<number[] | null>(null);

  // 1. split into measured slots, showing the real characters
  useLayoutEffect(() => {
    if (reduced) return;
    setGlyphs([...text].map((ch) => ({ ch, noisy: false })));
  }, [text, reduced]);

  // 2. record each slot's final width, then start the noise
  useLayoutEffect(() => {
    if (!glyphs || widths || !ref.current) return;
    const w: number[] = [];
    ref.current
      .querySelectorAll<HTMLSpanElement>("[data-g]")
      .forEach(
        (el) => (w[Number(el.dataset.g)] = el.getBoundingClientRect().width),
      );
    setWidths(w);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glyphs]);

  // 3. denoise: reveal characters in a fixed random order over `steps` steps
  useEffect(() => {
    if (!widths) return;
    const chars = [...text];
    const order = chars
      .map((_, i) => i)
      .filter((i) => chars[i] !== " ")
      .sort(() => Math.random() - 0.5);
    const frame = (k: number) => {
      const clean = new Set(
        order.slice(0, Math.round((order.length * k) / steps)),
      );
      setGlyphs(
        chars.map((ch, i) =>
          ch === " " || clean.has(i)
            ? { ch, noisy: false }
            : { ch: noiseFor(ch), noisy: true },
        ),
      );
    };
    frame(0);
    let k = 0;
    let interval = 0;
    const start = window.setTimeout(() => {
      interval = window.setInterval(() => {
        k++;
        if (k >= steps) {
          clearInterval(interval);
          setGlyphs(null); // back to plain text, kerning and all
          return;
        }
        frame(k);
      }, stepMs);
    }, delay);
    return () => {
      clearTimeout(start);
      clearInterval(interval);
    };
  }, [widths, text, steps, stepMs, delay]);

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {glyphs
          ? words(glyphs).map(({ start, items }) =>
              items.length === 1 && items[0].ch === " " ? (
                " "
              ) : (
                // keep each word on one line; glyph slots alone would break anywhere
                <span key={start} className="whitespace-nowrap">
                  {items.map((g, j) => (
                    <span
                      key={j}
                      data-g={start + j}
                      className="inline-block text-center"
                      style={{
                        width: widths?.[start + j],
                        opacity: g.noisy ? 0.38 : 1,
                        transition: "opacity 120ms linear",
                      }}
                    >
                      {g.ch}
                    </span>
                  ))}
                </span>
              ),
            )
          : text}
      </span>
    </span>
  );
}
