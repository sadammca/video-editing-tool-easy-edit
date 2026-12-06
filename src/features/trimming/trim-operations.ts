import { MIN_CLIP_DURATION_MS, MAX_CLIP_DURATION_MS } from "@/lib/composition/defaults";
import { splitMotion } from "@/lib/composition/motion";
import { computeVideoTimelineDurationMs } from "@/lib/composition/time";
import {
  clamp,
  endOfClip,
  findClip,
  normalizeComposition,
  roundMs,
  splitClip,
} from "@/lib/composition/timeline";
import { createId } from "@/lib/utilities/id";
import type { ProjectComposition, VideoClip } from "@/types/composition";

export interface TrimOperationResult {
  composition: ProjectComposition;
  error?: string;
}

function minSourceSpanMs(clip: Pick<VideoClip, "playbackSpeed">): number {
  const speed = Number.isFinite(clip.playbackSpeed) && clip.playbackSpeed > 0 ? clip.playbackSpeed : 1;
  return Math.max(1, Math.round(MIN_CLIP_DURATION_MS * speed));
}

function maxSourceOutMs(clip: Pick<VideoClip, "sourceDurationMs" | "playbackSpeed" | "sourceOutMs">): number {
  if (clip.sourceDurationMs !== null) {
    return clip.sourceDurationMs;
  }
  return Math.max(clip.sourceOutMs, Math.round(MAX_CLIP_DURATION_MS * clip.playbackSpeed));
}

function replaceAndRippleVideoTrack(
  composition: ProjectComposition,
  trackId: string,
  updater: (clips: VideoClip[]) => VideoClip[],
): ProjectComposition {
  return normalizeComposition({
    ...composition,
    tracks: composition.tracks.map((track) => {
      if (track.id !== trackId) {
        return track;
      }
      const videos = [...track.clips]
        .filter((clip): clip is VideoClip => clip.type === "video")
        .sort((a, b) => a.startMs - b.startMs);
      const nextClips = updater(videos);
      return { ...track, clips: nextClips };
    }),
  });
}

function rippleFollowing(
  clips: VideoClip[],
  afterStartMs: number,
  deltaMs: number,
  excludeId: string,
): VideoClip[] {
  if (deltaMs === 0) {
    return clips;
  }
  return clips.map((clip) => {
    if (clip.id === excludeId || clip.startMs <= afterStartMs) {
      return clip;
    }
    return { ...clip, startMs: Math.max(0, clip.startMs + deltaMs) };
  });
}

/**
 * Trim the beginning (`sourceInMs`) of a video clip non-destructively.
 *
 * When `anchorEnd` is true (left timeline handle drag), `startMs` advances so
 * the right edge stays fixed; otherwise `startMs` stays fixed and following
 * clips ripple cleanly.
 */
export function trimVideoStart(
  composition: ProjectComposition,
  clipId: string,
  nextSourceInMs: number,
  options: { anchorEnd?: boolean } = {},
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return composition;
  }
  const clip = found.clip;
  const minSpan = minSourceSpanMs(clip);
  const clampedIn = clamp(roundMs(nextSourceInMs), 0, Math.max(0, clip.sourceOutMs - minSpan));
  const nextDuration = computeVideoTimelineDurationMs(
    clampedIn,
    clip.sourceOutMs,
    clip.playbackSpeed,
  );
  const delta = nextDuration - clip.durationMs;

  if (options.anchorEnd) {
    const previousEnd = endOfClip(clip);
    const prevClip = [...found.track.clips]
      .filter((item) => item.id !== clip.id && item.startMs < clip.startMs)
      .sort((a, b) => b.startMs - a.startMs)[0];
    const minStart = prevClip ? endOfClip(prevClip) : 0;
    const nextStart = clamp(previousEnd - nextDuration, minStart, Math.max(minStart, previousEnd - MIN_CLIP_DURATION_MS));
    const adjustedDuration = previousEnd - nextStart;
    return normalizeComposition({
      ...composition,
      tracks: composition.tracks.map((track) =>
        track.id === found.track.id
          ? {
              ...track,
              clips: track.clips.map((item) =>
                item.id === clip.id
                  ? {
                      ...clip,
                      sourceInMs: clampedIn,
                      startMs: nextStart,
                      durationMs: adjustedDuration,
                    }
                  : item,
              ),
            }
          : track,
      ),
    });
  }

  return replaceAndRippleVideoTrack(composition, found.track.id, (clips) =>
    rippleFollowing(
      clips.map((item) =>
        item.id === clip.id
          ? { ...item, sourceInMs: clampedIn, durationMs: nextDuration }
          : item,
      ),
      clip.startMs,
      delta,
      clip.id,
    ),
  );
}

