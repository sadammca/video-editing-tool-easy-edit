import { buildVideoWatermarkRenderPlan } from "@/lib/export/render-plan";
import { mediaKindFromExtension } from "@/lib/media/media-validation-service";
import { createId } from "@/lib/utilities/id";
import { extensionOf, fileNameFromPath } from "@/lib/utilities/path";
import type { MediaReference } from "@/types";
import type { ExportService } from "@/types/export";
import type {
  BatchWatermarkFileItem,
  BatchWatermarkJobConfig,
  BatchWatermarkSummary,
} from "@/types/watermark";

export function buildBatchOutputPath(
  outputDirectory: string,
  inputName: string,
  format: BatchWatermarkJobConfig["format"],
): string {
  const cleanDir = outputDirectory.replace(/\/+$/, "");
  const rawBase = fileNameFromPath(inputName).replace(/\.[^.]+$/, "");
  const safeBase = rawBase.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-") || "video";
  return `${cleanDir}/${safeBase}-watermarked.${format}`;
}

export function createBatchItemsFromFiles(files: File[]): BatchWatermarkFileItem[] {
  return files.map((file) => {
    const ext = extensionOf(file.name);
    const kind = mediaKindFromExtension(ext);
    const valid = kind === "video" && file.size > 0;
    return {
      id: createId("batch-file"),
      name: file.name,
      sourcePath: file.name,
      sizeBytes: file.size,
      status: valid ? "queued" : "failed",
      percent: valid ? 0 : null,
      outputPath: null,
      error: valid
        ? null
        : file.size <= 0
          ? "File is empty."
          : `".${ext || "unknown"}" is not a supported video format.`,
    };
  });
}

export async function runBatchWatermarkJob(params: {
  items: BatchWatermarkFileItem[];
  config: BatchWatermarkJobConfig;
  exports: ExportService;
  watermarkMedia?: MediaReference | null;
  workspaceRoot?: string;
  signal?: AbortSignal;
  onItemUpdate: (item: BatchWatermarkFileItem) => void;
}): Promise<BatchWatermarkSummary> {
  const {
    items,
    config,
    exports,
    watermarkMedia,
    workspaceRoot,
    signal,
    onItemUpdate,
  } = params;

  let completed = 0;
  let failed = 0;
  let cancelled = 0;

  for (const item of items) {
    if (item.status === "failed") {
      failed += 1;
      continue;
    }

    if (signal?.aborted) {
      const next: BatchWatermarkFileItem = {
        ...item,
        status: "cancelled",
        error: "Batch processing cancelled.",
      };
      onItemUpdate(next);
      cancelled += 1;
      continue;
    }

    if (!exports.isAvailable() || exports.compositionOnly) {
      const next: BatchWatermarkFileItem = {
        ...item,
        status: "failed",
        error: "Native FFmpeg renderer is unavailable in this environment.",
      };
      onItemUpdate(next);
      failed += 1;
      continue;
    }

    const outputPath = buildBatchOutputPath(
      config.outputDirectory,
      item.name,
      config.format,
    );

    const validatingItem: BatchWatermarkFileItem = {
      ...item,
      status: "validating",
      percent: 0,
      outputPath,
      error: null,
    };
    onItemUpdate(validatingItem);

    try {
      // Compile deterministic plan (validates path & preset inputs) before dispatching.
      const renderPlan = buildVideoWatermarkRenderPlan({
        sourceVideoPath: item.sourcePath,
        outputPath,
        width: 1920,
        height: 1080,
        frameRate: 30,
        durationMs: config.preset.defaultDurationMs,
        preset: config.preset,
        watermarkMedia,
        workspaceRoot,
        format: config.format,
      });

      const handle = await exports.start({
        projectId: `batch-${item.id}`,
        format: config.format,
        destination: outputPath,
        workspaceRoot,
        renderPlan,
      });

      onItemUpdate({ ...validatingItem, status: "rendering", percent: 5 });

      const outcome = await pollBatchItem(
        exports,
        handle.jobId,
        signal,
        (percent) => {
          onItemUpdate({
            ...validatingItem,
            status: "rendering",
            percent,
          });
        },
      );

      if (outcome.cancelled) {
        onItemUpdate({
          ...validatingItem,
          status: "cancelled",
          error: "Cancelled by user.",
        });
        cancelled += 1;
      } else if (outcome.failed) {
        onItemUpdate({
          ...validatingItem,
          status: "failed",
          error: outcome.error ?? "Rendering failed.",
        });
        failed += 1;
      } else {
        onItemUpdate({
          ...validatingItem,
          status: "completed",
          percent: 100,
          outputPath: outcome.outputPath ?? outputPath,
        });
        completed += 1;
      }
    } catch (cause) {
      onItemUpdate({
        ...validatingItem,
        status: "failed",
        error: cause instanceof Error ? cause.message : "Batch item failed.",
      });
      failed += 1;
    }
  }

  return {
    total: items.length,
    completed,
    failed,
    cancelled,
  };
}

async function pollBatchItem(
  exports: ExportService,
  jobId: string,
  signal: AbortSignal | undefined,
  onPercent: (percent: number | null) => void,
): Promise<{ cancelled: boolean; failed: boolean; error?: string | null; outputPath?: string | null }> {
  if (!exports.getProgress) {
    return { cancelled: false, failed: false };
  }
  while (true) {
    if (signal?.aborted) {
      await exports.cancel?.(jobId).catch(() => undefined);
      return { cancelled: true, failed: false };
    }
    const progress = await exports.getProgress(jobId);
    if (!progress) {
      return { cancelled: false, failed: false };
    }
    onPercent(progress.percent);
    if (progress.completed) {
      return { cancelled: false, failed: false, outputPath: progress.outputPath };
    }
    if (progress.failed) {
      return { cancelled: false, failed: true, error: progress.error };
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
