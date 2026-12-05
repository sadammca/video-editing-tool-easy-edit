# Project Dashboard

Implemented across `src/features/projects/dashboard-overview.tsx`, `src/features/projects/projects-overview.tsx`, `src/features/projects/projects-grid.tsx` (`ManagedProjectsBrowser`), and `src/features/projects/project-card.tsx`.

## Features

- **Project Cards (`ProjectCard`)**: Render local SVG/JPEG thumbnails via `service.files.readBinaryFile` (with Blob URL cleanup on unmount), project name, `Active` / `Archived` / `Recovery` badges, aspect ratio, resolution, FPS, duration, modified/created timestamps, workspace location, and an actions dropdown (`Open`, `Rename`, `Duplicate`, `Backups & restore`, `Archive` / `Restore`, `Delete`).
- **Sections**: Tabs for `Recent Projects`, `All Projects`, and `Archived`.
- **Search & Sort**: Case-insensitive search by project name; sorting by `recently-opened`, `recently-modified`, `name-asc`, `name-desc`, and `created`.
- **Performance**: `ProjectsProvider` (`src/features/projects/projects-provider.tsx`) reads `metadata.json` summaries first via `ProjectRepository.listSummaries()` instead of hydrating every full composition on mount.
- **States**: Explicit skeleton loading grid, empty state (`EmptyProjects`), filter empty state, error banners, crash recovery notice bar, and `.json` file import button (`Open project file`).
