# Skill: Project Management

## Purpose
Guide implementation and extension of Easy Editing's local-first project dashboard, creation dialog, lifecycle actions (rename, duplicate, archive, restore, delete), project settings, and export history.

## When to use
Use when modifying `/dashboard`, `/projects`, `ProjectsProvider`, `ProjectService`, project cards, project creation, project settings, or export history UI.

## Required context
- Read `AGENTS.md` and `docs/project-management/project-management-overview.md`.
- Inspect `src/types/project.ts`, `src/features/projects/projects-provider.tsx`, and `src/lib/projects/project-service.ts`.

## Implementation instructions
1. Route all lifecycle operations through `ProjectsProvider` and `ProjectService` so `project.json`, `metadata.json`, `recent-projects.json`, and `logs/activity.json` stay synchronized.
2. Keep dashboard listing fast via `ProjectRepository.listSummaries()` and hydrate full compositions only when opening `/editor?project=<id>`.
3. Always confirm deletion via `DeleteProjectDialog` and scope deletes strictly to `Projects/<id>`.
4. Warn and capture a `"major-change"` backup before changing project dimensions or aspect ratio in `ProjectSettingsDialog`.

## Files and modules to inspect
- `src/features/projects/{projects-provider,project-creation-dialog,project-card,projects-grid,project-dialogs,project-mapping}.tsx`
- `src/lib/projects/{project-service,project-history-service,project-thumbnail}.ts`
- `src/components/editor/{project-settings-dialog,export-dialog}.tsx`

## Coding standards
- Use semantic tokens from `src/app/globals.css` and UI primitives from `src/components/ui`.
- Keep state-sync effects free of `react-hooks/set-state-in-effect` violations.
- Preserve existing accessible button labels so toolbar/dialog selectors remain unambiguous.

## Testing requirements
- Update `tests/unit/project-persistence.test.ts`, `tests/unit/project-ui.test.tsx`, and `tests/e2e/app.spec.ts`.
- Run `npm run typecheck`, `npm run lint`, Vitest, static web/desktop builds, and Playwright E2E.

## Common mistakes
- Loading every full `project.json` eagerly on the dashboard.
- Copying large source video/audio files when duplicating a project.
- Deleting workspace `Imports/` or `Exports/` files during project deletion.

## Completion checklist
- [ ] Metadata summaries stay in sync across create/rename/duplicate/archive/restore/delete.
- [ ] Static export (`next build` web & desktop) succeeds without dynamic route segments.
- [ ] Unit, UI, and E2E tests pass.
