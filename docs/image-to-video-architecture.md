# Image-to-Video Architecture

## Overview

Phase 05 implements a unified, local-first Image-to-Video editor inside the single `/editor?project=<id>` route. Both real-time browser preview and desktop FFmpeg export consume one shared composition model (`ProjectComposition`) and deterministic evaluation layer.

## Architecture Layers

```
MediaLibraryPanel / Inspectors / Timeline
                 │
                 ▼
     EditorProvider (Undo/Redo + Autosave)
                 │
                 ▼
    ProjectComposition (src/types/composition.ts)
        ┌────────┴────────┐
        ▼                 ▼
evaluateComposition()   buildRenderPlan()
(PreviewStage.tsx)      (FFmpeg args -> Rust Tauri)
```

## Implementation Notes

- **Single Editor Surface**: `src/components/editor/editor-shell.tsx` hosts `EditorToolbar`, `LeftToolsPanel` (9 tools in `src/features/video-editor/tools.ts`), `MediaLibraryPanel`, `PreviewStage`, `PropertiesPanel`, and `Timeline`.
- **Shared Media Pipeline**: Direct imports in Branding, Background, and Audio inspectors delegate to `importProjectMediaFiles` (`src/lib/media/project-media-import.ts`), which wraps Phase 04 `importMediaSources`.
- **Static Export Compatibility**: Routes remain static-export safe (`?project=<id>` query parameter).

## Error Handling

- Missing projects show an explicit recovery card with a link back to `/projects`.
- Missing media references are surfaced via `MediaAvailability` badges and validation errors before export.
- Desktop-only rendering returns explicit unavailability messages in browser builds without faking output.

## Testing Guidance

- Unit tests: `tests/unit/composition.test.ts`, `tests/unit/editor-store.test.tsx`, `tests/unit/editor-ui.test.tsx`.
- End-to-end tests: `tests/e2e/app.spec.ts` ("editor exposes all Phase 05 tools and completes full Image-to-Video workflow").
