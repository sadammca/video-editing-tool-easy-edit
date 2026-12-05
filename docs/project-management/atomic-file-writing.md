# Atomic File Writing

Safe write semantics prevent partial writes, JSON corruption, or disk-full failures from destroying the last valid project.

## Frontend Verification Protocol (`saveProjectSafe`)

1. Validate `ProjectConfig` via `validateProjectConfig` (`project-validator.ts`) before any write.
2. Serialize and verify round-trip JSON parsing (`JSON.parse(serialized)`).
3. Clean stale `.tmp` files inside `Projects/<id>/`.
4. Write to a unique temporary file `project.json.tmp.<nonce>` and read it back to verify byte/string equality (`writeVerifiedTempThenReplace`).
5. Retain the previous valid `project.json` payload in memory during replacement; if replacing `project.json` fails (e.g., `ENOSPC`, permission error, truncated write), restore the previous valid payload and propagate the error cleanly.
6. Delete temporary files in a `finally` block and update `metadata.json` independently so metadata failure never invalidates a committed save.

## Desktop Rust Implementation (`src-tauri/src/storage/mod.rs`)

`write_atomic_bytes` / `write_atomic_text` write to a unique sibling `.tmp` file (`temp_sibling_path`), call `file.flush()` and `file.sync_all()`, close the handle, and execute OS `fs::rename`, cleaning up the temp file if any step fails.
