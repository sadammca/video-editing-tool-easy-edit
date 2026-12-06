# Sale readiness — buyer one-pager

**Product:** Easy Editing 0.1.0  
**Verdict:** Pre-release. Browser evaluation path works. Desktop commercial path is coded but **not compiled or installer-tested** in the sale-readiness environment. Not a production warranty.

## What is included

| Capability | Browser | Desktop (source present) |
|------------|---------|---------------------------|
| Local projects, autosave, backups, recovery | Yes | Yes (unverified runtime) |
| Media import (validated) | Yes | Needs native media backend |
| Timeline, trim, text/shapes, watermark, audio | Yes | Yes (UI shared) |
| Preview (`PreviewStage` / composition eval) | Yes | Yes |
| Export MP4 / MOV | ffmpeg.wasm | System FFmpeg |
| Export WebM | Disabled (VP9 wasm crash) | Offered when FFmpeg on PATH |
| Batch watermark | Disabled | Available when export works |
| Icons / favicon | Yes | Bundle icons configured |

## What is not included / not claimed

- Named copyright holder (replace `[COPYRIGHT_HOLDER]` in `LICENSE`)
- Signed installers or notarised macOS/Windows packages produced here
- Cloud accounts, collaboration, auto-updater
- Verified Safari / Firefox / Windows / Linux runs
- GPL-free browser renderer (wasm core is GPL — see `THIRD_PARTY_NOTICES.md`)

## Honest positioning options

1. **Source / asset sale** — sell the repository with this disclosure pack; buyer completes Rust build, licence name, and legal review.
2. **Browser evaluation SKU** — free or low-cost eval; keep GPL notices; do not oversell desktop.
3. **Paid desktop SKU** — after `pnpm rust:test`, `desktop:build`, clean-install, and licence finalisation.

## Proof artifacts to attach for a buyer

1. This file + `docs/WORKING-PROCESS.md`
2. `docs/release/final-release-audit.md` and `known-limitations.md`
3. `docs/release/licence-decision.md` + `LICENSE` + `THIRD_PARTY_NOTICES.md`
4. Demo recipe: `docs/demo/DEMO-PROJECT.md` (duration-verified export instructions)
5. Command gate results from a clean machine: typecheck, lint, test, test:e2e, build

## Owner actions before taking money

1. Fill `[COPYRIGHT_HOLDER]` and complete legal review of GPL web distribution.
2. Install Rust; run `cargo generate-lockfile`; `pnpm rust:check` / `rust:test` / `desktop:build`.
3. Produce and smoke-test an installer on at least one OS.
4. Tag `v0.1.0` only after the above (see `docs/release/build-and-installation.md`).
