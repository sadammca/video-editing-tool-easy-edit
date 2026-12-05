# Video Clip Data Model

## Fields (`VideoClip` in `src/types/composition.ts`)

- **Identity & Track**: `id`, `trackId`, `type: "video"`, `mediaId`, `label`, `layerOrder`, `locked`.
- **Source Range (Source Time)**:
  - `sourceInMs`: in-point into the original source video (`>= 0`).
  - `sourceOutMs`: out-point into the original source video (`> sourceInMs`).
  - `sourceDurationMs`: probed duration of the original video (`null` when unavailable).
- **Timeline Placement (Timeline Time)**:
  - `startMs`: start position in the project timeline.
  - `durationMs`: `computeVideoTimelineDurationMs(sourceInMs, sourceOutMs, playbackSpeed)`.
  - `endMs`: derived via `endOfClip(clip)`.
- **Audio & Playback**: `playbackSpeed` (`0.25..4`), `volume` (`0..200`), `muted`, `audioEnabled`, `hasAudioStream`, `visible`.
- **Visuals**: `transform` (`CompositionTransform`) and `transition` (`TransitionSettings`).

## Source Time vs. Timeline Time

Source timestamps (`sourceInMs..sourceOutMs`) index the original media asset; timeline timestamps (`startMs..endOfClip`) place that segment in the project composition. `timelineToSourceMs` and `sourceToTimelineMs` (`src/lib/composition/time.ts`) translate between them deterministically.
