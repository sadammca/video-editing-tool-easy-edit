# Project Schema Versioning

Current project configuration version is `PROJECT_SCHEMA_VERSION = 2` (`src/types/project.ts`), paired cleanly with `COMPOSITION_SCHEMA_VERSION = 3` (`src/types/composition.ts`).

## Version Comparison

- **Schema v1 (Phases 04–07)**: Contained `id`, `name`, `createdAt`, `updatedAt`, `settings`, `media`, `mediaItems`, `composition`, `studio`, and flat legacy arrays.
- **Schema v2 (Phase 08)**: Adds `appVersion`, `lastOpenedAt`, `status` (`"active" | "archived"`), `location`, `thumbnailPath`, `projectSettings` (`defaultBackgroundColor`, `defaultExportFormat`, `defaultExportLocation`, `autosaveIntervalMs`), and `branding` metadata while keeping Phase 05–07 composition structures completely intact.

## Validation Behavior (`validateProjectConfig`)

- Versions `< 0` or `> PROJECT_SCHEMA_VERSION` set `unsupportedVersion = true` and refuse to load silently so newer files are never corrupted by older builds.
- Missing `schemaVersion` emits a migration warning and upgrades via `migrateProjectConfig`.
