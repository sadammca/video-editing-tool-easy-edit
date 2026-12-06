# Known Limitations — Easy Editing 0.1.0

Status of each item: **Open** (not fixed), **Fixed** (fixed in this phase, with evidence), **Unverified** (could not be tested here).

## Release-blocking

| ID | Limitation | Status |
|----|------------|--------|
| B-1 | Desktop (Tauri/Rust) build has never been compiled or run in this environment: no `cargo`/`rustc`, so `pnpm rust:check`, `pnpm rust:test`, `pnpm desktop:dev` and a desktop export are all unexecuted | **Verified 2026-12-06:** Rust 1.100.1; `pnpm rust:check` / `rust:test` (14 tests) pass; `pnpm desktop:build` produced `Easy Editing.app` + `Easy Editing_0.1.0_aarch64.dmg`; app process launched. Full desktop export journey still owner-local |
| B-2 | Unscoped filesystem commands (security-audit S-1) | Fixed in source; **unit-tested** (`scopes_paths_to_workspace`, files tests) on 2026-12-06 |
| B-3 | Webview controls FFmpeg arguments and output destination (S-2) | Fixed in source; **unit-tested** (`validates_ffmpeg_args`, export destination scope) on 2026-12-06 |
| B-4 | No bundled FFmpeg; the desktop app needs `ffmpeg` on `PATH`; no version check (S-9) | **Mitigated:** PATH policy + minimum **4.4+** + **libx264** check in `export_capabilities` (sidecar still deferred) |
| B-5 | No installers: bundling enabled + icons added; still no produced installer / no `Cargo.lock` | **Closed for macOS arm64 build:** `src-tauri/Cargo.lock` committed; DMG built (unsigned). Notarisation still owner step |
| B-6 | Application licence strategy recorded (proprietary + GPL wasm notices); `[COPYRIGHT_HOLDER]` placeholder remains | Open (owner must name holder); sale limited to source/eval disclosure |
| B-7 | Repository has git; tagged release deferred until owner commits sale-readiness work | Process: tag after sale-readiness commit (`v0.1.0`) |
| B-8 | Phase 09 baselines documented in `docs/phase-09-performance-baselines.md` (measurements only) | Documented |

## Functional

| ID | Limitation | Status |
|----|------------|--------|
| F-1 | Browser export runs on one thread inside the tab. Measured 40 s 720p MP4 with image + text + audio in about 14 s (about 2.9x realtime, wall clock including UI). 1080p and longer timelines are slower; ffmpeg.wasm's heap is about 2 GB, so 4K or very long timelines may fail. The UI shows a warning for 4K, over 5 minutes, or very large pixel-seconds | Documented |
| F-2 | The tab must stay open while rendering in the browser. Closing it loses the job | Documented |
| F-3 | Browser export cannot be resumed; cancel discards partial output | Documented |
| F-4 | Batch watermark requires the desktop renderer; it is disabled in the browser | Documented |
| F-5 | Multi-scene timelines assume scenes start at 0 and are chained back to back; per-clip `startMs` gaps between image scenes are not reproduced by the export chain | Fixed in visual layer `setpts` offsets; regression in `export-workflow.test.ts` |
| F-6 | **WebM export is not available in the browser.** The VP9 encoder in `@ffmpeg/core` 0.12.10 crashes (`RuntimeError: memory access out of bounds`) on the first frame for every option set tried; VP8 and H.264 work. The dialog lists "WebM · VP9 (not available here)" as disabled. Desktop offers WebM when PATH FFmpeg has `libvpx-vp9` (detected on sale-readiness machine) | Documented (defect D-08); desktop encoder presence verified |
| F-7 | 4K browser export and QuickTime Player itself were not tested (see final-release-audit for what was measured: MP4 720p/1080p, MOV 720p, Chrome playback, macOS Quick Look and CoreAudio checks) | Unverified |
| F-8 | The browser build keeps projects in OPFS (or a chosen folder). Clearing site data deletes them. Use backups or a chosen folder for important work | Documented |
| F-9 | Settings "Project defaults" (resolution, frame rate) and the reduce-motion switch are not saved and do not affect new projects. The page now says so | Fixed (localStorage prefs + wired New project / reduce-motion CSS) |
| F-10 | No application icon or favicon (`/favicon.ico` returns 404) | Fixed (`/favicon.svg`, `/favicon.png`, Tauri icon set) |
| F-11 | No automatic updates and no in-app update check by design (local-first) | By design |
| F-12 | Keyboard shortcuts are limited: Cmd/Ctrl+S, Cmd/Ctrl+Z, Cmd/Ctrl+Shift+Z and the timeline playhead arrows (see user guide). No Ctrl+Y | Documented |
| F-13 | There is no performance settings screen (no proxy/cache/quality toggles) | Documented |
| F-14 | **Video clips without an audio track fail to export on desktop.** The render plan references `[N:a]` unless `clip.hasAudioStream === false`. Browser probes inputs (D-12); desktop uses `probe_has_audio_stream` + adapter | Fixed in source; **compiled**; `ffprobe` on `tests/fixtures/sample.webm` returns no audio streams (expected). Full desktop silent-video export journey still owner-local |
| F-15 | Windows `explorer /select,` may report failure although the folder opens (unverified) | Unverified |

