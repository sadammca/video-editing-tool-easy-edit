import type { MediaReference } from "@/types";
import type { BackgroundSettings, ProjectComposition } from "@/types/composition";

import { DEFAULT_BACKGROUND } from "./defaults";
import { removeClips } from "./timeline";

/** Reset the project background to the solid default (no image/video). */
export function clearBackgroundSettings(): BackgroundSettings {
  return { ...DEFAULT_BACKGROUND };
}

/**
 * Drop an image/video background that has no usable media id, or whose media
 * reference was removed from the library. Keeps a missing-file reference so the
 * user can relink. Returns the same object when nothing needs to change.
 */
export function dropDanglingBackground(
  composition: ProjectComposition,
  mediaItems: readonly MediaReference[],
): ProjectComposition {
  const { background } = composition;
  if (background.type === "solid") {
    return background.mediaId === null
      ? composition
      : {
          ...composition,
          background: { ...background, mediaId: null },
        };
  }
  // Image/video with no media selected is not a real background — treat as solid.
  if (background.mediaId === null) {
    return {
      ...composition,
      background: clearBackgroundSettings(),
    };
  }
  if (mediaItems.some((item) => item.id === background.mediaId)) {
    return composition;
  }
  return {
    ...composition,
    background: clearBackgroundSettings(),
  };
}

/** Clip ids that reference any of the given media library ids. */
export function clipIdsUsingMedia(
  composition: ProjectComposition,
  mediaIds: ReadonlySet<string>,
): string[] {
  if (mediaIds.size === 0) {
    return [];
  }
  const ids: string[] = [];
  for (const track of composition.tracks) {
    for (const clip of track.clips) {
      if (
        "mediaId" in clip &&
        typeof clip.mediaId === "string" &&
        mediaIds.has(clip.mediaId)
      ) {
        ids.push(clip.id);
      }
    }
  }
  return ids;
}

/**
 * When media is removed from the library, also remove timeline clips that
 * pointed at it and clear a background that used it. Prevents orphan clips
 * that still show the deleted file name on the timeline.
 */
export function detachRemovedMedia(
  composition: ProjectComposition,
  removedMediaIds: ReadonlySet<string>,
  remainingMedia: readonly MediaReference[],
): ProjectComposition {
  if (removedMediaIds.size === 0) {
    return composition;
  }
  const withoutClips = removeClips(
    composition,
    clipIdsUsingMedia(composition, removedMediaIds),
  );
  return dropDanglingBackground(withoutClips, remainingMedia);
}
