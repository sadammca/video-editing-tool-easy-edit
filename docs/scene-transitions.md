# Scene Transitions

## Implementation Notes

- **Supported Transitions**: `none`, `cut`, `cross-dissolve`, `fade-black`, `fade-white`, `slide-left`, `slide-right`, `slide-up`, `slide-down`, `zoom-in`, `zoom-out`, `blur`, `wipe`, and `circle-reveal` (`TransitionType` in `src/types/composition.ts`). Legacy ids `fade` / `crossfade` / `zoom` migrate on load.
- **Evaluation**: `resolveTransitions` + `buildClipChannels` / `evaluateVisualLayers` compute transforms, opacity, blur and masks for both image and video clips. Outgoing clips hold their last frame so timeline length and audio sync stay fixed.
- **Preview & Export Parity**: Preview (`preview-stage.tsx`) and export (`visual-layers.ts`) evaluate the same channel expressions.
- **Editing**: `applyTransitionType`, `updateTransition`, and `removeTransition` in `motion-edit.ts` validate adjacency and duration. Timeline boundary markers support click-to-edit and drag-drop from the transition library.

## Error Handling

- `validateTransitionFor` / `clampTransitions` keep durations within `Math.min(MAX_TRANSITION_DURATION_MS, from.durationMs, to.durationMs)`.
- Invalid edits return a message and leave the composition unchanged.

## Testing Guidance

- `tests/unit/motion-transitions.test.ts` covers image/video pairs, invalid durations, and persistence.
- `tests/unit/composition.test.ts` and `tests/unit/export-workflow.test.ts` cover evaluation and render-plan overlays.
