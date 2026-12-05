# Logo & Branding

## Implementation Notes

- **Model**: `LogoClip` (`src/types/composition.ts`) supports `mediaId`, `alignment` (`top-left`, `top-center`, `top-right`, `center`, `bottom-left`, `bottom-center`, `bottom-right`), `margin` (`0..20%`), `transform` (`scale`, `opacity`, `rotation`), `startMs`, `durationMs`, `applyToAllScenes`, and `sceneClipIds`.
- **Drag to position**: `positionMode` is `preset` (anchored by `alignment` + `margin`) or `custom`. Dragging a logo in the preview (pointer capture, kept inside the frame) switches it to `custom` and stores the logo centre as `transform.x` / `transform.y` (offsets from the canvas centre, in % of canvas size). Export uses the same values via `logoCustomOverlayCoords` in `render-plan.ts`. Picking a preset in the Position select returns the logo to `preset` mode; locked logos/tracks cannot be dragged. Older projects without `positionMode` load as `preset`.
- **Single-Editor Constraint**: Logos are authored directly inside `LogoInspector` (`src/components/editor/properties-panel.tsx`); there is no separate watermark application (Phase 06 integrates watermark-specific controls here).
- **Preview & Export Parity**: `LogoLayer` in `PreviewStage` and `logoOverlayCoords` in `render-plan.ts` both apply edge-offset percentages so margins do not shrink logo size.

## Error Handling

- `logoVisible` (`src/lib/composition/evaluation.ts`) ensures logos only render within `[startMs, endMs)` and respect `applyToAllScenes` / `sceneClipIds`.
- `validateComposition` checks that the referenced logo exists, is available, and has `kind === "image"`.

## Testing Guidance

- `tests/unit/composition.test.ts` tests `applyToAllScenes` vs per-scene visibility.
- `tests/e2e/app.spec.ts` exercises adding a logo in the Branding tool and verifying scene toggles.
