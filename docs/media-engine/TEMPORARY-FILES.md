# Temporary Files

Implementation: `src/lib/media/temp-file-service.ts`.

## Manifest

`Temporary/.videostudio-temp.json` records app-created files:

```json
{ "entries": [{ "path": "browser://…/Temporary/import-media_…png", "createdAt": "…" }] }
```

A temp file is tracked **before** it is written. If the app crashes mid-import, a
later cleanup can still identify it.

## Import usage

- Register `Temporary/import-<id>.<ext>`.
- Copy the source into that path.
- Copy to the final `Imports/...` path.
- Delete the temp file and untrack it.
- On error/cancel, delete and untrack best-effort.

## Cleanup

Settings → Temporary files → "Clean temporary files" reads the manifest and:
- deletes only entries listed in the manifest;
- removes successful entries from the manifest;
- keeps failed entries for a later retry;
- never deletes unknown files, imports, thumbnails or projects.

An empty manifest may remain as a zero-entry JSON file. That is intentional and
safe.

Tests: `tests/unit/media-import.test.ts` covers tracked-only cleanup and copy
failure cleanup.
