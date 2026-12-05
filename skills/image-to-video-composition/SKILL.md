---
name: image-to-video-composition
description: Extend or modify the Video Studio composition model, timeline operations, deterministic animations, overlays, audio fades, or synchronized preview.
---

# Image-to-Video Composition Workflow

## When to Use

Use when adding timeline clip types, animation presets, transitions, transform controls, overlays, or preview layers in Video Studio.

## Steps

1. Update shared contracts in `src/types/composition.ts` and defaults/normalization in `src/lib/composition/{defaults,schema}.ts`.
2. Implement pure immutable timeline operations in `src/lib/composition/timeline.ts` (enforcing `boundedDuration`, `normalizeComposition`, and `validateTransitionDuration`).
3. Implement deterministic time-based evaluation in `src/lib/composition/{animation,evaluation}.ts`.
4. Update `PreviewStage` (`src/components/editor/preview-stage.tsx`) to consume `evaluateComposition` without introducing CSS keyframe divergence.
5. Update `buildRenderPlan` (`src/lib/export/render-plan.ts`) so FFmpeg filters match preview behavior.
6. Pass `coalesceKey` to `updateComposition` for slider controls so `EditorProvider` groups drags into single undo steps.
7. Add Vitest tests in `tests/unit/composition.test.ts` and `tests/unit/editor-ui.test.tsx`.
