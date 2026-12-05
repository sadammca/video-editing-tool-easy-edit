# Media Relinking Workflow

Extends Phase 04 `relinkMediaReference` (`src/lib/media/media-relink-service.ts`) with batch project-level detection and relinking in `src/lib/projects/project-relinking-service.ts` and `MissingMediaDialog` (`src/components/editor/missing-media-dialog.tsx`).

## Detection (`detectMissingProjectMedia`)

Checks live availability (`mediaService.checkAvailability`) across all image, video, and audio `mediaItems` and computes where each missing item is referenced (`Background` or timeline clip labels). `EditorShell` updates the toolbar warning badge automatically (`<N> missing`), and clicking it opens `MissingMediaDialog`.

## Replacement Validation & Relinking

- `validateRelinkReplacementType`: Confirms the selected file is a supported format and matches the missing asset's `MediaKind` (`image`, `video`, or `audio`).
- `batchRelinkProjectMedia`: Relinks one or multiple missing files against selected `MediaSource` replacements (filename matching for batch selection or per-row file selection), preserving `existing.id`, refreshing metadata and thumbnails, saving updated `mediaItems` to the project, and never modifying original source files.
