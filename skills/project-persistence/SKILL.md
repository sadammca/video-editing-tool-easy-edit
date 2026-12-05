# Skill: Project Persistence

## Purpose
Ensure safe, atomic, schema-validated project reads and writes across both browser (OPFS/FSA) and Tauri 2 Rust desktop workspaces.

## When to use
Use when modifying `project.json` serialization, `saveProjectSafe`, `EditorProvider` autosave, `BrowserProjectStore`, or `src-tauri/src/commands/{files,projects,workspace}.rs`.

## Required context
- Read `docs/project-management/atomic-file-writing.md`, `project-save-and-autosave.md`, and `project-security.md`.
- Inspect `src/lib/projects/project-save-service.ts`, `src/lib/projects/project-validator.ts`, and `src-tauri/src/storage/mod.rs`.

## Implementation instructions
1. Validate payloads with `validateProjectConfig` and round-trip JSON parsing before writing.
2. Serialize writes per `projectId` via `enqueueProjectWrite` and debounce editor autosave in `EditorProvider`.
3. Write to a unique temporary file, verify readability/contents, preserve the previous valid copy during replacement, and clean up `.tmp` artifacts.
4. Reflect actual failures (`Save failed` / `saveError`) in `EditorToolbar`; never claim a save succeeded on error.

## Files and modules to inspect
- `src/lib/projects/{project-save-service,project-validator}.ts`
- `src/features/video-editor/editor-store.tsx`
- `src/components/editor/{editor-toolbar,editor-shell}.tsx`
- `src-tauri/src/{storage/mod.rs,commands/projects.rs,commands/files.rs,commands/workspace.rs}`

## Coding standards
- Never store binary blobs or `data:` URLs in `project.json`.
- Validate all IDs/paths with `assertSafeRelativePath` and Rust path validators (`resolve_within_workspace`, `ensure_valid_path`).

## Testing requirements
- Verify concurrent saves, disk-full (`ENOSPC`) preservation, and truncated temp-file failures in `tests/unit/project-persistence.test.ts`.
- Verify `saveStatus === "error"` in `tests/unit/project-ui.test.tsx`.

## Common mistakes
- Writing directly over `project.json` without temp verification or rollback.
- Swallowing write errors or clearing `saveError` inaccurately.

## Completion checklist
- [ ] Concurrent overlapping saves never corrupt JSON.
- [ ] Interrupted or failing writes leave the last valid `project.json` intact.
- [ ] Save status badge accurately distinguishes Saved, Saving, Unsaved changes, Save failed, and Recovery available.
