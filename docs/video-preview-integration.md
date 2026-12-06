# Video Preview Integration

## Synchronized Preview (`src/components/editor/preview-stage.tsx`)

- `evaluateComposition` (`src/lib/composition/evaluation.ts`) populates `frame.video` (`EvaluatedVideoLayer`) with exact `sourceTimeMs = timelineToSourceMs(clip, timeMs)` and `audioGain`.
- `VideoLayer` renders the `<video>` element clamped strictly within `[sourceInMs / 1000, sourceOutMs / 1000]`, honoring `transform` (X/Y, scale, rotation, opacity, flip, `cover`/`contain`/`blur` fit) and `playbackSpeed * clip.playbackSpeed`.
- **Segment Preview**: `PLAY_SEGMENT` (`src/features/video-editor/editor-store.tsx`) starts playback at `clip.startMs` and stops automatically at `endOfClip(clip)` (selected out-point).
- **Frame Stepping**: `Previous frame` and `Next frame` buttons step playhead via `stepFrameMs`.
- **Error Handling**: Missing video files draw nothing in the preview (image layers beneath stay fully visible; the header "missing" warning and the media-library "Missing" badge report them) and decode errors surface in the preview alert banner.
