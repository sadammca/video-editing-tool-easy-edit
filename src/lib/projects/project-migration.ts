import { APP_CONFIG } from "@/config/app";
import { normalizeCompositionInput } from "@/lib/composition/schema";
import { PROJECT_SCHEMA_VERSION, type ProjectConfig } from "@/types";

import { validateProjectConfig } from "./project-validator";

export interface ProjectMigrationResult {
  config: ProjectConfig;
  migrated: boolean;
  fromVersion: number;
  toVersion: number;
  notes: string[];
}

export function needsProjectMigration(raw: unknown): boolean {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  const version = (raw as { schemaVersion?: unknown }).schemaVersion;
  return typeof version !== "number" || version < PROJECT_SCHEMA_VERSION;
}

/**
 * Migrate v0/v1 project payloads cleanly to PROJECT_SCHEMA_VERSION (v2)
 * without discarding timeline, trimming, watermark, overlay, or audio data.
 */
export function migrateProjectConfig(raw: unknown, fallbackId?: string): ProjectMigrationResult {
  const report = validateProjectConfig(raw);
  if (!report.valid) {
    throw new Error(report.errors.join(" "));
  }

  const value = raw as Partial<ProjectConfig>;
  const fromVersion = typeof value.schemaVersion === "number" ? value.schemaVersion : 1;
  const now = new Date().toISOString();
  const id = typeof value.id === "string" ? value.id : fallbackId ?? "prj_migrated";
  const name = typeof value.name === "string" ? value.name.trim() : "Untitled project";
  const settings = value.settings ?? { width: 1920, height: 1080, fps: 30 };
  const notes: string[] = [];

  const normalizedComposition = value.composition
    ? normalizeCompositionInput(value.composition, {
        projectId: id,
        projectName: name,
        width: settings.width || 1920,
        height: settings.height || 1080,
        frameRate: settings.fps || 30,
        aspectRatio: value.studio?.aspectRatio ?? "16:9",
      })
    : undefined;

  if (fromVersion < PROJECT_SCHEMA_VERSION) {
    notes.push(`Migrated project schema v${fromVersion} -> v${PROJECT_SCHEMA_VERSION}.`);
  }

  const config: ProjectConfig = {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    appVersion: value.appVersion ?? APP_CONFIG.version,
    id,
    name,
    createdAt: typeof value.createdAt === "string" ? value.createdAt : now,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : now,
    lastOpenedAt:
      typeof value.lastOpenedAt === "string"
        ? value.lastOpenedAt
        : typeof value.updatedAt === "string"
          ? value.updatedAt
          : now,
    status: value.status === "archived" ? "archived" : "active",
    location: typeof value.location === "string" ? value.location : undefined,
    thumbnailPath: value.thumbnailPath ?? null,
    settings,
    media: Array.isArray(value.media) ? value.media : [],
    mediaItems: Array.isArray(value.mediaItems) ? value.mediaItems : [],
    composition: normalizedComposition,
    studio: value.studio ?? {
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: settings.fps || 30,
    },
    projectSettings: value.projectSettings ?? {
      defaultBackgroundColor: normalizedComposition?.background.color ?? "#101114",
      defaultExportFormat: normalizedComposition?.exportSettings.format ?? "mp4",
      defaultExportLocation: null,
      autosaveIntervalMs: 1200,
    },
    tracks: Array.isArray(value.tracks) ? value.tracks : [],
    overlays: Array.isArray(value.overlays) ? value.overlays : [],
    watermark: value.watermark ?? null,
    audio: Array.isArray(value.audio) ? value.audio : [],
    branding: value.branding ?? null,
    exportDefaults: value.exportDefaults ?? {},
  };

  return {
    config,
    migrated: fromVersion < PROJECT_SCHEMA_VERSION,
    fromVersion,
    toVersion: PROJECT_SCHEMA_VERSION,
    notes,
  };
}
