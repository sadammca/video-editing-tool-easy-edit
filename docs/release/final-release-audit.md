# Final Release Audit — Video Studio 0.1.0 (Phase 10)

Date: 2026-12-05. Environment: macOS 15.x (Darwin 24.6.0) arm64, Node v24.23.0, pnpm 12.26.0, Chrome (system stable) and Playwright Chromium. **No Rust toolchain, so the desktop app was never compiled or run.**

## Verdict: **NOT READY**

0.1.0 is a usable **pre-release for browser evaluation**. It is not a release candidate for production: there are open security blockers in the desktop shell, the desktop build is unverified, there is no installer, and the licence/copyright position is undecided. Passing builds and tests do not change that (see `release-checklist.md`, section A).

## 1. Method

Earlier phase reports were treated as claims. Features were listed from the code, the real UI was driven with Playwright against `pnpm dev`, and outputs were verified (MP4/MOV track durations parsed from the container, playback in Chrome, frame screenshots reviewed, macOS Quick Look and CoreAudio checks). Defects were isolated with minimal experiments (for example running ffmpeg.wasm directly with candidate arguments) before fixing. Anything that could not be run is marked **unverified**.

Limits of this audit: single machine and browser; the workspace was being edited by another party in parallel during this phase (mid-edit states briefly broke typecheck and the export dialog; all results below are from the final tree); the exact wording of the Phase 10 journeys was not available to me (see `acceptance-checklist.md`).

## 2. Command results (final tree)

| Command | Result |
|---------|--------|
| `pnpm typecheck` | Pass, 0 errors |
| `pnpm lint` | **0 errors, 15 warnings** (8 `<img>` usage warnings; 7 `no-console` warnings from `tests/e2e/tmp-export-probe.spec.ts`, a temporary spec created outside this phase) |
| `pnpm test` | **21 files, 104 tests passed**, none skipped |
| `pnpm test:e2e` | **11 passed** with `--grep-invert "export probe"` (the temporary probe spec was excluded: it is not part of the suite, takes minutes, and was not written for this phase) |
| `pnpm build` | Pass |
| `pnpm build:desktop` | Pass; `out/` is 1.6 MB with no `ffmpeg/` folder |
| `pnpm audit` | No known vulnerabilities |
| `pnpm rust:check`, `pnpm rust:test`, `pnpm desktop:dev`, `pnpm desktop:build` | **Not run** (no toolchain) |
| Fresh-clone `pnpm install` | **Not run** |

## 3. Defects found and fixed (details in `known-limitations.md`)

D-01 truncated export video track (a 40 s project gave a 4 s video track); D-02 apostrophe in text failed export, `%` and newlines wrong; D-03 build target/channel wrong in production bundles; D-04 unnamed sliders; D-05 no editor landmark/heading; D-06 false Settings text; D-07 32 MB wasm in desktop bundle; D-08 browser WebM always crashes (disabled and labelled); D-09 false Help copy; D-10 stale README; D-11 dialog ignored `supportedFormats`; D-12 silent video failed to export in the browser.

Each fix has a regression test or reproducible verification recorded in the acceptance checklist.

## 4. Open defects and risks

Release blockers: B-1 to B-8 and S-1, S-2, S-8, S-9 (`known-limitations.md`, `security-audit.md`). Notably: filesystem commands and FFmpeg arguments are not scoped (S-1, S-2); desktop code never compiled; Phase 09 deliverables and performance baselines do not exist; no version control; no licence; GPL ffmpeg.wasm core distributed by the web build; no icons or installers. Functional: desktop silent-video export (F-14), Settings defaults not saved (F-9), no favicon (F-10).

## 5. Security, privacy, licensing

See `security-audit.md`, `privacy-and-data-handling.md`, `third-party-licenses.md`. In short: no accounts, cloud, upload or third-party requests in the application code; no secrets; `pnpm audit` clean; Next.js build telemetry is enabled on this machine; Rust changes made in this phase are uncompiled and unverified; capabilities do not protect custom commands.

## 6. Performance (measurements only)

**No Phase 09 baselines, budgets or report exist** (`docs/performance-optimization.md` is an 18-line description with no numbers), so nothing could be compared. The following are single-run wall-clock measurements on this machine (Chrome, ffmpeg.wasm single thread, project with images, audio and text; one run each unless noted). They are not baselines.

