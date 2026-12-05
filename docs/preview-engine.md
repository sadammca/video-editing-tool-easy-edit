# Preview Engine

## Implementation Notes

- **Component**: `PreviewStage` (`src/components/editor/preview-stage.tsx`).
- **Single Source of Truth**: Every frame is derived via `evaluateComposition(state.composition, state.playheadMs)` (`src/lib/composition/evaluation.ts`).
- **Capabilities**:
  - Renders background (solid, image, looping video, blur mode), animated image scenes, transitions, shapes, text, logos, and synchronized audio.
  - Playback controls: Play/Pause, Jump to Start/End, playhead slider, playback speed (`0.5×`–`2×`), preview zoom (`50%`–`150%` + Fit), aspect-ratio container, and timecode readout.
- **Memory Optimization**: `collectNeededMediaIds` passes only active, adjacent, background, logo, and audio media IDs to `useMediaPreviewUrls`.

## Error Handling

- Displays an explicit banner when referenced media is `missing` or when `<img>`/`<video>`/`<audio>` fails to decode (`onError`).
- Empty timelines display an explicit prompt ("Add an image to start") and disable Play.

## Testing Guidance

- `tests/unit/editor-ui.test.tsx` tests play/pause, tool interaction, and live overlay preview.
- `tests/e2e/app.spec.ts` verifies Play/Pause and timeline/preview synchronization.
