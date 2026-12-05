# Feature Acceptance Checklist — Video Studio 0.1.0

Environment: macOS 15.x arm64, Chrome (system stable) via Playwright and manual scripts, `pnpm dev` web build. **Desktop (Tauri) was not run.** Results: **PASS** (executed with evidence), **PASS (unit)** (covered by automated unit tests only, not manually exercised), **FAIL -> fixed** (defect found and fixed in Phase 10), **BLOCKED** (disabled/limitation), **NOT RUN**.

Evidence sources: `e2e:` = Playwright test in `tests/e2e/app.spec.ts`; `unit:` = Vitest file; `qa:` = a Phase 10 script run against the real UI (harness in `/tmp/ve`, not committed; steps below are reproducible by hand); `shot:` = screenshot reviewed.

The Phase 10 request defined four journeys (A-D). The original wording was not available to me when writing this, so the journeys below are my mapping of the major user flows. Please confirm they match what you intended.

## Journeys

| ID | Journey | Steps | Expected | Actual | Result | Evidence | Defects |
|----|---------|-------|----------|--------|--------|----------|---------|
| J-A | Image slideshow with audio and text -> MP4 | New project; import 2 PNGs + a 40 s WAV; add to timeline; add text `It's 50% off: now`; Export MP4 720p and 1080p | Progress moves; file downloads; plays; duration ~40 s; text legible | 720p in 14 s, 1080p in 40 s; video track 40.000 s, audio 40.023 s; Chrome playback advances, audio decodes; Quick Look thumbnail and CoreAudio (40.000 s AAC) agree; text rendered exactly | PASS | qa; frame screenshot reviewed | D-01, D-02 fixed |
| J-B | Video clip + watermark -> MP4 | Import `sample.webm` (silent); add to timeline; text watermark `Brand's 100%`; Export MP4 | MP4 of the clip length with watermark | Initially FAILED (`[0:a] matches no streams`); after fix: 3.000 s MP4 in 4.9 s, 1920x1080, plays, watermark visible | PASS after fix | qa; frame screenshot | D-12 fixed (browser); desktop open (F-14) |
| J-C | Project lifecycle | Create, edit, save, reload, backups, rename, duplicate, archive, restore, delete | Persists across reload; original media untouched | All steps pass in the automated flow | PASS | e2e: "manages Phase 08 projects..." | |
| J-D | Missing media and trim persistence | Import, remove source from workspace, detect missing, relink; trim/split video and reload | Missing detected; relink restores; trim persists | Passes | PASS | e2e: "detects missing workspace media and relinks it", "imports video, trims start/end, splits..." | |

## Features

