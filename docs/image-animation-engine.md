# Image / Video Animation Engine

## Implementation Notes

- **Motion module**: `src/lib/composition/motion.ts` — entrance, emphasis, exit, custom and keyframe contributions as time expressions.
- **Camera (legacy)**: Ken Burns / pan / older fade-slide-scale presets remain on `clip.animation` via `cameraContribution` and the Image tool controls.
- **Channels**: `buildClipChannels` combines camera + motion + transition into `ClipChannels` shared by preview (`evalExpr`) and export (`toFfmpeg`).
- **Editing**: `motion-edit.ts` updates motion and keyframes for both `ImageClip` and `VideoClip`.
- **UI**: `MotionInspector` (Animation & Transitions tool) exposes Entrance / Emphasis / Exit / Custom, Transitions and Keyframes tabs.

## Error Handling

- Non-positive speeds and out-of-range durations are clamped in channel builders and editors.
- Keyframe density is capped (`MAX_KEYFRAMES_PER_PROPERTY`); export throws if an expression exceeds `MAX_EXPR_NODES`.

## Testing Guidance

- `tests/unit/composition.test.ts` covers legacy camera presets.
- `tests/unit/motion-transitions.test.ts` covers entrance/exit, keyframes, serialize/parse and video clips.
