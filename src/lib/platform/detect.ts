import type { PlatformKind } from "@/types/platform";

/**
 * Detect whether the app is running inside a Tauri webview.
 *
 * Safe during server rendering and module initialization: it never reads
 * `window` unless it exists.
 */
export function isTauriRuntime(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const candidate = window as unknown as Record<string, unknown>;
  return "__TAURI_INTERNALS__" in candidate || "__TAURI__" in candidate;
}

/** Resolve the runtime platform kind. */
export function detectPlatformKind(): PlatformKind {
  return isTauriRuntime() ? "desktop" : "browser";
}
