# Scene Transitions

## Implementation Notes

- **Supported Transitions**: `none`, `fade`, `crossfade`, `slide-left`, `slide-right`, and `zoom` (`TransitionType` in `src/types/composition.ts`).
- **Evaluation**: `evaluateTransition` (`src/lib/composition/evaluation.ts`) computes normalized `progress` (`0..1`) during the incoming clip's `[0, durationMs)` window and provides `fromClip` / `fromTransform` for outgoing rendering.
- **Preview & Export Parity**: `TransitionLayers` (`src/components/editor/preview-stage.tsx`) renders incoming/outgoing layers using `progress`; `buildRenderPlan` maps transitions to FFmpeg `xfade` filters.

## Error Handling

- `validateTransitionDuration` (`src/lib/composition/timeline.ts`) clamps transition duration to `Math.min(5000, clip.durationMs, previous.durationMs)` during timeline edits so transitions cannot exceed short clips.
- `validateComposition` emits `transition-too-long` or `invalid-transition` if an unnormalized composition violates bounds.

## Testing Guidance

- `tests/unit/composition.test.ts` tests transition duration clamping on short clips and `crossfade` evaluation mid-transition.
- `tests/unit/export-workflow.test.ts` tests FFmpeg `xfade` filter generation.
