# Watermark Architecture

## Overview

Phase 06 integrates image, transparent logo, and text watermarking directly into the single `/editor?project=<id>` surface (`src/components/editor/editor-shell.tsx`). Watermarks share the same `ProjectComposition`, `evaluateComposition`, `PreviewStage`, and `buildRenderPlan` pipeline as all other tracks—no separate watermark application or duplicate rendering engine exists.

## Module Map

- **Contracts**: `src/types/watermark.ts`, `src/types/composition.ts` (`WatermarkClip`, `EvaluatedWatermarkLayer`)
- **Pure Coordinate & Validation Logic**: `src/lib/composition/watermark.ts` (`computeWatermarkBox`), `src/lib/composition/validation.ts`
- **Timeline & Evaluation**: `src/lib/composition/timeline.ts` (`addWatermarkClip`, multi-layer support on `track-watermarks`), `src/lib/composition/evaluation.ts`
- **UI**: `src/components/watermark/watermark-inspector.tsx`, `src/components/watermark/batch-watermark-dialog.tsx`, `WatermarkLayers` in `src/components/editor/preview-stage.tsx`
- **Presets & Batch Services**: `src/features/watermark/watermark-preset-service.ts`, `src/features/watermark/batch-watermark-service.ts`
- **FFmpeg Render Plans**: `appendWatermarkFilters` and `buildVideoWatermarkRenderPlan` in `src/lib/export/render-plan.ts`
