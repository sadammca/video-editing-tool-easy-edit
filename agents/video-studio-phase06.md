# Easy Editing Phase 06 Agent Instructions

## Watermark & Branding Invariants

1. **Single Integrated Editor**: Watermarks live on `track-watermarks` (`kind: "watermark"`) inside `/editor?project=<id>`. Never create a separate standalone watermark app.
2. **Output-Canvas Coordinate Parity**: Always calculate watermark coordinates with `computeWatermarkBox` (`src/lib/composition/watermark.ts`) against `composition.settings.width` × `composition.settings.height`. Both `PreviewStage` and `appendWatermarkFilters` must use it.
3. **Simultaneous Watermark Layers**: `normalizeTrack` and `validateComposition` allow overlapping clips on `kind: "watermark"` tracks so multiple watermark layers render simultaneously.
4. **Media References Only**: Project JSON and `Workspace-Settings/watermark-presets.json` store `mediaId` references only, never binary assets.
5. **FFmpeg & Path Safety**: Build FFmpeg watermark filters via `appendWatermarkFilters` into `string[]` arrays; never construct shell commands.
6. **Batch Processing Reuse**: `BatchWatermarkDialog` and `runBatchWatermarkJob` must reuse `buildVideoWatermarkRenderPlan` and `ExportService`, never duplicate rendering logic.
