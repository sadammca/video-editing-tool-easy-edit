# Watermark Rendering

## FFmpeg Pipeline Integration

Watermarks render through the existing `buildRenderPlan` pipeline (`src/lib/export/render-plan.ts`) via `appendWatermarkFilters`:

- **Image & Transparent Logos**:
  - Normalized to `format=rgba` and scaled via `scale=<widthPx>:-1` (when `preserveAspectRatio`) or `scale=<widthPx>:<heightPx>`.
  - Rotated around center (`rotate=<rad>:ow=rotw(<rad>):oh=roth(<rad>):fillcolor=black@0`) and overlaid using `(overlay_w-widthPx)/2` centering offsets to preserve alpha transparency and match `PreviewStage`.
  - Opacity applied via `colorchannelmixer=aa=<opacity>`; optional blend modes applied with FFmpeg `blend=all_mode=<mode>`.
- **Text Watermarks**:
  - Optional background box (`drawbox`) and outlined text (`drawtext` with `borderw`, `bordercolor`, `fontcolor@alpha`).
- **Timing & Audio Sync**:
  - `enable='between(t,start,end)'` controls visibility per watermark layer while preserving full audio stream synchronization.
