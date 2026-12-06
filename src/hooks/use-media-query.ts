"use client";

import { useSyncExternalStore } from "react";

function subscribe(query: string, onStoreChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const media = window.matchMedia(query);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getSnapshot(query: string): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia(query).matches;
}

/**
 * Subscribe to a CSS media query. Uses `useSyncExternalStore` so the first
 * client render matches the current viewport (no collapsed-then-expand flash).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onStoreChange) => subscribe(query, onStoreChange),
    () => getSnapshot(query),
    () => false,
  );
}

/** Tailwind `md` and up — side-by-side editor chrome. */
export function useIsDesktopEditor(): boolean {
  return useMediaQuery("(min-width: 768px)");
}

/** Tailwind `lg` and up — room for an expanded inspector by default. */
export function useIsWideEditor(): boolean {
  return useMediaQuery("(min-width: 1024px)");
}

/** Tailwind `xl` and up — inspector expanded by default. */
export function useIsXlEditor(): boolean {
  return useMediaQuery("(min-width: 1280px)");
}
