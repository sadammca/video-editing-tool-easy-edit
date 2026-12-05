# Project Loading

Handled by `ProjectService.openProject` (`src/lib/projects/project-service.ts`), `ProjectsProvider.openProject` / `importProjectFromFile`, and `EditorShell` (`src/components/editor/editor-shell.tsx`).

## Opening Paths

1. **Workspace Cards (Recent / All / Archived)**: Opening `/editor?project=<id>` lazily hydrates full `project.json` via `openProject(id)` when not yet hydrated in memory.
2. **External Project File (`Open project file`)**: `ManagedProjectsBrowser` parses selected `.json` files, validates against `validateProjectConfig`, assigns a safe workspace ID if colliding, and saves cleanly before opening in the editor.

## Validation, Migration & Recovery Check

- Rejects corrupted JSON loudly and checks whether a valid crash recovery snapshot exists for guidance.
- Validates `schemaVersion`, project ID safety (`isSafeRelativePath`), required fields, media reference integrity, and composition compatibility (`validateProjectConfig`).
- Automatically runs `createProjectBackup(..., { reason: "pre-migration" })` and `migrateProjectConfig` before upgrading v1 payloads.
- Updates `lastOpenedAt` and `Workspace-Settings/recent-projects.json`.
- Detects missing media references via `detectMissingProjectMedia` and prompts crash recovery via `RecoveryDialog` when newer valid recovery data exists.
