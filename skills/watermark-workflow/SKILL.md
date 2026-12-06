---
name: watermark-workflow
description: Extend or debug Easy Editing watermarks (image, logo, text), output-dimension positioning, preview drag/resize, FFmpeg filter rendering, presets, or batch processing.
---

# Watermark & Branding Workflow

## When to Use

Use when modifying watermark clip types, positioning math, preview interaction, presets, batch processing, or watermark FFmpeg export filters.

## Steps

1. Update contracts in `src/types/watermark.ts` and `WatermarkClip` in `src/types/composition.ts`.
2. Update deterministic box calculation in `src/lib/composition/watermark.ts` (`computeWatermarkBox`), normalization in `src/lib/composition/schema.ts`, and validation in `src/lib/composition/validation.ts`.
3. Keep `evaluateComposition` (`src/lib/composition/evaluation.ts`), `WatermarkLayers` (`src/components/editor/preview-stage.tsx`), and `appendWatermarkFilters` (`src/lib/export/render-plan.ts`) synchronized.
4. Keep preset storage in `src/features/watermark/watermark-preset-service.ts` (`Workspace-Settings/watermark-presets.json`) free of binary data.
5. Route batch video jobs through `buildVideoWatermarkRenderPlan` and `runBatchWatermarkJob` (`src/features/watermark/batch-watermark-service.ts`).
6. Verify with `tests/unit/watermark.test.ts` and `tests/unit/watermark-ui.test.tsx`.