/** Trim the ending (`sourceOutMs`) of a video clip non-destructively. */
export function trimVideoEnd(
  composition: ProjectComposition,
  clipId: string,
  nextSourceOutMs: number,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return composition;
  }
  const clip = found.clip;
  const minSpan = minSourceSpanMs(clip);
  const maxOut = maxSourceOutMs(clip);
  const clampedOut = clamp(roundMs(nextSourceOutMs), clip.sourceInMs + minSpan, Math.max(clip.sourceInMs + minSpan, maxOut));
  const nextDuration = computeVideoTimelineDurationMs(
    clip.sourceInMs,
    clampedOut,
    clip.playbackSpeed,
  );
  const delta = nextDuration - clip.durationMs;

  return replaceAndRippleVideoTrack(composition, found.track.id, (clips) =>
    rippleFollowing(
      clips.map((item) =>
        item.id === clip.id
          ? { ...item, sourceOutMs: clampedOut, durationMs: nextDuration }
          : item,
      ),
      clip.startMs,
      delta,
      clip.id,
    ),
  );
}

/** Reset trim back to the full source duration (`0 .. sourceDurationMs`). */
export function resetVideoTrim(
  composition: ProjectComposition,
  clipId: string,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return composition;
  }
  const clip = found.clip;
  const nextIn = 0;
  const nextOut = clip.sourceDurationMs ?? clip.sourceOutMs;
  const nextDuration = computeVideoTimelineDurationMs(
    nextIn,
    nextOut,
    clip.playbackSpeed,
  );
  const delta = nextDuration - clip.durationMs;

  return replaceAndRippleVideoTrack(composition, found.track.id, (clips) =>
    rippleFollowing(
      clips.map((item) =>
        item.id === clip.id
          ? { ...item, sourceInMs: nextIn, sourceOutMs: nextOut, durationMs: nextDuration }
          : item,
      ),
      clip.startMs,
      delta,
      clip.id,
    ),
  );
}

/** Update playback speed and recompute timeline duration proportionally. */
export function setVideoPlaybackSpeed(
  composition: ProjectComposition,
  clipId: string,
  speed: number,
): ProjectComposition {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return composition;
  }
  const clip = found.clip;
  const nextSpeed = Number.isFinite(speed) ? clamp(speed, 0.25, 4) : 1;
  const nextDuration = computeVideoTimelineDurationMs(
    clip.sourceInMs,
    clip.sourceOutMs,
    nextSpeed,
  );
  const delta = nextDuration - clip.durationMs;

  return replaceAndRippleVideoTrack(composition, found.track.id, (clips) =>
    rippleFollowing(
      clips.map((item) =>
        item.id === clip.id
          ? { ...item, playbackSpeed: nextSpeed, durationMs: nextDuration }
          : item,
      ),
      clip.startMs,
      delta,
      clip.id,
    ),
  );
}

/** Split a video clip at the given timeline timestamp without duplicating source media. */
export function splitVideoClip(
  composition: ProjectComposition,
  clipId: string,
  atTimelineMs: number,
): { composition: ProjectComposition; secondClipId: string | null; error?: string } {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return { composition, secondClipId: null, error: "Selected clip is not a video." };
  }
  const minSplit = found.clip.startMs + MIN_CLIP_DURATION_MS;
  const maxSplit = endOfClip(found.clip) - MIN_CLIP_DURATION_MS;
  if (atTimelineMs < minSplit || atTimelineMs > maxSplit) {
    return {
      composition,
      secondClipId: null,
      error: "Move the playhead inside the clip (away from edges) before splitting.",
    };
  }
  const outcome = splitClip(composition, clipId, atTimelineMs);
  return {
    composition: outcome.composition,
    secondClipId: outcome.secondClipId,
  };
}

/**
 * Remove a selected source-time range `[sectionInMs, sectionOutMs)` from a
 * video clip and join the remaining portions contiguously on the timeline.
 */
