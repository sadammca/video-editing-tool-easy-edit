import { buildRenderPlan, type RenderPlan } from "@/lib/export/render-plan";
import { validateComposition } from "@/lib/composition/validation";
import type { MediaAvailability, MediaReference, MediaService } from "@/types";
import type {
  CompositionFormat,
  CompositionValidationIssue,
  ProjectComposition,
} from "@/types/composition";
import type {
  ExportCapabilities,
  ExportProgress,
  ExportRequest,
  ExportService,
} from "@/types/export";

export interface ExportPreflightResult {
  valid: boolean;
  errors: CompositionValidationIssue[];
  warnings: CompositionValidationIssue[];
  missingMediaIds: string[];
  durationMs: number;
  plan: RenderPlan | null;
}

/**
 * Deterministic MediaRenderingService contract consumed by the Export UI and
 * workflow orchestrator. Implementations map to Tauri/FFmpeg on desktop and
 * report unavailable cleanly in browser builds.
 */
export interface MediaRenderingService extends ExportService {
  getCapabilities(): Promise<ExportCapabilities>;
}

export function buildExportFilename(
  projectName: string,
  format: CompositionFormat,
): string {
  const base = projectName
    .trim()
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `${base || "video-studio-project"}.${format}`;
}

export function estimateRemainingSeconds(
  startedAtMs: number,
  nowMs: number,
  percent: number | null,
): number | null {
  if (percent === null || !Number.isFinite(percent) || percent <= 1 || percent >= 100) {
    return null;
  }
  const elapsedSec = Math.max(0.1, (nowMs - startedAtMs) / 1000);
  const remaining = (elapsedSec * (100 - percent)) / percent;
  return Number.isFinite(remaining) ? Math.max(0, Math.round(remaining)) : null;
}

function referencedMediaIds(composition: ProjectComposition): Set<string> {
  const ids = new Set<string>();
  if (composition.background.type !== "solid" && composition.background.mediaId) {
    ids.add(composition.background.mediaId);
  }
  for (const track of composition.tracks) {
    for (const clip of track.clips) {
      if ("mediaId" in clip && clip.mediaId) {
        ids.add(clip.mediaId);
      }
    }
  }
  return ids;
}

/**
 * Run the full Step 1-5 export preflight: validate project, referenced media,
 * live file availability, timeline duration, export configuration and compile the
 * deterministic FFmpeg render plan.
 */
export async function runExportPreflight(params: {
  composition: ProjectComposition;
  mediaItems: MediaReference[];
  mediaService?: MediaService | null;
  outputPath: string;
  workspaceRoot?: string;
}): Promise<ExportPreflightResult> {
  const { composition, mediaItems, mediaService, outputPath, workspaceRoot } = params;
  const referenced = referencedMediaIds(composition);
  const liveAvailability = new Map<string, MediaAvailability>();

  if (mediaService) {
    const checks = await Promise.all(
      mediaItems
        .filter((item) => referenced.has(item.id))
        .map(async (item) => [item.id, await mediaService.checkAvailability(item)] as const),
    );
    for (const [id, status] of checks) {
      liveAvailability.set(id, status);
    }
  }

  const effectiveMedia = mediaItems.map((item) => {
    const status = liveAvailability.get(item.id);
    return status ? { ...item, availability: status } : item;
  });

  const validation = validateComposition(composition, effectiveMedia);
  const missingMediaIds = effectiveMedia
    .filter((item) => referenced.has(item.id) && item.availability === "missing")
    .map((item) => item.id);

  let plan: RenderPlan | null = null;
  const errors = [...validation.errors];
  if (validation.valid) {
    try {
      plan = buildRenderPlan({
        composition,
        mediaItems: effectiveMedia,
        outputPath,
        workspaceRoot,
      });
    } catch (cause) {
      errors.push({
        code: "render-plan-error",
        message: cause instanceof Error ? cause.message : "Unable to build render plan.",
      });
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings: validation.warnings,
    missingMediaIds,
    durationMs: validation.durationMs,
    plan,
  };
}

export async function startExportWorkflow(params: {
  exports: ExportService;
  request: ExportRequest;
  onProgress: (progress: ExportProgress) => void;
}): Promise<{ jobId: string; stopPolling: () => void }> {
  const { exports, request, onProgress } = params;
  const handle = await exports.start(request);
  const startedAt = Date.now();
  let stopped = false;

  const timer = exports.getProgress
    ? window.setInterval(async () => {
        if (stopped) return;
        try {
          const next = await exports.getProgress?.(handle.jobId);
          if (!next || stopped) return;
          const etaSeconds =
            next.etaSeconds !== undefined
              ? next.etaSeconds
              : estimateRemainingSeconds(startedAt, Date.now(), next.percent);
          onProgress({ ...next, etaSeconds });
          if (next.completed || next.failed) {
            stopped = true;
            if (timer !== null) {
              window.clearInterval(timer);
            }
          }
        } catch (cause) {
          if (stopped) return;
          stopped = true;
          if (timer !== null) {
            window.clearInterval(timer);
          }
          onProgress({
            jobId: handle.jobId,
            stage: "Failed",
            percent: null,
            failed: true,
            error:
              cause instanceof Error
                ? cause.message
                : "Lost connection to export job.",
          });
        }
      }, 400)
    : null;

  return {
    jobId: handle.jobId,
    stopPolling: () => {
      stopped = true;
      if (timer !== null) {
        window.clearInterval(timer);
      }
    },
  };
}
