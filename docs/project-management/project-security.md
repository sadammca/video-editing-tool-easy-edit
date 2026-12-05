# Project Persistence Security

## Frontend Path & Schema Enforcement

- All workspace and project paths pass through `assertSafeRelativePath` and `isSafeRelativePath` (`src/lib/utilities/path.ts`) to reject `..`, root prefixes, drive letters, and null bytes.
- `validateProjectConfig` rejects invalid JSON shapes, unsupported future schema versions, unsafe project IDs, and embedded `data:` binary payloads inside `mediaItems`.
- `ProjectService.deleteProjectSafely` verifies the target directory resolves strictly under `layout.projects` before calling `deleteEntry`, never deleting imported originals or exported outputs.

## Desktop Tauri 2 & Rust Security (`src-tauri/`)

- `src-tauri/capabilities/default.json` restricts capabilities to core workspace-scoped IPC commands.
- `src-tauri/src/commands/files.rs` validates paths (`ensure_valid_path` rejecting empty strings, `\0`, and `..` traversal segments).
- `src-tauri/src/commands/projects.rs` uses `resolve_within_workspace(&root.join("Projects"), &project_id)` for read/write/delete operations and confirms prefix bounds before `remove_dir_all`.
- `open_output_location` validates path existence and passes arguments directly to `open` / `explorer` / `xdg-open` without invoking shell interpreters.
- Strictly local-first: zero cloud endpoints, zero authentication, zero telemetry uploads.