export function removeVideoSection(
  composition: ProjectComposition,
  clipId: string,
  sectionInMs: number,
  sectionOutMs: number,
): TrimOperationResult {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return { composition, error: "Selected clip is not a video." };
  }
  const clip = found.clip;
  const reqIn = clamp(roundMs(sectionInMs), clip.sourceInMs, clip.sourceOutMs);
  const reqOut = clamp(roundMs(sectionOutMs), clip.sourceInMs, clip.sourceOutMs);
  if (reqOut <= reqIn) {
    return { composition, error: "Section end must be greater than section start." };
  }
  const minSpan = minSourceSpanMs(clip);

  // Removing from start
  if (reqIn <= clip.sourceInMs && reqOut < clip.sourceOutMs) {
    if (clip.sourceOutMs - reqOut < minSpan) {
      return { composition, error: "Remaining clip would be shorter than 250ms." };
    }
    return { composition: trimVideoStart(composition, clipId, reqOut) };
  }

  // Removing from end
  if (reqOut >= clip.sourceOutMs && reqIn > clip.sourceInMs) {
    if (reqIn - clip.sourceInMs < minSpan) {
      return { composition, error: "Remaining clip would be shorter than 250ms." };
    }
    return { composition: trimVideoEnd(composition, clipId, reqIn) };
  }

  // Attempting to remove entire clip
  if (reqIn <= clip.sourceInMs && reqOut >= clip.sourceOutMs) {
    return {
      composition,
      error: "Cannot remove the entire clip via section trim; use Remove clip instead.",
    };
  }

  // Removing middle section -> split into A (sourceIn..reqIn) and B (reqOut..sourceOut) and join
  const firstLen = reqIn - clip.sourceInMs;
  const secondLen = clip.sourceOutMs - reqOut;
  if (firstLen < minSpan || secondLen < minSpan) {
    return {
      composition,
      error: "Both remaining segments must be at least 250ms.",
    };
  }

  const firstDuration = computeVideoTimelineDurationMs(
    clip.sourceInMs,
    reqIn,
    clip.playbackSpeed,
  );
  const secondDuration = computeVideoTimelineDurationMs(
    reqOut,
    clip.sourceOutMs,
    clip.playbackSpeed,
  );
  const delta = firstDuration + secondDuration - clip.durationMs;

  const motionSplit = splitMotion(clip.motion, firstDuration);
  const firstClip: VideoClip = {
    ...clip,
    label: `${clip.label} A`,
    sourceOutMs: reqIn,
    durationMs: firstDuration,
    motion: motionSplit.first,
  };
  const secondClip: VideoClip = {
    ...clip,
    id: createId("clip-video"),
    label: `${clip.label} B`,
    startMs: clip.startMs + firstDuration,
    sourceInMs: reqOut,
    sourceOutMs: clip.sourceOutMs,
    durationMs: secondDuration,
    transform: { ...clip.transform },
    animation: { ...clip.animation, custom: { ...clip.animation.custom } },
    motion: motionSplit.second,
    transition: { ...clip.transition, type: "none" },
  };

  return {
    composition: replaceAndRippleVideoTrack(composition, found.track.id, (clips) => {
      const shifted = rippleFollowing(clips, clip.startMs, delta, clip.id);
      const next: VideoClip[] = [];
      for (const item of shifted) {
        if (item.id === clip.id) {
          next.push(firstClip, secondClip);
        } else {
          next.push(item);
        }
      }
      return next;
    }),
  };
}

export interface SourceSection {
  startMs: number;
  endMs: number;
}

export type SectionTrimMode = "keep" | "delete";

/** Sort, clamp, drop empty, and merge overlapping source sections. */
export function normalizeSourceSections(
  sections: readonly SourceSection[],
  clipInMs: number,
  clipOutMs: number,
  minSpanMs: number,
): SourceSection[] {
  const sorted = sections
    .map((section) => ({
      startMs: clamp(roundMs(section.startMs), clipInMs, clipOutMs),
      endMs: clamp(roundMs(section.endMs), clipInMs, clipOutMs),
    }))
    .filter((section) => section.endMs - section.startMs >= minSpanMs)
    .sort((a, b) => a.startMs - b.startMs);

  const merged: SourceSection[] = [];
  for (const section of sorted) {
    const last = merged[merged.length - 1];
    if (!last || section.startMs > last.endMs) {
      merged.push({ ...section });
      continue;
    }
    last.endMs = Math.max(last.endMs, section.endMs);
  }
  return merged;
}

