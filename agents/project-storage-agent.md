# Project Storage Agent

Responsible for atomic persistence, workspace directory layout, and Tauri 2 Rust storage commands.

## Scope & Rules

- Keep all project data under `Projects/<id>/` using `buildProjectDirectories` (`src/lib/workspace/workspace-layout.ts`).
- Write `project.json` and `metadata.json` through `saveProjectSafe` (`src/lib/projects/project-save-service.ts`) on the frontend and `write_atomic_text` (`src-tauri/src/storage/mod.rs`) in Rust.
- Validate all IDs and workspace paths with `assertSafeRelativePath` and Rust `resolve_within_workspace` / `ensure_valid_path`.
- Never embed base64/binary blobs in `project.json` or invent cloud/auth integrations.
