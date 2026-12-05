# Project Migration Guide

Handled by `needsProjectMigration` and `migrateProjectConfig` (`src/lib/projects/project-migration.ts`) inside `ProjectService.openProject`.

## Automatic Safe Upgrade Steps

1. `ProjectService.openProject` validates incoming JSON with `validateProjectConfig`.
2. If `needsProjectMigration(parsed)` is true (`schemaVersion < 2`):
   - `createProjectBackup` saves an immutable `"pre-migration"` checkpoint inside `Projects/<id>/backups/`.
   - `migrateProjectConfig` upgrades top-level project fields (`schemaVersion: 2`, `appVersion`, `lastOpenedAt`, `status: "active"`, `studio`, `projectSettings`) and normalizes `composition` through `normalizeCompositionInput` (`src/lib/composition/schema.ts`), preserving all existing scenes, trims, watermarks, overlays, audio tracks, and animations.
   - `saveProjectSafe` atomically writes upgraded `project.json` and `metadata.json`.
   - `activity.json` logs `"migrated"` with version notes.
