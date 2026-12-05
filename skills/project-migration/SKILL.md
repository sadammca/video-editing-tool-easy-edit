# Skill: Project Migration

## Purpose
Safely evolve versioned `ProjectConfig` schemas while preserving backward compatibility with Phase 04–07 compositions and protecting legacy projects with pre-migration backups.

## When to use
Use when bumping `PROJECT_SCHEMA_VERSION`, updating `ProjectConfig`, or extending composition migration paths.

## Required context
- Read `docs/project-management/{project-schema-versioning,project-migration-guide}.md`.
- Inspect `src/lib/projects/project-migration.ts` and `src/lib/composition/schema.ts`.

## Implementation instructions
1. Detect legacy schema versions with `needsProjectMigration(raw)` while blocking newer unsupported versions (`schemaVersion > PROJECT_SCHEMA_VERSION`) in `validateProjectConfig`.
2. Create an automatic `"pre-migration"` backup inside `Projects/<id>/backups/` before committing an upgraded schema in `ProjectService.openProject`.
3. Normalize embedded compositions via `normalizeCompositionInput` so scenes, video trims, watermarks, overlays, animations, transitions, and export settings upgrade intact.
4. Record a `"migrated"` event in `logs/activity.json` and save atomically via `saveProjectSafe`.

## Files and modules to inspect
- `src/types/project.ts` (`PROJECT_SCHEMA_VERSION`)
- `src/lib/projects/{project-validator,project-migration,project-service}.ts`
- `src/lib/composition/schema.ts`

## Coding standards
- Keep legacy fields (`media`, `tracks`, `overlays`, `watermark`, `audio`, `exportDefaults`) normalized gracefully rather than throwing away older project metadata.

## Testing requirements
- Test v1 project opening/upgrading + pre-migration backup creation and v99 unsupported rejection in `tests/unit/project-persistence.test.ts`.

## Common mistakes
- Silently overwriting a legacy project without creating a `"pre-migration"` backup first.
- Failing to pass `studio.aspectRatio` / canvas dimensions cleanly into `normalizeCompositionInput`.

## Completion checklist
- [ ] Legacy v1 projects upgrade cleanly to `PROJECT_SCHEMA_VERSION = 2`.
- [ ] Pre-migration backups exist in `Projects/<id>/backups/` before replacement.
- [ ] Unsupported future versions return clear validation errors without data loss.
