/**
 * Downloads the ffmpeg.wasm core (about 32 MB) once, reports real byte progress, and keeps
 * it in the Cache API plus in-memory blobs so later exports start the renderer without
 * another network round trip. Never fakes progress: percentages come from bytes received.
 *
 * Two cores exist: "mt" (multi-threaded, about 3x faster, needs SharedArrayBuffer, i.e. a
 * cross-origin isolated page) and "st" (single-threaded, works everywhere).
 */

export type CoreVariant = "mt" | "st";

interface VariantConfig {
  js: string;
  wasm: string;
  worker?: string;
  /** Used only to scale progress when the server omits Content-Length. */
  fallbackWasmBytes: number;
}

const VARIANTS: Record<CoreVariant, VariantConfig> = {
  st: {
    js: "/ffmpeg/ffmpeg-core.js",
    wasm: "/ffmpeg/ffmpeg-core.wasm",
    fallbackWasmBytes: 32_232_419,
  },
  mt: {
    js: "/ffmpeg-mt/ffmpeg-core.js",
    wasm: "/ffmpeg-mt/ffmpeg-core.wasm",
    worker: "/ffmpeg-mt/ffmpeg-core.worker.js",
    fallbackWasmBytes: 32_718_323,
  },
};

// Keyed on the pinned @ffmpeg/core and @ffmpeg/core-mt versions (package.json): bump together
// so a core upgrade never serves a stale cached wasm.
const CACHE_NAME = "video-studio-ffmpeg-core-0.12.10";

export interface FfmpegCoreUrls {
  variant: CoreVariant;
  coreURL: string;
  wasmURL: string;
  workerURL?: string;
}

export type CoreProgressListener = (percent: number) => void;

interface CoreState {
  promise: Promise<FfmpegCoreUrls>;
  listeners: Set<CoreProgressListener>;
  percent: number;
}

const states = new Map<CoreVariant, CoreState>();

/** True when this page can run the multi-threaded core. */
export function canUseMultiThreadedCore(): boolean {
  return (
    typeof SharedArrayBuffer !== "undefined" &&
    typeof crossOriginIsolated !== "undefined" &&
    crossOriginIsolated
  );
}

export function preferredCoreVariant(): CoreVariant {
  return canUseMultiThreadedCore() ? "mt" : "st";
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === "undefined" ? null : await caches.open(CACHE_NAME);
  } catch {
    return null;
  }
}

async function readWithProgress(
  response: Response,
  fallbackTotal: number,
  onBytes: (received: number, total: number) => void,
): Promise<Blob> {
  const headerTotal = Number(response.headers.get("content-length"));
  const total = Number.isFinite(headerTotal) && headerTotal > 0 ? headerTotal : fallbackTotal;
  if (!response.body) {
    const blob = await response.blob();
    onBytes(blob.size, blob.size);
    return blob;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value as Uint8Array<ArrayBuffer>);
    received += value.byteLength;
    onBytes(received, total);
  }
  return new Blob(chunks);
}

async function fetchAsset(
  cache: Cache | null,
  url: string,
  progress?: { fallbackTotal: number; onBytes: (received: number, total: number) => void },
): Promise<Blob> {
  const cached = await cache?.match(url).catch(() => undefined);
  if (cached) {
    const blob = await cached.blob();
    progress?.onBytes(blob.size, blob.size);
    return blob;
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not download ${url.split("/").pop()} (HTTP ${response.status}).`);
  }
  const headers = response.headers;
  const blob = progress
    ? await readWithProgress(response, progress.fallbackTotal, progress.onBytes)
    : await response.blob();
  if (cache) {
    void cache.put(url, new Response(blob, { headers })).catch(() => undefined);
  }
  return blob;
}

function blobUrl(blob: Blob, type: string): string {
  return URL.createObjectURL(new Blob([blob], { type }));
}

/**
 * Starts (or joins) the download of one core. Safe to call repeatedly: the first call
 * fetches, later calls share the same promise and immediately receive the current percent.
 * Failed downloads are not memoised, so the next call retries.
 */
export function loadFfmpegCore(
  variant: CoreVariant,
  onProgress?: CoreProgressListener,
): Promise<FfmpegCoreUrls> {
  let state = states.get(variant);
  if (!state) {
    const config = VARIANTS[variant];
    const origin = window.location.origin;
    const listeners = new Set<CoreProgressListener>();
    const current: CoreState = {
      listeners,
      percent: 0,
      promise: Promise.resolve({ variant, coreURL: "", wasmURL: "" }),
    };
    const emit = (percent: number) => {
      current.percent = Math.max(current.percent, Math.min(100, percent));
      for (const listener of listeners) listener(current.percent);
    };
    current.promise = (async () => {
      const cache = await openCache();
      const [coreBlob, wasmBlob, workerBlob] = await Promise.all([
        fetchAsset(cache, `${origin}${config.js}`),
        fetchAsset(cache, `${origin}${config.wasm}`, {
          fallbackTotal: config.fallbackWasmBytes,
          onBytes: (received, total) => emit((received / total) * 100),
        }),
        config.worker ? fetchAsset(cache, `${origin}${config.worker}`) : Promise.resolve(null),
      ]);
      emit(100);
      return {
        variant,
        coreURL: blobUrl(coreBlob, "text/javascript"),
        wasmURL: blobUrl(wasmBlob, "application/wasm"),
        workerURL: workerBlob ? blobUrl(workerBlob, "text/javascript") : undefined,
      };
    })();
    current.promise.catch(() => {
      if (states.get(variant) === current) states.delete(variant);
    });
    states.set(variant, current);
    state = current;
  }
  const active = state;
  if (onProgress) {
    active.listeners.add(onProgress);
    onProgress(active.percent);
    const detach = () => void active.listeners.delete(onProgress);
    active.promise.then(detach, detach);
  }
  return active.promise;
}

/** Test hook: forget any memoised download. */
export function resetFfmpegCoreLoader(): void {
  states.clear();
}
