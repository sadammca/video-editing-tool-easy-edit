import type { MediaMetadata, MediaProbeOptions, MediaProbeResult } from "@/types";
import { mediaKindFromExtension } from "@/lib/media/media-validation-service";
import { extensionOf } from "@/lib/utilities/path";

const DEFAULT_TIMEOUT_MS = 20_000;

const EMPTY_METADATA: MediaMetadata = {
  width: null,
  height: null,
  aspectRatio: null,
  durationMs: null,
  frameRate: null,
  videoCodec: null,
  audioCodec: null,
  sampleRate: null,
  channels: null,
};

const BROWSER_WARNING =
  "Frame rate, codec and audio channel details are not exposed by browser media APIs.";

function abortError(): DOMException {
  return new DOMException("Media inspection was cancelled.", "AbortError");
}

function withTimeout<T>(
  timeoutMs: number,
  signal: AbortSignal | undefined,
  executor: (resolve: (value: T) => void, reject: (error: unknown) => void) => () => void,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    let cleanup = () => {};
    const finish = (callback: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      cleanup();
      callback();
    };
    const onAbort = () => finish(() => reject(abortError()));
    const timer = window.setTimeout(
      () => finish(() => reject(new Error("Timed out while inspecting the media file."))),
      timeoutMs,
    );
    signal?.addEventListener("abort", onAbort, { once: true });
    cleanup = executor(
      (value) => finish(() => resolve(value)),
      (error) => finish(() => reject(error)),
    );
  });
}

function aspectRatio(width: number | null, height: number | null): number | null {
  if (!width || !height || height === 0) {
    return null;
  }
  return width / height;
}

function readImageMetadata(
  file: File,
  url: string,
  options: MediaProbeOptions,
): Promise<MediaMetadata> {
  return withTimeout(
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    options.signal,
    (resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        const width = image.naturalWidth || null;
        const height = image.naturalHeight || null;
        resolve({
          ...EMPTY_METADATA,
          width,
          height,
          aspectRatio: aspectRatio(width, height),
        });
      };
      image.onerror = () => reject(new Error("The image could not be decoded."));
      image.src = url;
      return () => {
        image.onload = null;
        image.onerror = null;
        image.src = "";
        void file;
      };
    },
  );
}

function readAvMetadata(
  kind: "video" | "audio",
  file: File,
  url: string,
  options: MediaProbeOptions,
): Promise<MediaMetadata> {
  return withTimeout(
    options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    options.signal,
    (resolve, reject) => {
      const element = document.createElement(kind);
      element.preload = "metadata";
      element.muted = true;

      const cleanup = () => {
        element.onloadedmetadata = null;
        element.onerror = null;
        element.removeAttribute("src");
        element.load();
      };

      element.onloadedmetadata = () => {
        const durationMs =
          Number.isFinite(element.duration) && element.duration > 0
            ? Math.round(element.duration * 1000)
            : null;
        if (kind === "video") {
          const video = element as HTMLVideoElement;
          const width = video.videoWidth || null;
          const height = video.videoHeight || null;
          resolve({
            ...EMPTY_METADATA,
            width,
            height,
            aspectRatio: aspectRatio(width, height),
            durationMs,
          });
        } else {
          resolve({ ...EMPTY_METADATA, durationMs });
        }
      };
      element.onerror = () =>
        reject(new Error(`The ${kind} file could not be decoded by this browser.`));
      element.src = url;
      void file;
      return cleanup;
    },
  );
}

/** Probe browser-decodable media. Unavailable fields stay null, never faked. */
export async function probeBrowserMedia(
  file: File,
  options: MediaProbeOptions = {},
): Promise<MediaProbeResult> {
  const extension = extensionOf(file.name);
  const kind = mediaKindFromExtension(extension);
  if (!kind) {
    throw new Error(`Cannot inspect unsupported file "${file.name}".`);
  }

  const url = URL.createObjectURL(file);
  try {
    const metadata =
      kind === "image"
        ? await readImageMetadata(file, url, options)
        : await readAvMetadata(kind, file, url, options);
    return { metadata, warnings: [BROWSER_WARNING] };
  } finally {
    URL.revokeObjectURL(url);
  }
}