/** Ranges that remain after punching `deleteSections` out of `[clipInMs, clipOutMs)`. */
export function remainingSourceRanges(
  clipInMs: number,
  clipOutMs: number,
  deleteSections: readonly SourceSection[],
  minSpanMs: number,
): SourceSection[] {
  const holes = normalizeSourceSections(deleteSections, clipInMs, clipOutMs, 1);
  const kept: SourceSection[] = [];
  let cursor = clipInMs;
  for (const hole of holes) {
    if (hole.startMs - cursor >= minSpanMs) {
      kept.push({ startMs: cursor, endMs: hole.startMs });
    }
    cursor = Math.max(cursor, hole.endMs);
  }
  if (clipOutMs - cursor >= minSpanMs) {
    kept.push({ startMs: cursor, endMs: clipOutMs });
  }
  return kept;
}

/**
 * Apply source section(s) to a video clip, always leaving a single clip.
 * - `keep`: keep only the selected range(s) merged into one contiguous trim when possible.
 * - `delete`: remove the selected range(s) when the remainder is still one contiguous range.
 * Discontiguous results are rejected so the timeline never splits into A/B clips.
 */
export function applyVideoSections(
  composition: ProjectComposition,
  clipId: string,
  sections: readonly SourceSection[],
  mode: SectionTrimMode,
): TrimOperationResult {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return { composition, error: "Selected clip is not a video." };
  }
  const clip = found.clip;
  const minSpan = minSourceSpanMs(clip);
  const normalized = normalizeSourceSections(
    sections,
    clip.sourceInMs,
    clip.sourceOutMs,
    minSpan,
  );
  if (normalized.length === 0) {
    return {
      composition,
      error: "Add at least one section of 250ms or longer inside the clip.",
    };
  }

  const keepRanges =
    mode === "keep"
      ? normalized
      : remainingSourceRanges(clip.sourceInMs, clip.sourceOutMs, normalized, minSpan);

  if (keepRanges.length === 0) {
    return {
      composition,
      error:
        mode === "delete"
          ? "Deleting those sections would remove the entire clip. Use Remove clip instead."
          : "Nothing left to keep.",
    };
  }

  if (keepRanges.length > 1) {
    return {
      composition,
      error:
        mode === "delete"
          ? "That cut is in the middle and would split the video. Delete from the start or end, or use Keep only this part."
          : "Keep one continuous range so the result stays a single video.",
    };
  }

  return keepVideoSection(
    composition,
    clipId,
    keepRanges[0]!.startMs,
    keepRanges[0]!.endMs,
  );
}

/**
 * Keep only the selected source-time range `[sectionInMs, sectionOutMs)`
 * non-destructively while retaining the original media reference and duration.
 */
export function keepVideoSection(
  composition: ProjectComposition,
  clipId: string,
  sectionInMs: number,
  sectionOutMs: number,
): TrimOperationResult {
  const found = findClip(composition, clipId);
  if (!found || found.clip.type !== "video") {
    return { composition, error: "Selected clip is not a video." };
  }
  const clip = found.clip;
  const maxOut = maxSourceOutMs(clip);
  const nextIn = clamp(roundMs(sectionInMs), 0, maxOut);
  const nextOut = clamp(roundMs(sectionOutMs), 0, maxOut);
  const minSpan = minSourceSpanMs(clip);

  if (nextOut - nextIn < minSpan) {
    return {
      composition,
      error: "Selected section must be at least 250ms long.",
    };
  }

  const nextDuration = computeVideoTimelineDurationMs(
    nextIn,
    nextOut,
    clip.playbackSpeed,
  );
  const delta = nextDuration - clip.durationMs;

  return {
    composition: replaceAndRippleVideoTrack(composition, found.track.id, (clips) =>
      rippleFollowing(
        clips.map((item) =>
          item.id === clip.id
            ? {
                ...item,
                sourceInMs: nextIn,
                sourceOutMs: nextOut,
                durationMs: nextDuration,
              }
            : item,
        ),
        clip.startMs,
        delta,
        clip.id,
      ),
    ),
  };
}
