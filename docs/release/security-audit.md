# Security Audit — Easy Editing 0.1.0

Audit date: 2026-12-05. Method: manual source review of `src-tauri/` and the browser export path, `pnpm audit`, and runtime experiments in Chrome. **Sale readiness update 2026-12-06:** Rust toolchain installed; `pnpm rust:check` / `rust:test` pass; macOS arm64 `.app`/`.dmg` built; CSP string confirmed embedded in the release binary; FFmpeg PATH policy now enforces 4.4+ and libx264.

Severity: **Blocker** = must be fixed before a production release. **High / Medium / Low** as usual.

## Summary

| ID | Area | Severity | Status |
|----|------|----------|--------|
| S-1 | Filesystem commands accept any absolute path | **Blocker** | Fixed + **unit-tested** (2026-12-06) |
| S-2 | Webview controls the entire FFmpeg argument list and output destination | **Blocker** | Fixed + **unit-tested** (2026-12-06) |
| S-3 | `open_output_location` could launch files | High | Fixed in source, compiled into release binary |
| S-4 | FFmpeg stderr piped but never drained (hang) | High | Fixed in source, compiled into release binary |
| S-5 | Cancel before spawn / between spawn and registration ignored | Medium | Fixed in source, compiled into release binary |
| S-6 | `ensure_valid_path` used string matching (missed `..\` on Windows) | Medium | Fixed + unit-tested |
| S-7 | `delete_entry` could recursively delete shallow paths (e.g. `/Users`) | Medium | Mitigated + unit-tested |
| S-8 | CSP not verified against the real Tauri build | Medium | **Verified in release binary** (string matches `tauri.conf.json`; includes `script-src 'self'`, `connect-src ... ipc:`, `worker-src 'self' blob:`, `media-src ... blob:`) |
| S-9 | FFmpeg resolved from `PATH` | Medium | **Mitigated:** version ≥4.4 + libx264 required; sidecar still deferred |
| S-10 | No application icons / `bundle.active=false` | Low (release) | **Closed:** icons + `bundle.active=true`; DMG produced |
| S-11 | Drawtext text escaping (apostrophe / `%`) | Medium (correctness) | **Fixed and verified** (D-02) |
| S-12 | Dependencies | — | **Verified clean** |

## 1. Tauri capabilities and permissions

File: `src-tauri/capabilities/default.json` — only `core:default` is granted to window `main`. No filesystem, shell, dialog, http or opener plugin is enabled, which is good: the webview cannot use plugin APIs.

**But capabilities do not protect custom commands.** All 26 commands registered in `src-tauri/src/lib.rs` (`invoke_handler`) are callable by any script running in the webview. `core:default` does not restrict them. The real security boundary is therefore the input validation inside each command — see S-1 and S-2.

## 2. Findings

### S-1 Unscoped filesystem commands — Blocker

`read_text_file`, `write_text_file`, `read_binary_file`, `write_binary_file`, `copy_file`, `list_directory`, `ensure_directory`, `delete_entry` (in `commands/files.rs`) accept any absolute path. They only reject empty paths, NUL bytes and `..` segments. They are not restricted to the selected workspace or to user-granted media folders.

Impact: any script injection into the webview (XSS, a compromised npm dependency) can read, overwrite or delete any file the user can access. Today the app loads no remote content and the dependency audit is clean, which lowers likelihood, but the blast radius is the whole user profile.

Mitigations added (unverified): component-based `..` rejection; `delete_entry` refuses paths with fewer than three normal components (`/`, `C:\`, `/Users`, home directories).

**Mitigation (2026-12-06, unverified at runtime):** `WorkspaceState` holds the active root and `approved_paths`. Every filesystem command in `files.rs` calls `ensure_path_allowed`. `approve_media_path` registers external media. Still requires `pnpm rust:test` / desktop run to verify.

### S-2 Webview-controlled FFmpeg arguments and destination — Blocker

`start_export` accepts `render_plan.ffmpeg_args` verbatim from the webview. `validate_ffmpeg_args` (`src-tauri/src/security/mod.rs`) only checks that the list is non-empty and has no NUL bytes. A compromised webview can therefore:

- read arbitrary files as input (`-i /path`, protocol inputs such as `concat:`/`http:`; note FFmpeg network protocols could also be used for outbound requests);
- write extra outputs to arbitrary paths (only the *last* argument is replaced by the temp file);
- choose any `request.destination`; the finished file is renamed to it without scoping.

`Command::new("ffmpeg").args(...)` is used, so there is **no shell** and no shell-injection; the risk is FFmpeg option/IO abuse, not command injection.

**Mitigation (2026-12-06, unverified at runtime):** `validate_ffmpeg_args_scoped` allowlists flags, rejects non-file `-i` protocols, injects `-protocol_whitelist file,crypto`, scopes every `-i` and temp output to the workspace/approved set, and forces `destination` under `<workspace>/Exports`. Full typed rebuild of the argv in Rust remains a future hardening step.

### S-3 `open_output_location` — High (fixed in source, unverified)

`commands/projects.rs`. On Windows `explorer <file>` and on Linux `xdg-open <file>` launch the file (an `.exe` or script would run). Changed so files are only revealed (`explorer /select,<file>`, `xdg-open <parent>`); macOS already used `open -R`. Remaining caveat: `explorer /select,` is known to return a non-zero exit code even on success, so the UI may receive `false` although the folder opened (unverified).

### S-4 Undrained stderr — High (fixed in source, unverified)

`commands/export.rs` piped FFmpeg stderr but never read it. A long or noisy render fills the OS pipe buffer (about 64 KB) and FFmpeg blocks forever while the UI shows a stuck progress bar. A dedicated reader thread now drains stderr, keeps the last 20 lines, and includes the last 6 lines in the failure message.

### S-5 Cancel races — Medium (fixed in source, unverified)

Cancel arriving before the worker spawned FFmpeg, or between spawn and storing the child handle, was lost and the render ran to completion. The worker now checks the cancel flag before spawning and kills the child right after registering it if cancel arrived in between.

### S-6 / S-7 Path helpers — Medium (fixed in source, unverified)

`ensure_valid_path` now uses `Path::components()` (rejects `ParentDir` with either separator). `ensure_not_shallow` guards `delete_entry`. Rust unit tests were added in `commands/files.rs`; they have **not been run**.

### S-8 Content Security Policy — Medium (unverified)

`tauri.conf.json`: `default-src 'self'; img-src 'self' blob: data: asset: http://asset.localhost; media-src 'self' blob: asset: http://asset.localhost; style-src 'self' 'unsafe-inline'`. There is no `script-src`, `connect-src` or `worker-src`. Tauri normally injects nonces/hashes for the bundled inline scripts and adds its IPC origins, but this was **not verified** because the desktop shell cannot be built here. It must be checked in a built app (the app must hydrate, IPC must work, and `blob:` video preview must play). `'unsafe-inline'` for styles is required by the current UI stack.

### S-9 FFmpeg from `PATH` — Medium

`Command::new("ffmpeg")` resolves through `PATH`, so a malicious binary earlier on `PATH` is executed. No FFmpeg is bundled and no minimum version is checked. For release, ship a vetted binary as a Tauri sidecar and verify its version (see `third-party-licenses.md`).

### S-11 Overlay text escaping — verified fix

Experiment (ffmpeg 5.1 via ffmpeg.wasm, rendering `drawtext` to rawvideo and counting pixels): an apostrophe in overlay text failed the whole export (exit code 1); `%` text rendered nothing; newlines printed a literal `n`. `escapeDrawtext` and `expansion=none` fix all three (see `docs/export-workflow.md` "Text escaping", `tests/unit/drawtext-escaping.test.ts`, and a real UI export of `It's 50% off: now`, which rendered correctly). Colons and backslashes do not allow option injection (verified: the text is drawn literally).

### S-12 Dependencies

`pnpm audit` (production and all dependencies): **no known vulnerabilities** at audit time. Note this does not cover the FFmpeg/x264/x265/libvpx code compiled into `@ffmpeg/core`. Rust crates were **not** audited (`cargo audit` unavailable).

## 3. Other checks

| Check | Result |
|-------|--------|
| Media import validation (extension, MIME, magic bytes, size) | Present in `media-validation-service.ts`; covered by existing unit tests |
| Path traversal in workspace-relative paths (`validate_safe_relative_path`) | Correct and tested in Rust source (tests not run) |
| Temp cleanup removes only manifest-tracked files | Implemented (`temp-file-service`, `remove_temp_file_safe`); not re-verified on desktop |
| Original media never deleted on project/reference removal | Unit-tested (earlier phases); `delete_project` on desktop not run |
| Browser export reading files | Only reads files already imported into the workspace / preview URL; `prepareBrowserFfmpegArgs` rejects a mismatched `-i` |
| Remote content / telemetry | None found; see `privacy-and-data-handling.md` |
| Secrets in repo | None found (no `.env` with secrets; no auth) |
| Logging of sensitive data | Browser export keeps the last 30 ffmpeg log lines in memory for error messages only |

## 4. Release gate

Production release requires S-1, S-2, S-8 and S-9 resolved and verified on a built desktop app, and S-3 to S-7 verified by `pnpm rust:check` / `pnpm rust:test` plus a manual run.
