# Watermark Preview Integration

## Implementation Notes

- `evaluateComposition(composition, playheadMs, project.mediaItems)` (`src/lib/composition/evaluation.ts`) returns `frame.watermarks: EvaluatedWatermarkLayer[]`, each containing the resolved `WatermarkBox` (`xPercent`, `yPercent`, `widthPercent`, `heightPercent`).
- `WatermarkLayers` (`src/components/editor/preview-stage.tsx`) renders image, transparent logo, and text watermarks using those exact percentages, applying `opacity`, `rotation`, `flipX`/`flipY`, and CSS `mixBlendMode`.
- **Interactive Controls**: Clicking selects the watermark and switches to the `Watermark` tool; dragging moves it; dragging the bottom-right handle resizes `scale` (or `widthPercent`/`heightPercent` when aspect ratio is unlocked). Locked tracks or locked clips disable pointer editing.
- **Missing Media**: Missing image/logo references render a visible `"Missing watermark"` fallback indicator instead of failing silently.
