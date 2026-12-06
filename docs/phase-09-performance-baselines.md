# Phase 09 — Performance baselines (sale readiness)

**Status:** Baselines recorded from Phase 10 audit measurements (single machine).  
These are **not** pass/fail budgets yet; they are the first documented numbers so future work can compare.

Environment: macOS 15.x arm64, Chrome, ffmpeg.wasm single-thread (browser), Node/pnpm as in `final-release-audit.md`.

## 1. Browser export (wall clock)

| Scenario | Result | Notes |
|----------|--------|-------|
| 40 s, 1280×720, MP4, 30 fps (image + text + audio) | ~14 s (~2.9× realtime) | Two runs ≈ 14 s; ~824 KB |
| 40 s, 1280×720, MOV | ~18 s | ~819 KB |
| 40 s, 1920×1080, MP4 | ~40 s | ~995 KB |
| 3 s silent video + watermark, 1080p MP4 | ~4.9 s | ~261 KB |
| e2e image + audio 720p MP4 | ~3.8–4.7 s test duration | Automated |
| WebM VP9 | Fails (~1 s) | Disabled in browser (D-08) |

## 2. Tooling suite

| Suite | Typical duration |
|-------|------------------|
| Unit tests (`pnpm test`) | ~2–3 s |
| E2E (11 tests, Chromium) | ~7.5 s |
| Desktop static `out/` after prune | ~1.6 MB (no wasm) |

## 3. Editor interaction (not measured)

Track in a follow-up: playhead scrub FPS, Object URL count under 50-clip timelines, memory after 10-minute session. Preview already windowed via `collectNeededMediaIds` / `useMediaPreviewUrls` (see `docs/performance-optimization.md`).

## 4. Suggested budgets (targets for a future Phase 09 gate)

| Metric | Suggested budget |
|--------|------------------|
| 40 s 720p browser MP4 | ≤ 20 s wall clock on reference Mac |
| Unit suite | ≤ 10 s |
| E2E core suite | ≤ 60 s |
| Desktop bundle without wasm | ≤ 5 MB frontend `out/` |

## 5. Proxy / performance path (not implemented)

No proxy media generation or quality toggles exist (F-13). Next feature work after sale blockers: optional half-resolution preview proxies for long HD timelines.
