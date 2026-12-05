# Image Transform Controls

## Implementation Notes

- **Model**: `CompositionTransform` (`src/types/composition.ts`) defines `x` (`-100..100%`), `y` (`-100..100%`), `scale` (`1..400%`), `rotation` (`-180..180°`), `opacity` (`0..100%`), `flipX`, `flipY`, and `fit` (`cover`, `contain`, `blur`).
- **Fit Modes**:
  - `cover`: fills canvas while preserving aspect ratio via `object-fit: cover` (FFmpeg `increase` + `crop`).
  - `contain`: fits entire image inside canvas while preserving aspect ratio (`object-fit: contain`, FFmpeg `decrease` + `pad`).
  - `blur`: renders a blurred, cover-scaled copy behind the transformed `contain` foreground layer.
- **UI**: `TransformControls` in `src/components/editor/properties-panel.tsx` with `Reset transform` restoring `DEFAULT_TRANSFORM`.

## Error Handling

- `schema.ts` clamps `scale >= 1` and `opacity` to `[0, 100]`, and falls back to `DEFAULT_TRANSFORM.fit` on unknown fit modes.

## Testing Guidance

- Covered in `tests/unit/composition.test.ts` and `tests/unit/editor-ui.test.tsx`.
