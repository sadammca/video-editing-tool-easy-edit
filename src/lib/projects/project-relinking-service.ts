import { relinkMediaReference } from "@/lib/media/media-relink-service";
import { SUPPORTED_EXTENSIONS } from "@/lib/media/media-validation-service";
import { extensionOf } from "@/lib/utilities/path";
import type {
  FileService,
  MediaAvailability,
  MediaKind,
  MediaReference,
  MediaService,
  MediaSource,
} from "@/types";
import type { ProjectComposition } from "@/types/composition";

export interface MissingMediaItemReport {
  media: MediaReference;
  status: MediaAvailability;
  usageCount: number;
  usedIn: string[];
}

export interface BatchRelinkItemInput {
  existingMediaId: string;
  source: MediaSource;
}

export interface BatchRelinkResult {
  updatedMediaItems: MediaReference[];
  relinkedIds: string[];
  failed: { mediaId: string; message: string }[];
}

function collectMediaUsage(
  composition: ProjectComposition,
  mediaId: string,
): string[] {
  const places: string[] = [];
  if (composition.background.type !== "solid" && composition.background.mediaId === mediaId) {
    places.push("Background");
  }
  for (const track of composition.tracks) {
    for (const clip of track.clips) {
      if ("mediaId" in clip && clip.mediaId === mediaId) {
        places.push(clip.label || track.name);
      }
    }
  }
  return places;
}

export async function detectMissingProjectMedia(params: {
  mediaItems: MediaReference[];
  composition: ProjectComposition;
  mediaService: Pick<MediaService, "checkAvailability">;
}): Promise<MissingMediaItemReport[]> {
  const { mediaItems, composition, mediaService } = params;
  const checks = await Promise.all(
    mediaItems.map(async (media) => ({
      media,
      status: await mediaService.checkAvailability(media),
    })),
  );

  return checks
    .filter((item) => item.status === "missing")
    .map((item) => {
      const usedIn = collectMediaUsage(composition, item.media.id);
      return {
        media: { ...item.media, availability: item.status },
        status: item.status,
        usageCount: usedIn.length,
        usedIn,
      };
    });
}

function inferMediaKindFromSource(source: MediaSource): MediaKind | null {
  const ext = extensionOf(source.name);
  if ((SUPPORTED_EXTENSIONS.image as readonly string[]).includes(ext)) return "image";
  if ((SUPPORTED_EXTENSIONS.video as readonly string[]).includes(ext)) return "video";
  if ((SUPPORTED_EXTENSIONS.audio as readonly string[]).includes(ext)) return "audio";
  if (source.mimeType.startsWith("image/")) return "image";
  if (source.mimeType.startsWith("video/")) return "video";
  if (source.mimeType.startsWith("audio/")) return "audio";
  return null;
}

export function validateRelinkReplacementType(
  existing: MediaReference,
  source: MediaSource,
): { valid: boolean; reason?: string } {
  const inferred = inferMediaKindFromSource(source);
  if (!inferred) {
    return {
      valid: false,
      reason: `"${source.name}" is not a supported media format.`,
    };
  }
  if (inferred !== existing.kind) {
    return {
      valid: false,
      reason: `Expected a ${existing.kind} file to relink "${existing.name}", but got a ${inferred} file ("${source.name}").`,
    };
  }
  return { valid: true };
}

export async function batchRelinkProjectMedia(params: {
  mediaItems: MediaReference[];
  replacements: BatchRelinkItemInput[];
  mediaService: MediaService;
  fileService: FileService;
  workspaceRoot: string;
  projectId: string;
}): Promise<BatchRelinkResult> {
  const { mediaItems, replacements, mediaService, fileService, workspaceRoot, projectId } = params;
  let current = [...mediaItems];
  const relinkedIds: string[] = [];
  const failed: { mediaId: string; message: string }[] = [];

  for (const entry of replacements) {
    const existing = current.find((item) => item.id === entry.existingMediaId);
    if (!existing) {
      failed.push({ mediaId: entry.existingMediaId, message: "Media reference no longer exists." });
      continue;
    }

    const typeCheck = validateRelinkReplacementType(existing, entry.source);
    if (!typeCheck.valid) {
      failed.push({
        mediaId: existing.id,
        message: typeCheck.reason ?? "Incompatible replacement format.",
      });
      continue;
    }

    try {
      const result = await relinkMediaReference(existing, entry.source, {
        mediaService,
        fileService,
        workspaceRoot,
        projectId,
        otherMedia: current,
      });
      current = current.map((item) =>
        item.id === existing.id ? result.reference : item,
      );
      relinkedIds.push(existing.id);
    } catch (cause) {
      failed.push({
        mediaId: existing.id,
        message: cause instanceof Error ? cause.message : "Failed to relink media file.",
      });
    }
  }

  return {
    updatedMediaItems: current,
    relinkedIds,
    failed,
  };
}
