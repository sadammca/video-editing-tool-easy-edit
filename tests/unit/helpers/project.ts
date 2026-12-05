import type { StudioProject } from "@/features/projects/types";
import { createDefaultComposition } from "@/lib/composition/defaults";
import type { MediaReference } from "@/types";
import type { ProjectComposition } from "@/types/composition";

export function createTestComposition(overrides: Partial<ProjectComposition> = {}): ProjectComposition {
  const composition = createDefaultComposition({
    projectId: "prj_test",
    projectName: "Test project",
    width: 1920,
    height: 1080,
    frameRate: 30,
    aspectRatio: "16:9",
  });
  return { ...composition, ...overrides };
}

export function createTestProject(
  overrides: Partial<StudioProject> = {},
  composition: ProjectComposition = createTestComposition(),
): StudioProject {
  return {
    id: "prj_test",
    name: "Test project",
    aspectRatio: "16:9",
    resolution: "1080p",
    fps: 30,
    width: 1920,
    height: 1080,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    mediaItems: [],
    composition,
    ...overrides,
  };
}

export function createMediaReference(
  id: string,
  kind: MediaReference["kind"] = "image",
  overrides: Partial<MediaReference> = {},
): MediaReference {
  return {
    id,
    projectId: "prj_test",
    name: `${id}.${kind === "image" ? "png" : kind === "audio" ? "wav" : "mp4"}`,
    kind,
    extension: kind === "image" ? "png" : kind === "audio" ? "wav" : "mp4",
    mimeType:
      kind === "image" ? "image/png" : kind === "audio" ? "audio/wav" : "video/mp4",
    sizeBytes: 1024,
    fingerprint: `fingerprint-${id}`,
    sourceKind: "managed-copy",
    workspaceRoot: "browser://test/VideoStudio",
    relativePath: `Imports/${id}`,
    sourcePath: `browser://test/VideoStudio/Imports/${id}`,
    importedAt: "2026-01-01T00:00:00.000Z",
    lastModifiedMs: 0,
    metadata: {
      width: kind === "image" ? 1920 : null,
      height: kind === "image" ? 1080 : null,
      aspectRatio: kind === "image" ? 16 / 9 : null,
      durationMs: kind === "image" ? null : 10_000,
      frameRate: null,
      videoCodec: null,
      audioCodec: null,
      sampleRate: null,
      channels: null,
    },
    thumbnailPath: null,
    availability: "available",
    ...overrides,
  };
}
