# Text & Overlays

## Implementation Notes

- **Models**: `TextClip` and `ShapeClip` (`src/types/composition.ts`) live on dedicated `text` and `shape` tracks (`CompositionTrack`).
- **Text Controls**: text content, `fontFamily`, `fontSize` (`8..240px`), `fontWeight` (`300`–`700`), `color`, `align` (`left`, `center`, `right`), `transform` (X/Y, scale, rotation, opacity, flip), `startMs`, and `durationMs`.
- **Shape Controls**: `rectangle` and `circle`, `fill`, `stroke`, `strokeWidth`, `transform`, `startMs`, and `durationMs`.
- **Canvas Positioning**: `TextLayer` and `ShapeLayer` in `src/components/editor/preview-stage.tsx` use canvas-percentage coordinates (`50 + x%`, `50 + y%`) centered with `translate(-50%, -50%)` so preview positions match FFmpeg `drawtext`/`drawbox` coordinates.

## Error Handling

- `schema.ts` enforces minimum font size (`>= 8`), non-negative stroke width, and bounded duration (`>= 250ms`).
- Empty text defaults to `"Your title"` safely on parse.

## Testing Guidance

- `tests/unit/composition.test.ts` tests timeline positioning and evaluation of text and shape clips.
- `tests/unit/editor-ui.test.tsx` tests adding and editing text overlays in `PropertiesPanel` and verifying live `PreviewStage` output.
- `tests/e2e/app.spec.ts` exercises adding and updating text overlays end-to-end.
