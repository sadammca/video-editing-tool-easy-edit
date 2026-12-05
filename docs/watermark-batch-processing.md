# Watermark Batch Processing

## Optional Batch Workflow

- **UI**: `BatchWatermarkDialog` (`src/components/watermark/batch-watermark-dialog.tsx`), launched from the Watermark Inspector (`Batch…`) without complicating the single-project editor workflow.
- **Orchestrator**: `src/features/watermark/batch-watermark-service.ts` (`createBatchItemsFromFiles`, `runBatchWatermarkJob`, `buildBatchOutputPath`).
- **Shared Renderer**: Uses `buildVideoWatermarkRenderPlan` (`src/lib/export/render-plan.ts`)—sharing `appendWatermarkFilters` and `computeWatermarkBox`—and dispatches jobs sequentially through `ExportService.start` / `getProgress` / `cancel` with `AbortController` support.
- **Browser Honesty**: Browser builds validate file formats and queue items cleanly, disable Start Batch, and explain that FFmpeg video encoding requires the Tauri desktop runtime.
