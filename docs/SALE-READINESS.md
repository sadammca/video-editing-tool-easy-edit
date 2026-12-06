# Sale readiness — buyer one-pager

**Product:** Easy Editing 0.1.0  
**Verdict:** Pre-release. Browser evaluation path works. Desktop macOS arm64 build compiles and bundles; FFmpeg remains a PATH prerequisite. Not a production warranty.

## Active sale package (owner decision)

**Chosen package while `[COPYRIGHT_HOLDER]` remains unset:** source / asset sale + browser evaluation only.

- Do **not** market a finished paid desktop SKU until the copyright holder is named and notarisation / legal review are complete.
- Buyers receive this disclosure pack; they complete legal naming and licence review.

## What is included

| Capability | Browser | Desktop (macOS arm64 verified 2026-12-06) |
|------------|---------|-------------------------------------------|
| Local projects, autosave, backups, recovery | Yes | Yes (UI shared; Rust storage compiled) |
| Media import (validated) | Yes | Needs workspace + approved media paths |
| Timeline, trim, text/shapes, watermark, audio | Yes | Yes |
| Preview (`PreviewStage` / composition eval) | Yes | Yes |
| Export MP4 / MOV | ffmpeg.wasm | System FFmpeg **4.4+ with libx264** on PATH |
| Export WebM | Disabled (VP9 wasm crash) | Offered when PATH FFmpeg has libvpx-vp9 |
| Batch watermark | Disabled | Available when export works |
| Icons / favicon | Yes | Bundle icons; DMG produced |
| Licence / third-party notices in app Resources | N/A | `LICENSE` + `THIRD_PARTY_NOTICES.md` bundled |

## What is not included / not claimed

- Named copyright holder (replace `[COPYRIGHT_HOLDER]` in `LICENSE`)
- Signed / notarised macOS or Windows installers
- Cloud accounts, collaboration, auto-updater
- Verified Safari / Firefox / Windows / Linux runs
- GPL-free browser renderer (wasm core is GPL — see `THIRD_PARTY_NOTICES.md`)
- Bundled FFmpeg sidecar (PATH + version check instead)

## Verification evidence (2026-12-06, macOS 15.7.7 arm64)

| Check | Result |
|-------|--------|
| Rust | 1.100.1; `pnpm rust:check` pass |
| `pnpm rust:test` | 14 passed (security scope, FFmpeg args, version parse, `export_capabilities` vs PATH FFmpeg 9.1) |
| `pnpm desktop:build` | `Easy Editing.app` + `Easy Editing_0.1.0_aarch64.dmg` (~3.2 MiB) |
| App launch smoke | `video-studio` process started from `.app` |
| CSP (S-8) | Release binary embeds configured CSP (`script-src 'self'`, `ipc:` connect, `blob:` media/worker) |
| FFmpeg policy (S-9 / B-4) | Minimum 4.4 + libx264 enforced; WebM gated on libvpx-vp9 |
| Silent-video probe (F-14) | `ffprobe` on `tests/fixtures/sample.webm` reports no audio streams |
| `Cargo.lock` | Generated at `src-tauri/Cargo.lock` |
| Identifier | `com.easyediting.desktop` |
| `pnpm typecheck` / `lint` / `test` / `build` / `audit` | Pass (165 unit tests; lint 0 errors; audit clean) |
| `pnpm test:e2e` | 20 passed (`--grep-invert "export probe"`) |
| Bundle notices | `LICENSE` + `THIRD_PARTY_NOTICES.md` in app Resources |

Installer artifact path (local build tree, not published):  
`src-tauri/target/release/bundle/dmg/Easy Editing_0.1.0_aarch64.dmg`

## Honest positioning options

1. **Source / asset sale** — sell the repository with this disclosure pack; buyer completes licence name and legal review. **Active package.**
2. **Browser evaluation SKU** — free or low-cost eval; keep GPL notices; do not oversell desktop. **Active package.**
3. **Paid desktop SKU** — after `[COPYRIGHT_HOLDER]` is set, notarisation, and clean-machine install of the DMG. **Not yet claimed.**

## Proof artifacts to attach for a buyer

1. This file + `docs/WORKING-PROCESS.md`
2. `docs/release/final-release-audit.md` and `known-limitations.md`
3. `docs/release/licence-decision.md` + `LICENSE` + `THIRD_PARTY_NOTICES.md`
4. Demo recipe: `docs/demo/DEMO-PROJECT.md` (duration-verified export instructions)
5. Command gate results: typecheck, lint, test, test:e2e, build, rust:check, rust:test, desktop:build

## Owner actions before taking money for a paid desktop SKU

1. Fill `[COPYRIGHT_HOLDER]` and complete legal review of GPL web distribution.
2. Notarise / sign the macOS DMG (and produce Windows if claimed).
3. Clean-machine install + Journeys A–D including a desktop silent-video export.
4. Tag `v0.1.0` on the sale-readiness commit (see `docs/release/build-and-installation.md`).
