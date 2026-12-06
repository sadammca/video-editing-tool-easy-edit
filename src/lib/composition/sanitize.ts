import type { MediaReference } from "@/types";
import type { BackgroundSettings, ProjectComposition } from "@/types/composition";

import { DEFAULT_BACKGROUND } from "./defaults";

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
