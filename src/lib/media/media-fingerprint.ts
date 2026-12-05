const FNV_OFFSET = 0x811c9dc5;

function fnv1a(bytes: Uint8Array): string {
  let hash = FNV_OFFSET;
  for (const byte of bytes) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Stable-enough fingerprint for duplicate detection. It combines file identity
 * metadata with a hash of the leading bytes; it is not a full content hash and
 * is documented as such.
 */
export async function fingerprintMedia(
  header: Uint8Array,
  identity: { name: string; sizeBytes: number; lastModifiedMs: number },
): Promise<string> {
  const prefix = new TextEncoder().encode(
    `${identity.name}\u0000${identity.sizeBytes}\u0000${identity.lastModifiedMs}\u0000`,
  );
  const payload = new Uint8Array(prefix.length + header.length);
  payload.set(prefix, 0);
  payload.set(header, prefix.length);

  const subtle = globalThis.crypto?.subtle;
  if (subtle && typeof subtle.digest === "function") {
    try {
      const digest = await subtle.digest("SHA-256", payload);
      return `sha256:${toHex(digest)}`;
    } catch {
      // Fall through to the deterministic hash below.
    }
  }
  return `fnv1a:${fnv1a(payload)}`;
}

export function findDuplicateByFingerprint<T extends { fingerprint: string }>(
  items: T[],
  fingerprint: string,
): T | undefined {
  return items.find((item) => item.fingerprint === fingerprint);
}
