import { mediaKindFromExtension } from "@/lib/media/media-validation-service";
import { extensionOf } from "@/lib/utilities/path";
import type { ThumbnailOptions } from "@/types";

const DEFAULT_MAX_WIDTH = 320;
const DEFAULT_MAX_HEIGHT = 320;
const TIMEOUT_MS = 20_000;

function abortError(): DOMException {
  return new DOMException("Thumbnail generation was cancelled.", "AbortError");
}

async function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.82),
  );
  if (!blob) {
    throw new Error("The browser could not encode a thumbnail.");
  }
  return new Uint8Array(await blob.arrayBuffer());
}

function drawToCanvas(
  source: CanvasImageSource,
  width: number,
  height: number,
  options: ThumbnailOptions,
): HTMLCanvasElement {
  const maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
  const maxHeight = options.maxHeight ?? DEFAULT_MAX_HEIGHT;
  const scale = Math.min(maxWidth / width, maxHeight / height, 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("A 2D canvas context is required to generate thumbnails.");
  }
  context.fillStyle = "#000000";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function waitForImage(
  url: string,
  signal: AbortSignal | undefined,
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      callback();
    };
    const onAbort = () => finish(() => reject(abortError()));
    const timer = window.setTimeout(
      () => finish(() => reject(new Error("Timed out while decoding the image."))),
      TIMEOUT_MS,
    );
    signal?.addEventListener("abort", onAbort, { once: true });
    image.onload = () => finish(() => resolve(image));
    image.onerror = () => finish(() => reject(new Error("The image could not be decoded.")));
    image.src = url;
  });
}

function waitForVideoFrame(
  url: string,
  signal: AbortSignal | undefined,
): Promise<{ video: HTMLVideoElement; cleanup: () => void }> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    let settled = false;
    const cleanup = () => {
      video.onloadeddata = null;
      video.onerror = null;
      video.removeAttribute("src");
      video.load();
    };
    const finish = (callback: () => void, shouldCleanup: boolean) => {
      if (settled) {
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      if (shouldCleanup) {
        cleanup();
      }
      callback();
    };
    const onAbort = () => finish(() => reject(abortError()), true);
    const timer = window.setTimeout(
      () => finish(() => reject(new Error("Timed out while decoding the video.")), true),
      TIMEOUT_MS,
    );
    signal?.addEventListener("abort", onAbort, { once: true });
    video.onloadeddata = () => finish(() => resolve({ video, cleanup }), false);
    video.onerror = () =>
      finish(
        () => reject(new Error("The video could not be decoded by this browser.")),
        true,
      );
    video.src = url;
  });
}

/**
 * Generate a JPEG thumbnail using browser decoding. Audio returns null; the UI
 * shows a category placeholder instead of fabricating artwork.
 */
export async function generateBrowserThumbnail(
  file: File,
  options: ThumbnailOptions = {},
): Promise<Uint8Array | null> {
  const kind = mediaKindFromExtension(extensionOf(file.name));
  if (!kind || kind === "audio") {
    return null;
  }

  const url = URL.createObjectURL(file);
  try {
    if (kind === "image") {
      const image = await waitForImage(url, options.signal);
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      if (!width || !height) {
        return null;
      }
      return await canvasToJpeg(drawToCanvas(image, width, height, options));
    }

    const { video, cleanup } = await waitForVideoFrame(url, options.signal);
    try {
      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) {
        return null;
      }
      return await canvasToJpeg(drawToCanvas(video, width, height, options));
    } finally {
      cleanup();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
