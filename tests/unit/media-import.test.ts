import { describe, expect, it } from "vitest";

import { importMediaSources } from "@/lib/media/media-import-service";
import { cleanupTrackedTempFiles, trackTempFile } from "@/lib/media/temp-file-service";
import { buildWorkspaceLayout } from "@/lib/workspace/workspace-layout";
import type {
  MediaAvailability,
  MediaCapabilities,
  MediaCopyOptions,
  MediaPickerOptions,
  MediaProbeOptions,
  MediaProbeResult,
  MediaReference,
  MediaService,
  MediaSource,
  ThumbnailOptions,
} from "@/types";

import { MemoryFileService } from "./helpers/memory-file-service";

const WORKSPACE_ROOT = "browser://test/VideoStudio";
const PNG_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
]);

class FakeMediaService implements MediaService {
  failedCopy = false;

  constructor(private readonly files: MemoryFileService) {}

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
      nativePicker: true,
      revealInFolder: false,
    };
  }

  isAvailable(): boolean {
    return true;
  }

  async pickSources(_options: MediaPickerOptions): Promise<MediaSource[]> {
    return [];
  }

  async registerFiles(_files: File[]): Promise<MediaSource[]> {
    return [];
  }

  async readHeader(_source: MediaSource, length: number): Promise<Uint8Array> {
    return PNG_BYTES.slice(0, length);
  }

  async probe(
    _source: MediaSource,
    _options?: MediaProbeOptions,
  ): Promise<MediaProbeResult> {
    return {
      metadata: {
        width: 1,
        height: 1,
        aspectRatio: 1,
        durationMs: null,
        frameRate: null,
        videoCodec: null,
        audioCodec: null,
        sampleRate: null,
        channels: null,
      },
      warnings: ["Browser metadata is limited."],
    };
  }

  async generateThumbnail(
    _source: MediaSource,
    _options?: ThumbnailOptions,
  ): Promise<Uint8Array | null> {
    return new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
  }

  async copyToWorkspace(
    _source: MediaSource,
    targetPath: string,
    _options?: MediaCopyOptions,
  ): Promise<void> {
    if (this.failedCopy) {
      throw new Error("Simulated copy failure.");
    }
    await this.files.writeBinaryFile(targetPath, PNG_BYTES);
  }

  async createPreviewUrl(_reference: MediaReference): Promise<string | null> {
    return null;
  }

  releasePreviewUrl(_url: string): void {}

  async checkAvailability(_reference: MediaReference): Promise<MediaAvailability> {
    return "available";
  }

  async revealInFolder(_reference: MediaReference): Promise<boolean> {
    return false;
  }
}

function source(name = "photo.png", sizeBytes = PNG_BYTES.byteLength): MediaSource {
  return {
    token: "source-1",
    name,
    mimeType: "image/png",
    sizeBytes,
    lastModifiedMs: 1,
  };
}

function context(files: MemoryFileService) {
  return {
    mediaService: new FakeMediaService(files),
    fileService: files,
    workspaceRoot: WORKSPACE_ROOT,
    projectId: "prj_test",
    existing: [] as MediaReference[],
  };
}

describe("media import pipeline", () => {
  it("imports to the managed folder, caches a thumbnail and returns a portable reference", async () => {
    const files = new MemoryFileService([WORKSPACE_ROOT]);
    const options = context(files);
    const outcome = await importMediaSources([source()], options);

    expect(outcome.failed).toHaveLength(0);
    expect(outcome.imported).toHaveLength(1);
    const imported = outcome.imported[0];
    expect(imported).toBeDefined();
    if (!imported) return;
    expect(imported.reference.relativePath).toMatch(/^Imports\/Images\/media_.+\.png$/);
    expect(imported.reference.availability).toBe("available");
    expect(await files.exists(imported.reference.relativePath ?? "")).toBe(false);
    expect(
      await files.exists(`${WORKSPACE_ROOT}/${imported.reference.relativePath}`),
    ).toBe(true);
    expect(imported.reference.thumbnailPath).not.toBeNull();
    if (imported.reference.thumbnailPath) {
      expect(await files.exists(imported.reference.thumbnailPath)).toBe(true);
    }
    expect(imported.warnings).toContain("Browser metadata is limited.");

    const layout = buildWorkspaceLayout(WORKSPACE_ROOT);
    expect(await files.listDirectory(layout.temporary)).toHaveLength(1);
  });

  it("skips duplicates by fingerprint", async () => {
    const files = new MemoryFileService([WORKSPACE_ROOT]);
    const options = context(files);
    const first = await importMediaSources([source()], options);
    const existing = first.imported.map((entry) => entry.reference);
    const second = await importMediaSources([source()], { ...options, existing });

    expect(second.imported).toHaveLength(0);
    expect(second.skipped).toHaveLength(1);
    expect(second.skipped[0]?.duplicateOf).toBe(existing[0]?.id);
  });

  it("rejects unsupported files before copying", async () => {
    const files = new MemoryFileService([WORKSPACE_ROOT]);
    const outcome = await importMediaSources([source("notes.txt")], context(files));
    expect(outcome.failed[0]?.issues[0]?.code).toBe("unsupported-extension");
    expect(files.files.size).toBe(0);
  });

  it("cleans only manifest-tracked temporary files", async () => {
    const files = new MemoryFileService([WORKSPACE_ROOT]);
    const layout = buildWorkspaceLayout(WORKSPACE_ROOT);
    const tracked = `${layout.temporary}/import-tracked.png`;
    const unknown = `${layout.temporary}/user-file.png`;
    await files.writeBinaryFile(tracked, PNG_BYTES);
    await files.writeBinaryFile(unknown, PNG_BYTES);
    await trackTempFile(files, layout, tracked);

    const result = await cleanupTrackedTempFiles(files, layout);
    expect(result.removed).toContain(tracked);
    expect(await files.exists(tracked)).toBe(false);
    expect(await files.exists(unknown)).toBe(true);
  });

  it("removes the tracked temp file when copying fails", async () => {
    const files = new MemoryFileService([WORKSPACE_ROOT]);
    const options = context(files);
    const media = options.mediaService as FakeMediaService;
    media.failedCopy = true;
    const outcome = await importMediaSources([source()], { ...options, mediaService: media });
    expect(outcome.failed).toHaveLength(1);

    const layout = buildWorkspaceLayout(WORKSPACE_ROOT);
    const tempEntries = (await files.listDirectory(layout.temporary)).filter((entry) =>
      entry.name.startsWith("import-"),
    );
    expect(tempEntries).toHaveLength(0);
  });
});
