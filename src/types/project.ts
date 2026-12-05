import type {
  CompositionAspectRatio,
  CompositionFormat,
  ProjectComposition,
} from "./composition";
import type { MediaReference } from "./media";

export const PROJECT_SCHEMA_VERSION = 2;

export type ProjectLifecycleStatus = "active" | "archived";

/**
 * Project configuration contract.
 * Versioned metadata & composition persisted as `Projects/<id>/project.json`.
 */

export interface ProjectSettings {
  width: number;
  height: number;
  fps: number;
}

export interface ProjectStudioSettings {
  aspectRatio: string;
  resolution: string;
  fps: number;
}

export interface ProjectExtendedSettings {
  defaultBackgroundColor?: string;
  defaultExportFormat?: CompositionFormat;
  defaultExportLocation?: string | null;
  autosaveIntervalMs?: number;
}

export interface ExportHistoryEntry {
  id: string;
  projectId: string;
  filename: string;
  outputPath: string;
  exportedAt: string;
  format: CompositionFormat;
  width: number;
  height: number;
  frameRate: number;
  durationMs: number;
  status: "completed" | "failed" | "cancelled";
  error?: string | null;
}

export type BackupReason =
  | "manual"
  | "periodic"
  | "pre-migration"
  | "pre-restore"
  | "major-change";

export interface ProjectBackupEntry {
  id: string;
  projectId: string;
  createdAt: string;
  schemaVersion: number;
  description: string;
  reason: BackupReason;
  relativePath: string;
  checksum: string;
  sizeBytes: number;
}

export interface ProjectRecoverySnapshot {
  projectId: string;
  savedAt: string;
  projectUpdatedAt: string;
  schemaVersion: number;
  checksum: string;
  reason: "editing" | "interrupted-save";
  config: ProjectConfig;
}

export interface RecentProjectEntry {
  projectId: string;
  name: string;
  lastOpenedAt: string;
  location: string;
}

export interface ProjectActivityLogEntry {
  id: string;
  timestamp: string;
  type:
    | "created"
    | "opened"
    | "saved"
    | "autosaved"
    | "migrated"
    | "renamed"
    | "duplicated"
    | "archived"
    | "restored"
    | "backup-created"
    | "backup-restored"
    | "recovery-restored"
    | "recovery-dismissed"
    | "settings-updated"
    | "media-relinked"
    | "exported";
  summary: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  lastOpenedAt?: string;
  durationMs: number;
  mediaCount?: number;
  status?: ProjectLifecycleStatus;
  width?: number;
  height?: number;
  fps?: number;
  aspectRatio?: CompositionAspectRatio | string;
  resolution?: string;
  thumbnailPath?: string | null;
  location?: string;
  schemaVersion?: number;
  appVersion?: string;
}

export interface ProjectConfig {
  schemaVersion: number;
  appVersion?: string;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt?: string;
  status?: ProjectLifecycleStatus;
  location?: string;
  thumbnailPath?: string | null;
  settings: ProjectSettings;
  /** Legacy media id list, kept for compatibility. */
  media: string[];
  /** Full media references (metadata only, never binary content). */
  mediaItems?: MediaReference[];
  /** Versioned editor composition (timeline, animation, background, export settings). */
  composition?: ProjectComposition;
  studio?: ProjectStudioSettings;
  projectSettings?: ProjectExtendedSettings;
  tracks: string[];
  overlays: string[];
  watermark: string | null;
  audio: string[];
  branding?: Record<string, unknown> | null;
  exportDefaults: Record<string, unknown>;
}

export interface ProjectStore {
  list(): Promise<ProjectSummary[]>;
  read(projectId: string): Promise<ProjectConfig>;
  write(project: ProjectConfig): Promise<void>;
  delete(projectId: string): Promise<void>;
}
