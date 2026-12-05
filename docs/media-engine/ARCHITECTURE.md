# Media Engine Architecture — Phase 04

The media engine keeps all media local. UI code depends on the platform contracts
in `src/types`, never on Tauri or browser storage APIs directly.

## Runtime matrix

| Capability | Browser build | Desktop build |
| --- | --- | --- |
| Workspace | OPFS by default; optional File System Access folder | Native folder (commands not implemented) |
| Project persistence | `Projects/<id>/project.json` in workspace | Native project store (commands not implemented) |
| Import | Copies selected files into `Imports/<kind>/` | Not available in this build |
| Metadata | Browser media elements; unavailable fields stay `null` | Not available in this build |
| Thumbnails | Canvas JPEG cached in workspace | Not available in this build |
| Preview | Blob URL from workspace copy | Not available in this build |
| Export | Disabled | Disabled |

`src-tauri/` contains no Rust backend, so desktop media methods return explicit
unavailable errors/values. They do not fabricate native support.

## Boundaries

- `PlatformService` aggregates workspace, files, projects, media and export.
- `BrowserRuntime` owns OPFS/FSA handles, path confinement and binary I/O.
- `BrowserMediaService` performs browser pick, probe, thumbnail, copy and preview.
- `src/lib/media/*` contains runtime-neutral orchestration: validation, import,
  fingerprints, temp tracking and relinking.
- `src/features/projects` owns persisted project hydration; the media library
  saves updated references through `ProjectsProvider.saveProject`.
- `src/components/media` renders the library, preview and thumbnails.

## Import lifecycle

1. Validate extension, size, MIME and signature.
2. Probe browser-decodable metadata (fields that are unavailable stay null).
3. Fingerprint and skip duplicates.
4. Write a manifest entry, copy to `Temporary/`, then copy to the final import path.
5. Generate and cache a thumbnail when the runtime can decode the file.
6. Remove the tracked temp file and save the media reference in project JSON.

## Honesty rules

- No upload, account, cloud sync or collaboration.
- No fake metadata, thumbnail, export or rendered output.
- Browser metadata gaps are labelled "Not available".
- Removing a reference never deletes the original user file.
- A missing media file is reported as missing, not silently replaced.

See `WORKSPACE.md`, `IMPORT-PIPELINE.md`, `SECURITY.md` and the Phase 04 report.
