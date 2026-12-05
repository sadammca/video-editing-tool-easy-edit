import { MEDIA_ACCEPT_ATTRIBUTE } from "@/lib/media/media-validation-service";
import { createId } from "@/lib/utilities/id";
import { joinWorkspacePath } from "@/lib/utilities/path";
import type {
  MediaAvailability,
  MediaCapabilities,
  MediaCopyOptions,
  MediaKind,
  MediaPickerOptions,
  MediaProbeOptions,
  MediaProbeResult,
  MediaReference,
  MediaService,
  MediaSource,
  ThumbnailOptions,
} from "@/types";

import { browserRuntime } from "./browser-runtime";
import { probeBrowserMedia } from "./browser-media-probe";
import { generateBrowserThumbnail } from "./browser-thumbnail";

const SOURCE_TOKENS = new Map<string, File>();

function toSource(file: File): MediaSource {
  return {
    token: createId("src"),
    name: file.name,
    mimeType: file.type || "application/octet-stream",
    sizeBytes: file.size,
    lastModifiedMs: file.lastModified,
  };
}

function sourceFile(source: MediaSource): File {
  const file = SOURCE_TOKENS.get(source.token);
  if (!file) {
    throw new Error(
      "The selected file is no longer available for this session. Select it again.",
    );
  }
  return file;
}

function acceptForKinds(kinds: MediaKind[] | undefined): string {
  if (!kinds?.length) {
    return MEDIA_ACCEPT_ATTRIBUTE;
  }
  return kinds
    .flatMap((kind) =>
      kind === "image"
        ? [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"]
        : kind === "video"
          ? [".mp4", ".mov", ".webm", ".mkv", ".avi", ".m4v"]
          : [".mp3", ".wav", ".aac", ".m4a", ".ogg", ".flac"],
    )
    .join(",");
}

function pickBrowserFiles(options: MediaPickerOptions): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = options.multiple;
    input.accept = acceptForKinds(options.kinds);
    input.style.display = "none";
    document.body.appendChild(input);
    let settled = false;
    const finish = (files: File[]) => {
      if (settled) {
        return;
      }
      settled = true;
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () => finish(Array.from(input.files ?? [])), {
      once: true,
    });
    input.addEventListener("cancel", () => finish([]), { once: true });
    input.click();
  });
}

function referencePath(reference: MediaReference): string | null {
  if (reference.workspaceRoot && reference.relativePath) {
    return joinWorkspacePath(reference.workspaceRoot, reference.relativePath);
  }
  if (reference.relativePath?.startsWith("browser://")) {
    return reference.relativePath;
  }
  return reference.sourcePath.startsWith("browser://") ? reference.sourcePath : null;
}

/**
 * Browser media engine. Decoding and thumbnails use media elements/canvas;
 * metadata fields that browsers do not expose are returned as null.
 */
export class BrowserMediaService implements MediaService {
  getCapabilities(): MediaCapabilities {
    return {
      preview: true,
      trim: false,
      overlay: false,
      watermark: false,
      audio: false,
      export: false,
      metadata: true,
      thumbnails: true,
      nativePicker: typeof document !== "undefined",
      revealInFolder: false,
    };
  }

  isAvailable(): boolean {
    return browserRuntime.canUseOpfs();
  }

  async pickSources(options: MediaPickerOptions): Promise<MediaSource[]> {
    const files = await pickBrowserFiles(options);
    return this.registerFiles(files);
  }

  async registerFiles(files: File[]): Promise<MediaSource[]> {
    return files.map((file) => {
      const source = toSource(file);
      SOURCE_TOKENS.set(source.token, file);
      return source;
    });
  }

  async readHeader(source: MediaSource, length: number): Promise<Uint8Array> {
    const file = sourceFile(source);
    const slice = file.slice(0, Math.max(0, Math.min(length, file.size)));
    return new Uint8Array(await slice.arrayBuffer());
  }

  probe(source: MediaSource, options: MediaProbeOptions = {}): Promise<MediaProbeResult> {
    return probeBrowserMedia(sourceFile(source), options);
  }

  generateThumbnail(
    source: MediaSource,
    options: ThumbnailOptions = {},
  ): Promise<Uint8Array | null> {
    return generateBrowserThumbnail(sourceFile(source), options);
  }

  async copyToWorkspace(
    source: MediaSource,
    targetPath: string,
    options: MediaCopyOptions = {},
  ): Promise<void> {
    if (options.signal?.aborted) {
      throw new DOMException("Import was cancelled.", "AbortError");
    }
    await browserRuntime.writeData(targetPath, sourceFile(source));
    options.onProgress?.(100);
  }

  async createPreviewUrl(reference: MediaReference): Promise<string | null> {
    const path = referencePath(reference);
    if (!path) {
      return null;
    }
    try {
      return await browserRuntime.createObjectUrl(path);
    } catch {
      return null;
    }
  }

  releasePreviewUrl(url: string): void {
    if (url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }

  async checkAvailability(reference: MediaReference): Promise<MediaAvailability> {
    if (reference.sourceKind === "managed-copy") {
      const path = referencePath(reference);
      if (!path) {
        return "missing";
      }
      return (await browserRuntime.fileExists(path)) ? "available" : "missing";
    }
    return "unverified";
  }

  async revealInFolder(_reference: MediaReference): Promise<boolean> {
    return false;
  }
}
