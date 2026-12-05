# Project Persistence Performance

- **Metadata-First Dashboard Listing**: `ProjectRepository.listSummaries()` reads tiny per-project `metadata.json` files (`~400B` each) instead of loading every full `project.json` composition into React memory simultaneously.
- **Lazy Editor Hydration**: Full `project.json` payloads and media availability checks are loaded on demand via `openProject(id)` when entering `/editor?project=<id>`.
- **Debounced Autosave & Serialized Queue**: `EditorProvider` debounces composition changes (`900ms` default, configurable up to `5000ms`), and `saveProjectSafe` uses a per-project queue (`enqueueProjectWrite`) to avoid overlapping redundant disk writes.
- **Zero Large Media Duplication**: `duplicateProject`, `createProjectBackup`, and `saveRecoverySnapshot` copy metadata and small JSON/thumbnail assets while referencing existing source media IDs/paths instead of cloning large video/audio files.
- **Checksum Deduplication & Blob Cleanup**: Backups and recovery snapshots hash payloads with `computeChecksum` and skip redundant writes; `ProjectCard` revokes temporary Blob thumbnail URLs cleanly on unmount.
