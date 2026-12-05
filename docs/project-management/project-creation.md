# Project Creation Workflow

`ProjectCreationDialog` (`src/features/projects/project-creation-dialog.tsx`) collects project configuration and creates projects via `ProjectsProvider.createProject` -> `ProjectService.createProject`.

## Fields & Options (`src/features/projects/options.ts`)

- **Project Name**: Validated by `validateProjectDraft` (`src/lib/utilities/project-validation.ts`); rejects empty strings, >80 chars, and illegal path/control characters; warns and blocks duplicate workspace names unless explicitly permitted.
- **Project Location**: Displays the active workspace `Projects/` directory and offers folder switching via `useWorkspace().changeWorkspace()`.
- **Aspect Ratios**: `16:9`, `9:16`, `1:1`, `4:5`, `4:3`.
- **Resolutions**: `720p`, `1080p`, `1440p`, `4k` (`computeDimensions` enforces even encoder-ready pixel bounds).
- **Frame Rates**: `24`, `25`, `30`, `50`, `60` FPS.
- **Thumbnail**: Optional custom `JPG`/`PNG`/`WebP` image or generated dark SVG placeholder (`src/lib/projects/project-thumbnail.ts`).

Each newly created project gets a unique `prj_<uuid>` ID (`src/lib/utilities/id.ts`), standardized subdirectories, initial `project.json` + `metadata.json`, and navigates directly into `/editor?project=<id>`.
