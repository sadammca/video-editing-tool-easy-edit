# Phase 11 — Multi-track Timeline (v0.2.0)

## Goal

Ship a multi-track timeline: addable video/audio tracks, drag-reorder, lock/visibility that stays honest in preview/export, and same-track ripple delete/edit.

## In scope

- Multiple **video** and **audio** tracks (cap 8 of each, including the default)
- Track reorder via `track.order` (higher order paints/mixes above)
- Per-track transitions (adjacency only within the same track)
- Import/add media targets the selected matching-kind track, else lowest-order
- Same-track ripple pack on delete for sequential tracks (image, video, audio, text)
- `locked` remains editor-only; `visible` continues to omit tracks from preview and export

## Out of scope

- Track grouping
- Cross-track linked ripple
- Dragging clips between tracks

## Key code

| Area | Path |
|------|------|
| Schema version | `COMPOSITION_SCHEMA_VERSION = 2` in `src/types/composition.ts` |
| Track CRUD | `addTrack` / `removeTrack` / `reorderTracks` in `src/lib/composition/timeline.ts` |
| Target track | `resolveTargetTrack` / `tracksOfKind` in `src/lib/composition/defaults.ts` |
| Collectors | `videoClips` / `imageClips` in `src/lib/composition/evaluation.ts` |
| Z-order + transitions | `visualBaseZ(clip, trackOrder)`, `listTransitionBoundaries` in `src/lib/composition/transitions.ts` |
| Timeline UI | `src/components/timeline/timeline.tsx` |
| Tests | `tests/unit/multi-track.test.ts` |

## Acceptance

- [x] Add/remove empty video and audio tracks (last-of-kind protected)
- [x] Reorder tracks; preview/export stack by `track.order`
- [x] Transitions only between adjacent clips on the same track
- [x] Audio/text delete packs following clips
- [x] Media library adds to the selected matching track when possible
- [x] Version bumped to 0.2.0 in the four single-sourced files
