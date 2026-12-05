# Watermark Positioning

## Output-Dimension Coordinate System

All watermark positions and sizes are computed against the actual output composition dimensions (`composition.settings.width` × `composition.settings.height`) via `computeWatermarkBox` (`src/lib/composition/watermark.ts`), never the transient browser preview size.

## Predefined & Custom Modes

- **Seven Predefined Alignments (`positionMode: "preset"`)**: `top-left`, `top-center`, `top-right`, `center`, `bottom-left`, `bottom-center`, `bottom-right`, inset by `marginX` and `marginY` (`0..45%`).
- **Custom Positioning (`positionMode: "custom"`)**: Positions the watermark center at `(50 + transform.x)%`, `(50 + transform.y)%` of output canvas dimensions.
- **Interactive Preview Dragging**: Dragging a watermark in `PreviewStage` converts pointer pixel deltas relative to the stage bounding box into output percentage deltas and switches `positionMode` to `"custom"` with coalesced undo history (`wm-<id>-drag`).