## Fixed in Phase 10 (with evidence)

| ID | Defect | Evidence |
|----|--------|----------|
| D-01 | A 40 s project exported a video track of only 4 s while audio/container were 40 s (`overlay ... shortest=1` truncation plus a 1 ms xfade) | Re-export: video track 40.000 s, audio 40.023 s (MP4 box parse); per-second pixel sampling shows the second scene at 4-7 s with a transition; regression test in `tests/unit/export-workflow.test.ts` |
| D-02 | Overlay/watermark text containing an apostrophe failed the whole export; `%` rendered nothing; newlines printed `n` | ffmpeg.wasm experiment (exit code 1 before, 0 after), real UI export of `It's 50% off: now` rendered correctly, `tests/unit/drawtext-escaping.test.ts` |
| D-03 | Desktop build reported "Build: web" and every build reported "Channel: development": `getPublicEnv` used dynamic `process.env[key]`, which Next.js does not inline in client bundles | `src/config/env.ts` now uses static `process.env.NAME` references and `next.config.ts` sets `NEXT_PUBLIC_BUILD_TARGET`. Verified by inspecting both bundles: desktop inlines `"desktop"`, web inlines `"web"`; `tests/unit/public-env.test.ts` |
| D-04 | Slider thumbs had no accessible name (2 in the default editor view, 8 in the Audio panel) | Accessibility script: 0 unlabeled controls after the fix |
| D-05 | Editor had no `<main>` landmark and no `<h1>` | Accessibility script: 1 `main`, 1 `h1` after the fix |
| D-06 | Settings said "Video rendering, trimming and export remain disabled" (false) and "Defaults applied to newly created projects" (false) | Text corrected |
| D-07 | Desktop bundle would include a 32 MB ffmpeg.wasm that it never uses | `out/` shrank from 33 MB to 1.6 MB via `prune-desktop-assets.mjs` |
| D-08 | Browser WebM export always failed (VP9 wasm crash) while the dialog offered it | Reproduced with isolated ffmpeg.wasm runs (10 different VP9 option sets, including crf/bitrate, realtime/good, cpu-used, threads, tiles, row-mt, all crash on the first frame; VP8 and H.264 succeed). WebM is now disabled in the browser with an explanation; e2e test `browser export marks WebM as unavailable` |
| D-09 | `/help` page said the browser build is a UI preview, projects are not saved, export arrives in later phases, and that Space plays/pauses (no such shortcut exists) | Help copy rewritten to match implemented behaviour and the real shortcuts |
| D-10 | `README.md` said export and the Rust backend were not implemented | README corrected |
| D-11 | Export dialog ignored `supportedFormats` | Dialog now disables unsupported formats and blocks Start export if the project is set to one |
| D-12 | Exporting a video with no audio track failed in the browser (`[0:a] matches no streams`) | Reproduced with `tests/fixtures/sample.webm` (no audio). The browser renderer now probes video inputs and rebuilds the plan with `hasAudioStream: false`; Journey B re-run produced a 3.000 s MP4 that plays; unit tests in `tests/unit/browser-render-args.test.ts` |
