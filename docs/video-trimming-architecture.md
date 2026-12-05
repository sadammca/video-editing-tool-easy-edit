# Video Trimming Architecture

## Overview

Phase 07 integrates non-destructive video trimming and clip editing directly into the single `/editor?project=<id>` surface (`src/components/editor/editor-shell.tsx`). Original source video files are never modified; all edits update `VideoClip` metadata inside `ProjectComposition`.

## Architecture

- **Clip Model**: `VideoClip` in `src/types/composition.ts` on `track-videos` (`kind: "video"`).
- **Time & Frame Math**: `src/lib/composition/time.ts` converts integer millisecond timestamps, frame indices, and `playbackSpeed`-scaled source/timeline coordinates.
- **Trimming Operations**: `src/features/trimming/trim-operations.ts` (`trimVideoStart`, `trimVideoEnd`, `resetVideoTrim`, `setVideoPlaybackSpeed`, `splitVideoClip`, `removeVideoSection`, `keepVideoSection`).
- **UI**: `Timeline` (`src/components/timeline/timeline.tsx`) with left/right trim handles, `VideoTrimInspector` (`src/components/editor/video-trim-inspector.tsx`) with visual `VideoTrimBar` (`src/components/editor/video-trim-bar.tsx`), and `VideoLayer` in `PreviewStage` (`src/components/editor/preview-stage.tsx`). Delete/Backspace remove selected clips via `useEditorShortcuts` (`src/features/video-editor/use-editor-shortcuts.ts`).
- **Export**: `buildVideoSceneFilter` and audio sync inside `buildRenderPlan` (`src/lib/export/render-plan.ts`).
