import { tracksOfKind } from "@/lib/composition/defaults";
import type { CompositionTrack, ProjectComposition } from "@/types/composition";

const BADGE_PREFIX: Partial<Record<CompositionTrack["kind"], string>> = {
  video: "V",
  audio: "A",
  image: "I",
};

/**
 * Short NLE-style badge for video / audio / image tracks (V1, A2, I1).
 * Index is 1-based among the same kind, ordered by ascending `track.order`
 * so the lowest layer is always `*1`.
 */
export function trackBadge(
  composition: ProjectComposition,
  trackId: string,
): string | null {
  const track = composition.tracks.find((item) => item.id === trackId);
  if (!track) {
    return null;
  }
  const prefix = BADGE_PREFIX[track.kind];
  if (!prefix) {
    return null;
  }
  const siblings = tracksOfKind(composition, track.kind);
  const index = siblings.findIndex((item) => item.id === trackId);
  if (index < 0) {
    return null;
  }
  return `${prefix}${index + 1}`;
}

/** Map of track id → badge for every video / audio / image track. */
export function buildTrackBadgeMap(composition: ProjectComposition): Map<string, string> {
  const map = new Map<string, string>();
  for (const kind of ["video", "audio", "image"] as const) {
    const prefix = BADGE_PREFIX[kind]!;
    tracksOfKind(composition, kind).forEach((track, index) => {
      map.set(track.id, `${prefix}${index + 1}`);
    });
  }
  return map;
}