| Export | Result |
|--------|--------|
| 40 s, 1280x720, MP4, 30 fps | about 14 s (two runs: 14 s, 14 s); file 823,748 B |
| 40 s, 1280x720, MOV | 18 s; 819,255 B |
| 40 s, 1920x1080, MP4 | 40 s; 994,789 B |
| 3 s silent video + watermark, 1920x1080 MP4 | 4.9 s; 261,264 B |
| e2e: image + audio, 720p MP4 | 3.8-4.7 s test duration |
| WebM VP9 | fails within about 1 s (wasm crash) |
| Static desktop bundle | 1.6 MB (33 MB before pruning ffmpeg.wasm) |
| Unit test suite | about 2-3 s; e2e suite about 7.5 s with 11 tests |

Not measured: editor interaction responsiveness, memory use, long timelines, 4K, large video sources, startup time of a production server.

## 7. Accessibility and UX review (no redesign)

Scripted checks on `/`, `/dashboard`, `/projects`, `/settings`, `/help`, the editor (default, Text & Overlays, Audio, Watermark tools) and the export dialog: title and `lang` present, landmarks present, no unnamed buttons/links, no unlabeled inputs, no images without `alt`. Fixed: slider thumbs unnamed (2 in the default editor view, 8 in the Audio panel) and the editor lacking `main`/`h1`. Observed: Escape closes the export dialog; keyboard focus shows a ring (box-shadow) on toolbar controls; destructive and icon-only controls have labels.

Not covered: screen-reader testing, colour-contrast measurement, reduced-motion behaviour (the Settings switch is not wired), zoom/reflow at 200%, keyboard operation of drag-based timeline and shape editing, focus order inside every dialog. UX notes: the editor assumes a desktop viewport (minimum 1024x700); WebM is shown disabled with the reason; the "2 Issues" Next.js dev badge was visible in development and was not investigated.

## 8. Platform, packaging, clean install, updates

Supported (tested): Chrome on macOS arm64 only (`platform-support.md`). No installer exists; none is claimed. Clean-install testing of a fresh clone and any clean-machine install **was not performed**. Update strategy: manual, no updater, no cloud (`build-and-installation.md`).

## 9. Completion report (20 items)

1. **Status:** NOT READY.
2. **Scope audited:** web build in Chrome on macOS arm64; code review of the Tauri/Rust shell without compiling.
3. **Method and evidence:** real UI runs, container parsing, playback and frame checks, minimal experiments (section 1).
4. **Defects found:** 12 fixed (section 3) plus open items (section 4).
5. **Code changed:** render plan (xfade/overlay, drawtext escaping, optional font/preset), browser export service and helpers (silent-video probe), export dialog (format gating, download), `env.ts` and `next.config.ts` (build target), settings/help/README copy, slider primitive, editor landmark, scripts for ffmpeg assets; Rust hardening in `files.rs`, `export.rs`, `projects.rs` (uncompiled).
6. **Tests added:** `browser-render-args`, `drawtext-escaping`, `public-env`, `version-consistency`, regression test in `export-workflow`, three e2e tests (WebM gating, real MP4 download; Phase 10 additions).
7. **Feature acceptance:** `acceptance-checklist.md` (34 rows, with PASS, FAIL -> fixed, BLOCKED and NOT RUN clearly separated).
8. **Journeys A-D:** executed; A and B in the real UI with output verification, C and D via the automated e2e flows (my mapping of the journeys; confirm).
9. **Regression run:** section 2.
10. **Security:** `security-audit.md`; blockers S-1, S-2, S-8, S-9; Rust fixes S-3 to S-7 unverified.
11. **Privacy:** `privacy-and-data-handling.md`; no zero-network claim made; Next.js telemetry noted.
12. **Licensing:** `third-party-licenses.md`; GPL ffmpeg.wasm core, LGPL libvips (server only), FFmpeg not bundled; legal review needed; no copyright holder invented.
13. **Versioning:** 0.1.0 identical in four files, enforced by test; `VERSION.md`; About section added in Settings.
14. **Packaging:** not possible yet (no icons, no `Cargo.lock`, bundling disabled); no installer claimed.
15. **Clean install:** not performed (documented).
16. **Update strategy:** documented, manual only.
17. **Performance:** measurements only; no Phase 09 baselines exist (section 6).
18. **Accessibility/UX:** section 7.
19. **Documentation:** release docs (9 files), user guide (19 guides + index), `VERSION.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, updated `AGENTS.md` and `CODE-REVIEW.md` (the existing file is hyphenated), 5 agents, 5 skills.
20. **Unverified and next step:** all Rust, desktop, other browsers/OS, QuickTime Player GUI, 4K, screen readers, fresh-clone install. Awaiting your approval; no further phase has been started.
