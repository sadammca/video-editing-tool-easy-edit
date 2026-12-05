# Rename, Duplicate, Archive, Restore & Safe Delete

Implemented in `ProjectService` (`src/lib/projects/project-service.ts`), `ProjectsProvider`, and dialogs in `src/features/projects/project-dialogs.tsx`.

- **Rename (`renameProject`, `RenameProjectDialog`)**: Validates the new name, preserves `id` and all media/clip IDs, updates `name`, `composition.projectName`, `metadata.json`, and `recent-projects.json`.
- **Duplicate (`duplicateProject`, `DuplicateProjectDialog`)**: Generates a new `prj_<id>`, creates an independent `Projects/<newId>/` folder, copies `thumbnail.jpg` (or generates a placeholder), clones metadata & composition, and keeps existing source media references without copying large binary video/audio assets.
- **Archive & Restore (`setProjectStatus`)**: Sets `status` to `"archived"` or `"active"` cleanly, preserving all files and backups while separating archived items into the `Archived` dashboard tab.
- **Delete (`deleteProjectSafely`, `DeleteProjectDialog`)**: Displays a confirmation dialog explaining what is removed (`Projects/<id>` only). Verifies prefix boundaries against `layout.projects` and never deletes original source media or exported video outputs.
- **Recent Projects**: Stored in `Workspace-Settings/recent-projects.json`; `listRecentProjects` filters stale missing folders and `clearRecentProjects` empties the list without deleting project files.
