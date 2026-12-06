# Composition Model

## Implementation Notes

- **Types**: `src/types/composition.ts` defines `COMPOSITION_SCHEMA_VERSION = 1` and `ProjectComposition` (`settings`, `background`, `tracks`, `exportSettings`).
- **Tracks**: Default one track per kind (`image`, `audio`, `text`, `shape`, `logo`, `watermark`, `video`) via `createDefaultTracks()`. Schema v2 allows multiple **video** and **audio** tracks (cap 8); see `docs/phases/PHASE-11.md`.
- **Shapes**: `ShapeClip` (`rectangle` / `circle`) has `fill` (`#rrggbb` or `null` for no fill), `stroke`, `strokeWidth`, and a `transform` whose `x` / `y` are the shape centre as an offset from the canvas centre (% of canvas) and `scale` is its width (% of canvas width; rectangles are `0.62` as tall as wide, circles are square). Shapes are dragged and resized directly in `PreviewStage`. Colours are validated as `#rrggbb` in the schema and again in `render-plan.ts` before reaching FFmpeg. Rectangles export with `drawbox`; circles export as an anti-aliased `geq` circle/ring so they are round, with no-fill circles exporting only the ring.
- **Overlap**: `shape` and `watermark` tracks are free-floating (`trackAllowsOverlap` in `src/lib/composition/timeline.ts`), so several shapes can be on screen at once. Other tracks stay strictly sequential.
- **Persistence**: Embedded inside `Projects/<id>/project.json` via `ProjectConfig.composition` (`src/features/projects/project-mapping.ts` and `src/lib/platform/browser/browser-project-store.ts`). Media references store metadata and workspace-relative paths only—never binary media.
- **Migration & Normalization**: `migrateCompositionPayload` and `normalizeCompositionInput` (`src/lib/composition/schema.ts`) migrate legacy `timeline.tracks` structures and clamp malformed values.

## Error Handling

- `parseCompositionJson` falls back to `createDefaultComposition` on corrupted JSON rather than crashing the editor.
- `validateComposition` (`src/lib/composition/validation.ts`) returns structured `{ code, message, clipId }` errors and warnings.

## Testing Guidance

- `tests/unit/composition.test.ts` covers serialization round-trip, legacy `v0` migration, and schema validation.
- `tests/e2e/app.spec.ts` verifies full composition persistence across `page.reload()`.
