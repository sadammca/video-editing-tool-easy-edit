# Project Settings

Implemented in `ProjectService.updateProjectSettings` (`src/lib/projects/project-service.ts`) and `ProjectSettingsDialog` (`src/components/editor/project-settings-dialog.tsx`), reachable from `EditorToolbar`.

## Editable Settings

- **Project Name**: Updates metadata and composition title while keeping stable project ID.
- **Canvas & Timing**: Aspect ratio (`16:9`, `9:16`, `1:1`, `4:5`, `4:3`), Resolution (`720p`, `1080p`, `1440p`, `4k`), Frame rate (`24`, `25`, `30`, `50`, `60` FPS).
- **Defaults**: Default background color, default export format (`mp4`, `mov`, `webm`), default export folder, and autosave interval (`600ms`–`5000ms`).

## Non-Destructive Resize Behavior

When aspect ratio or resolution changes output dimensions, `ProjectSettingsDialog` displays a warning comparing previous and target canvas dimensions and `ProjectService.updateProjectSettings` automatically creates a `"major-change"` backup first. Existing clip and overlay transforms remain unchanged unless the user explicitly enables **Scale existing overlay/clip X/Y positions proportionally**.
