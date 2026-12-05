# Audio Editing

## Implementation Notes

- **Supported Formats**: `mp3`, `wav`, `aac`, `m4a`, `ogg`, `flac` validated via Phase 04 `src/lib/media/media-validation-service.ts`.
- **Model**: `AudioClip` (`src/types/composition.ts`) supports `mediaId`, `startMs`, `durationMs`, `trimStartMs`, `sourceDurationMs`, `volume` (`0..200%`), `fadeInMs`, and `fadeOutMs`.
- **Synchronization**:
  - `audioGainAt(clip, timeMs)` (`src/lib/composition/evaluation.ts`) computes linear fade-in and fade-out gains clamped to `[0, 1]`.
  - `AudioClipPlayer` (`src/components/editor/preview-stage.tsx`) preloads all visible audio clips and syncs `currentTime`, `volume`, and `playbackRate` against `playheadMs` and `isPlaying`.
  - `buildRenderPlan` (`src/lib/export/render-plan.ts`) emits matching `atrim`, `volume`, `afade`, `adelay`, and `amix` filters.

## Error Handling

- `validateComposition` rejects negative/out-of-range volume (`0..200`), missing audio files, or non-audio references, and emits a `fades-overlap` warning when `fadeInMs + fadeOutMs > durationMs`.
- `AudioClipPlayer` reports decode failures via `onMediaError`.

## Testing Guidance

- `tests/unit/composition.test.ts` tests `audioGainAt` fade-in, mid, fade-out, and out-of-range bounds.
- `tests/unit/export-workflow.test.ts` verifies FFmpeg `afade`/`amix` filter compilation.
- `tests/e2e/app.spec.ts` imports `tests/fixtures/sample.wav` and adds it to the timeline.
