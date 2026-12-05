# Image Animation Engine

## Implementation Notes

- **Core Module**: `src/lib/composition/animation.ts`.
- **Ken Burns Presets**: `ken-burns-in`, `ken-burns-out`, `pan-left`, `pan-right`, `pan-up`, `pan-down`, and `custom-pan-zoom` (`startScale`, `endScale`, `startX`, `endX`, `startY`, `endY`). Pan presets use `112%` scale with `±5%` pan bounds so edges are never exposed.
- **Motion Presets**: `fade-in`, `fade-out`, `slide-in`, `slide-out`, `scale-in`, `scale-out`.
- **Determinism**: `animationProgress(clip, localTimeMs)` and `applyAnimation(base, animation, progress)` compute transforms purely from composition parameters and local clip time—no CSS `@keyframes` or CSS transitions are used as source of truth.
- **Controls**: Available in both `ImageInspector` and `EffectsInspector` (`src/components/editor/properties-panel.tsx`), including duration, speed (`0.25×`–`3×`), easing (`linear`, `ease-in`, `ease-out`, `ease-in-out`), preview (`PLAY` action), and `resetAnimation`.

## Error Handling

- Non-positive speed or negative duration inputs are clamped safely in `normalizeCompositionInput` and `animationProgress`.
- `validateComposition` flags `invalid-animation-speed` if `speed <= 0`.

## Testing Guidance

- `tests/unit/composition.test.ts` verifies every animation preset across start/mid/end timestamps, seeking repeatability, custom pan/zoom math, easing curves, and `resetAnimation`.
