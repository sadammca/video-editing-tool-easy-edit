# Media Reference Model

Contract: `src/types/media.ts` (`MediaReference`).

Only metadata and references are stored in project JSON; binary content remains in
the workspace.

| Field | Meaning |
| --- | --- |
| `id` | Stable media ID used by timeline clips and the UI |
| `projectId` | Owning project |
| `name` | Original display name |
| `kind` | `video`, `image` or `audio` |
| `extension` | Lowercase extension |
| `mimeType` | Canonical or validated MIME |
| `sizeBytes` | File size |
| `fingerprint` | Header + identity hash for duplicate detection |
| `sourceKind` | `managed-copy` (browser import) or `external-reference` (future desktop) |
| `workspaceRoot` | Browser root that owns the copy; null for external references |
| `relativePath` | Workspace-relative managed path; null for external references |
| `sourcePath` | Display-safe source location |
| `importedAt` | Import timestamp |
| `lastModifiedMs` | Original file modification time |
| `metadata` | `MediaMetadata`; unknown fields are null |
| `thumbnailPath` | Workspace path or null |
| `availability` | Last persisted availability value |

## Project JSON

`ProjectConfig` stores `mediaItems` and a legacy `media` ID list. Older configs
without `mediaItems` load with an empty list. `schemaVersion` is currently 1.

## Path rules

- All managed paths are built by `managedMediaPath`/`thumbnailPathFor`.
- Paths must pass `assertSafeRelativePath`; `..`, absolute paths and drive paths
  are rejected.
- Project and media IDs are generated locally (`prj_…`, `media_…`, `src_…`).

## Removal

Removing a reference deletes only the project entry. It intentionally leaves the
managed copy and never touches the original user media.
