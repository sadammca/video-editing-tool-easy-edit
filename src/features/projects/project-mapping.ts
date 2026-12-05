import { APP_CONFIG } from "@/config/app";
import { normalizeCompositionInput } from "@/lib/composition/schema";
import { timelineDurationMs } from "@/lib/composition/timeline";
import {
  PROJECT_SCHEMA_VERSION,
  type MediaReference,
  type ProjectConfig,
  type ProjectSummary,
} from "@/types";
import type { ProjectComposition } from "@/types/composition";

import {
  ASPECT_RATIO_OPTIONS,
  FRAME_RATE_OPTIONS,
  RESOLUTION_OPTIONS,
} from "./options";
import type {
  AspectRatioId,
  FrameRate,
  ResolutionId,
  StudioProject,
} from "./types";

function nearestAspectRatio(width: number, height: number): AspectRatioId {
  const ratio = height > 0 ? width / height : 16 / 9;
  let best: AspectRatioId = "16:9";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const option of ASPECT_RATIO_OPTIONS) {
    const distance = Math.abs(option.ratio - ratio);
    if (distance < bestDistance) {
      best = option.id;
      bestDistance = distance;
    }
  }
  return best;
}

function nearestResolution(width: number, height: number): ResolutionId {
  const shortEdge = Math.min(width, height);
  let best: ResolutionId = "1080p";
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const option of RESOLUTION_OPTIONS) {
    const distance = Math.abs(option.shortEdge - shortEdge);
    if (distance < bestDistance) {
      best = option.id;
      bestDistance = distance;
    }
  }
  return best;
}

function toFrameRate(value: number): FrameRate {
  const match = FRAME_RATE_OPTIONS.find((option) => option === value);
  return match ?? 30;
}

export function syncCompositionIdentity(
  composition: ProjectComposition,
  project: Pick<StudioProject, "id" | "name" | "width" | "height" | "fps" | "aspectRatio">,
): ProjectComposition {
  return {
    ...composition,
    projectId: project.id,
    projectName: project.name,
    settings: {
      ...composition.settings,
      width: project.width,
      height: project.height,
      frameRate: project.fps,
      aspectRatio: project.aspectRatio,
    },
  };
}

export function summaryToStudioProject(summary: ProjectSummary): StudioProject {
  const width = summary.width ?? 1920;
  const height = summary.height ?? 1080;
  const aspectRatio =
    (summary.aspectRatio as AspectRatioId | undefined) ?? nearestAspectRatio(width, height);
  const resolution =
    (summary.resolution as ResolutionId | undefined) ?? nearestResolution(width, height);
  const fps = toFrameRate(summary.fps ?? 30);
  const composition = normalizeCompositionInput(undefined, {
    projectId: summary.id,
    projectName: summary.name,
    width,
    height,
    frameRate: fps,
    aspectRatio,
  });
  return {
    id: summary.id,
    name: summary.name,
    aspectRatio,
    resolution,
    fps,
    width,
    height,
    createdAt: summary.createdAt,
    updatedAt: summary.updatedAt,
    lastOpenedAt: summary.lastOpenedAt ?? summary.updatedAt,
    status: summary.status ?? "active",
    location: summary.location,
    thumbnailPath: summary.thumbnailPath ?? null,
    schemaVersion: summary.schemaVersion ?? PROJECT_SCHEMA_VERSION,
    appVersion: summary.appVersion ?? APP_CONFIG.version,
    durationMs: summary.durationMs,
    mediaItems: [],
    composition,
  };
}

export function configToStudioProject(config: ProjectConfig): StudioProject {
  const width = config.settings.width || 1920;
  const height = config.settings.height || 1080;
  const aspectRatio =
    (config.studio?.aspectRatio as AspectRatioId | undefined) ??
    nearestAspectRatio(width, height);
  const resolution =
    (config.studio?.resolution as ResolutionId | undefined) ??
    nearestResolution(width, height);
  const fps = toFrameRate(config.studio?.fps ?? config.settings.fps);
  const composition = normalizeCompositionInput(config.composition, {
    projectId: config.id,
    projectName: config.name,
    width,
    height,
    frameRate: fps,
    aspectRatio,
  });
  const project: StudioProject = {
    id: config.id,
    name: config.name,
    aspectRatio,
    resolution,
    fps,
    width,
    height,
    createdAt: config.createdAt,
    updatedAt: config.updatedAt,
    lastOpenedAt: config.lastOpenedAt ?? config.updatedAt,
    status: config.status ?? "active",
    location: config.location,
    thumbnailPath: config.thumbnailPath ?? null,
    schemaVersion: config.schemaVersion ?? PROJECT_SCHEMA_VERSION,
    appVersion: config.appVersion ?? APP_CONFIG.version,
    projectSettings: config.projectSettings,
    durationMs: timelineDurationMs(composition),
    mediaItems: config.mediaItems ?? [],
    composition,
  };
  project.composition = syncCompositionIdentity(project.composition, project);
  return project;
}

export function studioProjectToConfig(
  project: StudioProject,
  existing?: ProjectConfig,
): ProjectConfig {
  const composition = syncCompositionIdentity(project.composition, project);
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    appVersion: project.appVersion ?? existing?.appVersion ?? APP_CONFIG.version,
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    lastOpenedAt: project.lastOpenedAt ?? existing?.lastOpenedAt ?? project.updatedAt,
    status: project.status ?? existing?.status ?? "active",
    location: project.location ?? existing?.location,
    thumbnailPath:
      project.thumbnailPath !== undefined
        ? project.thumbnailPath
        : (existing?.thumbnailPath ?? null),
    settings: {
      width: project.width,
      height: project.height,
      fps: project.fps,
    },
    media: project.mediaItems.map((item) => item.id),
    mediaItems: project.mediaItems,
    composition,
    studio: {
      aspectRatio: project.aspectRatio,
      resolution: project.resolution,
      fps: project.fps,
    },
    projectSettings: project.projectSettings ?? existing?.projectSettings,
    tracks: existing?.tracks ?? [],
    overlays: existing?.overlays ?? [],
    watermark: existing?.watermark ?? null,
    audio: existing?.audio ?? [],
    branding: existing?.branding ?? null,
    exportDefaults: existing?.exportDefaults ?? {},
  };
}

export function replaceMediaItems(
  project: StudioProject,
  mediaItems: MediaReference[],
): StudioProject {
  return { ...project, mediaItems };
}
