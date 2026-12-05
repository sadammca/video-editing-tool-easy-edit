import type { ProjectComposition } from "@/types/composition";
import type {
  MediaReference,
  ProjectExtendedSettings,
  ProjectLifecycleStatus,
} from "@/types";

export type AspectRatioId = "16:9" | "9:16" | "1:1" | "4:5" | "4:3";
export type ResolutionId = "720p" | "1080p" | "1440p" | "4k";
export type FrameRate = 24 | 25 | 30 | 50 | 60;

/**
 * UI project model. It is derived from the persisted `ProjectConfig` and keeps
 * the editor-facing fields compact.
 */
export interface StudioProject {
  id: string;
  name: string;
  aspectRatio: AspectRatioId;
  resolution: ResolutionId;
  fps: FrameRate;
  width: number;
  height: number;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt?: string;
  status?: ProjectLifecycleStatus;
  location?: string;
  thumbnailPath?: string | null;
  schemaVersion?: number;
  appVersion?: string;
  projectSettings?: ProjectExtendedSettings;
  durationMs?: number;
  mediaItems: MediaReference[];
  /** The versioned composition that drives the timeline, preview and export. */
  composition: ProjectComposition;
}

export interface ProjectDraft {
  name: string;
  aspectRatio: AspectRatioId;
  resolution: ResolutionId;
  fps: FrameRate;
  location?: string;
  thumbnailFile?: File | null;
}

export interface ProjectValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ProjectDraft, string>>;
}
