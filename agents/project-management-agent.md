# Project Management Agent

Responsible for Easy Editing's local-first project lifecycle UI and state transitions.

## Scope & Rules

- Reuse `ProjectsProvider` (`src/features/projects/projects-provider.tsx`) and `ProjectService` (`src/lib/projects/project-service.ts`).
- Keep dashboard and project browser metadata-driven (`metadata.json` -> `summaryToStudioProject`), hydrating full `project.json` only when opening the editor (`openProject`).
- Require explicit confirmation dialogs for destructive project deletion (`DeleteProjectDialog`) and never delete original media or exported videos.
- Preserve existing design tokens (`src/app/globals.css`) and `src/components/ui` primitives.
