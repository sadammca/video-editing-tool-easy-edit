# Project Data Model

Defined in `src/types/project.ts` (`PROJECT_SCHEMA_VERSION = 2`) and mapped to editor UI state via `src/features/projects/project-mapping.ts`.

## Key Interfaces

- `ProjectConfig`:
  - Identity & lifecycle: `schemaVersion`, `appVersion`, `id`, `name`, `createdAt`, `updatedAt`, `lastOpenedAt`, `status` (`"active" | "archived"`), `location`, `thumbnailPath`.
  - Canvas & extended settings: `settings` (`width`, `height`, `fps`), `studio` (`aspectRatio`, `resolution`, `fps`), `projectSettings` (`defaultBackgroundColor`, `defaultExportFormat`, `defaultExportLocation`, `autosaveIntervalMs`).
  - Media & Composition: `mediaItems` (`MediaReference[]` metadata only) and `composition` (`ProjectComposition` driving timeline, trimming, overlays, branding, watermarks, audio, animations, and FFmpeg exports without duplicating models).
- `ProjectSummary`: Lightweight dashboard projection stored in `metadata.json`.
- `ProjectBackupEntry`, `ProjectRecoverySnapshot`, `ExportHistoryEntry`, `RecentProjectEntry`, `ProjectActivityLogEntry`.
