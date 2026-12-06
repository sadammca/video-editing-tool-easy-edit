# Text & Overlays

## Implementation Notes

- **Models**: `TextClip` and `ShapeClip` (`src/types/composition.ts`) live on dedicated `text` and `shape` tracks (`CompositionTrack`).
- **Text Controls**: text content, `fontFamily`, `fontSize` (`8..240px`), `fontWeight` (`300`–`700`), `color`, `align` (`left`, `center`, `right`), `transform` (X/Y, scale, rotation, opacity, flip), `startMs`, and `durationMs`.
- **Shape Controls**: kinds from `SHAPE_KIND_OPTIONS` (rectangle, rounded-rectangle, circle, ellipse, triangle, diamond, line, arrow), `fill`, `stroke`, `strokeWidth`, optional centred `text` / `textColor` / font fields, `transform`, `startMs`, and `durationMs`. Add via the **Add shape…** dropdown.
- **Canvas Positioning**: `TextLayer` and `ShapeLayer` in `src/components/editor/preview-stage.tsx` use canvas-percentage coordinates (`50 + x%`, `50 + y%`) centered with `translate(-50%, -50%)` so preview positions match FFmpeg `drawtext`/`drawbox` coordinates. Shape inner text is exported with centred `drawtext` on the shape box.

## Error Handling

- `schema.ts` enforces minimum font size (`>= 8`), non-negative stroke width, and bounded duration (`>= 250ms`).
- Empty text defaults to `"Your title"` safely on parse.

## Testing Guidance

- `tests/unit/composition.test.ts` tests timeline positioning and evaluation of text and shape clips.
- `tests/unit/editor-ui.test.tsx` tests adding and editing text overlays in `PropertiesPanel` and verifying live `PreviewStage` output.
- `tests/e2e/app.spec.ts` exercises adding and updating text overlays end-to-end.
