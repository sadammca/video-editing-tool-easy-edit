import type { ExportProgress } from "@/types/export";

/**
 * Stable UI phases for the persistent Export modal.
 * Visibility of the modal is independent of these phases.
 */
export type ExportUiPhase =
  | "idle"
  | "validating"
  | "initializing"
  | "rendering"
  | "finalizing"
  | "ready"
  | "downloading"
  | "completed"
  | "error"
  | "cancelled";

export const ACTIVE_EXPORT_PHASES: ReadonlySet<ExportUiPhase> = new Set([
  "validating",
  "initializing",
  "rendering",
  "finalizing",
  "downloading",
]);

export function isExportBusy(phase: ExportUiPhase): boolean {
  return ACTIVE_EXPORT_PHASES.has(phase);
}

export function mapProgressToPhase(progress: ExportProgress | null): ExportUiPhase | null {
  if (!progress) return null;
  if (progress.failed) {
    const cancelled =
      /cancel/i.test(progress.stage) || /cancel/i.test(progress.error ?? "");
    return cancelled ? "cancelled" : "error";
  }
  if (progress.completed) {
    return progress.downloadUrl ? "ready" : "completed";
  }
  const stage = progress.stage.toLowerCase();
  if (stage.includes("load") || stage.includes("prepar") || stage.includes("init")) {
    return "initializing";
  }
  if (stage.includes("final") || stage.includes("output") || stage.includes("writ")) {
    return "finalizing";
  }
  return "rendering";
}

/** Human-readable status copy aligned with the cinematic export experience. */
export function renderingStatusMessage(phase: ExportUiPhase, stage?: string | null): string {
  if (stage && stage.trim()) {
    const normalized = stage.trim();
    const known: Record<string, string> = {
      "Loading renderer": "Initializing encoder...",
      "Preparing media": "Loading media...",
      Rendering: "Rendering video...",
      Finalizing: "Finalizing video...",
      Done: "Preparing output file...",
      Failed: "Export failed",
      Cancelled: "Export cancelled",
    };
    if (known[normalized]) return known[normalized];
  }
  switch (phase) {
    case "validating":
      return "Preparing project...";
    case "initializing":
      return "Initializing encoder...";
    case "rendering":
      return "Rendering video...";
    case "finalizing":
      return "Finalizing video...";
    case "ready":
    case "downloading":
      return "Preparing output file...";
    case "completed":
      return "Export completed successfully";
    case "error":
      return "Export failed";
    case "cancelled":
      return "Export cancelled";
    default:
      return "Ready to export";
  }
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return "Not available";
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return m > 0 ? `${m}m ${s.toString().padStart(2, "0")}s` : `${s}s`;
}

/**
 * Rough output size estimate from resolution, duration and quality tier.
 * Returned as bytes; null when inputs are unusable.
 */
export function estimateOutputBytes(params: {
  width: number;
  height: number;
  durationMs: number;
  frameRate: number;
  quality: "low" | "medium" | "high" | "custom";
  bitrateKbps?: number | null;
}): number | null {
  const { width, height, durationMs, frameRate, quality, bitrateKbps } = params;
  if (width <= 0 || height <= 0 || durationMs <= 0 || frameRate <= 0) return null;
  const megapixels = (width * height) / 1_000_000;
  const qualityFactor =
    quality === "low" ? 0.55 : quality === "medium" ? 0.85 : quality === "high" ? 1.25 : 1;
  const estimatedKbps =
    quality === "custom" && bitrateKbps && bitrateKbps >= 100
      ? bitrateKbps
      : Math.max(800, Math.round(megapixels * frameRate * 18 * qualityFactor));
  const seconds = durationMs / 1000;
  // Video + modest AAC audio overhead.
  return Math.round(((estimatedKbps + 160) * 1000 * seconds) / 8);
}
