# Export History

Integrated into `ExportDialog` (`src/components/editor/export-dialog.tsx`), `ProjectHistoryService` (`src/lib/projects/project-history-service.ts`), and the **Export history** tab in `ProjectSettingsDialog`.

## Recorded Metadata (`Projects/<id>/exports/history.json`)

Each `ExportHistoryEntry` stores:
- `id`, `projectId`, `filename`, `outputPath`
- `exportedAt` timestamp
- `format` (`mp4` / `mov` / `webm`), `width`, `height`, `frameRate`, `durationMs`
- `status` (`"completed" | "failed" | "cancelled"`) and optional `error` string

## Desktop Open Location Action

On desktop builds (`service.exports.openOutputLocation`), the **Open location** button invokes Tauri command `open_output_location` (`src-tauri/src/commands/projects.rs`), which validates non-empty null-free paths and opens Finder/Explorer/xdg-open directly without shell execution. Browser builds disable the button cleanly because web sandboxes cannot launch native file managers. Exported videos outside `Projects/<id>/` are never deleted when a project is deleted.
