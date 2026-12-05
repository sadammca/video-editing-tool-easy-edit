# Background Management

## Implementation Notes

- **Model**: `BackgroundSettings` (`src/types/composition.ts`) supports `type` (`solid`, `image`, `video`), `color`, `mediaId`, `fit` (`cover`, `contain`, `blur`), `scale` (`10..300%`), `x`, `y`, `opacity`, and `blur`.
- **Preview & Export Parity**:
  - `BackgroundMedia` in `src/components/editor/preview-stage.tsx` renders solid color with opacity, static images (including blurred backdrop layer), and looping background videos synced to `playheadMs` and `playbackSpeed`.
  - `buildRenderPlan` (`src/lib/export/render-plan.ts`) generates the `[base]` stream from `color=` or `-stream_loop -1` media input.
- **Inspector**: `BackgroundInspector` supports direct background media import via `importProjectMediaFiles`, media selection, color picker, fit mode, transform sliders, and `Reset background`.

## Error Handling

- `validateComposition` reports `missing-background-media`, `missing-background-reference`, and `wrong-background-kind` errors if background media is missing or mismatched.
- `PreviewStage` renders an explicit fallback notice when background media is unavailable or fails to decode.

## Testing Guidance

- `tests/unit/composition.test.ts` tests background validation for missing references and kind mismatches.
- `tests/unit/export-workflow.test.ts` verifies FFmpeg render plan generation with backgrounds.
