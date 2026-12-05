/**
 * Generate a stable-enough unique id for session UI state.
 * Uses crypto.randomUUID when available, with a deterministic fallback.
 */
export function createId(prefix = "id"): string {
  const cryptoRef = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (cryptoRef && typeof cryptoRef.randomUUID === "function") {
    return `${prefix}_${cryptoRef.randomUUID()}`;
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}