| ID | Feature | Steps | Expected | Actual | Result | Evidence |
|----|---------|-------|----------|--------|--------|----------|
| T-001 | Create project (aspect, resolution, fps) | `/projects` -> New project | Opens `/editor?project=<id>` | Opens editor with timeline | PASS | e2e: "creates a project..." |
| T-002 | Import images/video/audio with validation | Import fixtures; duplicate import | Imported; duplicates detected; invalid rejected | Import and de-duplication pass; validation rules unit-tested | PASS | e2e: "imports, persists and de-duplicates"; unit: media-validation, media-import |
| T-003 | Media library selected-item footer | Select item | Shows Available badge and action buttons, icon-only delete, no detail lines | As specified | PASS | code review + unit/e2e suites (no screenshot retaken this phase) |
| T-004 | Image timeline editing | Add images, select clips | Clips appear in timeline | Pass | PASS | e2e: Phase 05 workflow; unit: timeline, composition |
| T-005 | Image animations and transitions | Select image -> Animation & Transitions | Presets and transitions available; preview animation | Panel present; presets unit-tested; transition rendering verified in export (second scene appears at 4-7 s with fade) | PASS (partial: not every preset exercised) | e2e; unit: composition; qa pixel sampling |
| T-006 | Video trim, split, speed | Import video; trim start/end; split; reload | Trim persists | Pass | PASS | e2e: "imports video, trims..."; unit: trimming |
| T-007 | Audio clip volume/fades/trim | Add audio; edit | Applied in preview and export | Audio included in export (verified durations); individual controls not manually exercised | PASS (unit) + export audio verified | unit: composition; qa |
| T-008 | Text overlay | Add text; edit content | In preview and export | Pass, including apostrophes, `%`, colon | PASS | e2e; qa frame |
| T-009 | Shape overlays | Rectangle/circle drag, resize, recolour, no fill | Works | Pass (test added outside this phase; not independently reviewed) | PASS | e2e: "rectangles and circles..." |
| T-010 | Logo and branding | Add logo | Logo control appears and persists | Control present; export with a logo not run | PASS (UI) / NOT RUN (export) | e2e |
| T-011 | Watermark text + preset + persistence | Add text watermark; save preset; reload | Preview + persists | Pass; watermark rendered in export (J-B) | PASS | e2e; qa |
| T-012 | Batch watermark | Open batch dialog in browser | Disabled with reason | Disabled via `compositionOnly` | BLOCKED (desktop only) | unit/e2e UI test |
| T-013 | Background and fit | Background tool | Reset button, settings | Pass | PASS | e2e |
| T-014 | Preview playback | Play/Pause | Playhead advances | Pass | PASS | e2e |
| T-015 | Export MP4 (browser) | See J-A | See J-A | See J-A | PASS | qa; e2e: real MP4 download test |
| T-016 | Export MOV (browser) | Format MOV, 720p, 40 s | Valid MOV, ~40 s | 18 s render; video track 40.000 s, audio 40.023 s | PASS | qa; MP4 box parse |
| T-017 | Export WebM (browser) | Format WebM | A playable WebM | Always crashed: `RuntimeError: memory access out of bounds` (VP9 in ffmpeg.wasm), 10 VP9 option sets tried; VP8 works | FAIL -> disabled and labelled | qa; D-08; e2e: "marks WebM as unavailable" |
| T-018 | Export cancel (browser) | Start 40 s MP4, cancel at ~3 s (9%) | Stops; no file; dialog back to idle | Dialog returned to idle with Start export; no download | PASS (second export after cancel not run) | qa |
| T-019 | Export pre-flight (missing/empty/invalid) | Unit scenarios | Blocks with issues | Pass | PASS (unit) | unit: export-workflow |
| T-020 | Export on desktop with FFmpeg | `pnpm desktop:dev` | Renders and saves to Exports | Cannot run | NOT RUN | no Rust toolchain |
| T-021 | Backups and restore | Create/restore backup | Pre-restore snapshot; restore works | Pass | PASS | e2e (J-C); unit: project-persistence |
| T-022 | Crash recovery snapshot | Simulate crash | Recovery dialog offers restore | Unit only | PASS (unit) | unit: project-persistence |
| T-023 | Missing media relinking | See J-D | See J-D | Pass | PASS | e2e |
| T-024 | Settings: About, notes | Open `/settings` | Name, version, build, copyright status, licences; truthful notes | Renders as designed | PASS | shot |
| T-025 | Settings defaults persist | Change defaults, reload | (not implemented) | Not saved; page now states so | BLOCKED (documented, F-9) | shot |
| T-026 | Help page accuracy | Open `/help` | Matches implemented behaviour | Was false in 5 places; corrected | FAIL -> fixed | D-09; e2e "settings and help pages render" |
| T-027 | Keyboard shortcuts | Cmd/Ctrl+S, Z, Shift+Z; ruler arrows | Work | Implemented in `editor-toolbar.tsx` and `timeline.tsx`; not exercised by a browser test | PASS (code review) | source |
| T-028 | Accessibility baseline | Script across 6 routes + editor tools + export dialog | No unnamed controls, labelled inputs, title, lang, landmarks | After fixes: 0 unnamed buttons, 0 unlabeled inputs, `main` and one `h1` on every route; Escape closes dialog; focus ring visible | PASS after fixes | qa; D-04, D-05 |
| T-029 | Version consistency | Unit | Four files agree | Pass | PASS | unit: version-consistency |
| T-030 | Desktop static build | `pnpm build:desktop` | Static `out/`, no ffmpeg.wasm, build target "desktop" | Built; `out/` 1.6 MB; bundle inlines `"desktop"` | PASS | build output; bundle inspection |
| T-031 | Missing icons | Request `/favicon.ico` | 200 | 404 | FAIL (open, F-10) | qa (only console error observed) |
| T-032 | Clean install from lockfile | Fresh clone + `pnpm install` | Works | Not run in a fresh directory | NOT RUN | |
| T-033 | Safari/Firefox/Edge, Windows, Linux | — | — | Not tested | NOT RUN | |
| T-034 | 4K / >5-minute browser export | — | Warns; may fail | Warning logic unit-tested; no render attempted | NOT RUN | unit: browser-render-args |

## Regression run

| Command | Result |
|---------|--------|
| `pnpm typecheck` | Pass (0 errors) |
| `pnpm lint` | 0 errors; warnings are `<img>` usage (see audit for the final count) |
| `pnpm test` | See final-release-audit for the final numbers |
| `pnpm test:e2e` | 11/11 passed excluding `tmp-export-probe.spec.ts`, a temporary probe spec created outside this phase |
| `pnpm build` | Pass |
| `pnpm build:desktop` | Pass |
| `pnpm audit` | No known vulnerabilities |
| `pnpm rust:check`, `pnpm rust:test` | **NOT RUN** (no Rust toolchain) |
