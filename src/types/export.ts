import type { RenderPlan } from "@/lib/export/render-plan";
import type { MediaReference } from "./media";
import type { ProjectComposition } from "./composition";
import type { JobHandle } from "./media";

export type ExportFormat = "mp4" | "webm" | "mov";

export interface ExportRequest {
  projectId: string;
  format: ExportFormat;
  /** Destination path chosen by the user; desktop-only. */
  destination?: string;
  /** Workspace root so the desktop renderer can resolve workspace-relative media paths. */
  workspaceRoot?: string;
  /** Media references used by the composition. */
  mediaItems?: MediaReference[];
  /** Frozen composition snapshot used by the renderer. */
  composition?: ProjectComposition;
  /** Pre-compiled render plan (used by batch watermark processing). */
  renderPlan?: RenderPlan;
}

export interface ExportProgress {
  jobId: string;
  stage: string;
  /** Real progress only; null when the encoder cannot report it reliably. */
  percent: number | null;
  /** Estimated remaining time in seconds when reliably computable from encoding speed. */
  etaSeconds?: number | null;
  outputFilename?: string | null;
  outputPath?: string | null;
  /** Object URL for downloading the rendered file (browser renderer only). */
  downloadUrl?: string | null;
  completed?: boolean;
  failed?: boolean;
  error?: string | null;
  message?: string;
}

export interface ExportCapabilities {
  available: boolean;
  ffmpegInstalled: boolean;
  ffprobeInstalled: boolean;
  supportedFormats: ExportFormat[];
  reason?: string;
}

export interface ExportService {
  /** True when only full compositions render (no precompiled `renderPlan`, e.g. batch watermark). */
  readonly compositionOnly?: boolean;
  isAvailable(): boolean;
  getCapabilities?(): Promise<ExportCapabilities>;
  /** Optional warm-up (e.g. download the in-browser renderer) so starting an export is faster. */
  prepare?(): Promise<void>;
  pickDestination?(defaultFilename: string, format: ExportFormat): Promise<string | null>;
  start(_request: ExportRequest): Promise<JobHandle>;
  getProgress?(jobId: string): Promise<ExportProgress | null>;
  cancel?(jobId: string): Promise<void>;
  openOutputLocation?(path: string): Promise<boolean>;
}
