---
name: video-trimming-workflow
description: Implement or debug non-destructive video trimming, splitting, section removal/keeping, frame-rate time math, video preview sync, or FFmpeg trimmed export.
---

# Video Trimming & Clip Editing Workflow

## When to Use

Use when modifying `VideoClip` models, trim handles, split/section operations, frame stepping, video audio synchronization, or trimmed FFmpeg export.

## Steps

1. Keep `VideoClip` types in `src/types/composition.ts` and integer millisecond/frame math in `src/lib/composition/time.ts`.
2. Route all trim mutations through `src/features/trimming/trim-operations.ts` (`trimVideoStart`, `trimVideoEnd`, `resetVideoTrim`, `setVideoPlaybackSpeed`, `splitVideoClip`, `removeVideoSection`, `keepVideoSection`).
3. Keep `PreviewStage` (`VideoLayer` + `PLAY_SEGMENT`) and `buildRenderPlan` (`buildVideoSceneFilter` + `atempoFilters`) aligned on `sourceInMs`, `sourceOutMs`, `playbackSpeed`, and `audioGain`.
4. Validate trim ranges (`0 <= sourceInMs < sourceOutMs <= sourceDurationMs`) in `src/lib/composition/validation.ts`.
5. Verify with `tests/unit/trimming.test.ts` and `tests/unit/trimming-ui.test.tsx`.
