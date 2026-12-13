import { useSyncExternalStore } from "react";

/** True if the browser can create a WebGL context at all. */
export function hasWebGL() {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Phones and tablets: touch-first, or a small screen. Used to budget GPU work. */
export const isLowPowerDevice = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768);

/*
 * Mobile GPUs only tolerate a few live WebGL contexts, and two full-size ones
 * (background particles + a 3D demo) is enough to get a context dropped or the
 * tab killed on mid-range Android. A demo that needs WebGL "claims" the GPU;
 * while any claim is held the background particle field unmounts, freeing its
 * context.
 */
let claims = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function claimGpu() {
  claims++;
  emit();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    claims--;
    emit();
  };
}

export function useGpuClaimed() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => claims > 0,
    () => false,
  );
}
