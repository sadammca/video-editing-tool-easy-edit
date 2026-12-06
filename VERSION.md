# Version

**Current version: 0.1.0** (pre-release, not a production release)

## Single source of truth

The version appears in four places that must always agree:

| File | Field |
|------|-------|
| `package.json` | `version` |
| `src-tauri/Cargo.toml` | `[package] version` |
| `src-tauri/tauri.conf.json` | `version` |
| `src/config/app.ts` | `APP_CONFIG.version` |

`tests/unit/version-consistency.test.ts` fails if they diverge or if this file or `CHANGELOG.md` do not mention the version.

## Scheme

Semantic Versioning 2.0.0 (`MAJOR.MINOR.PATCH`, optional `-rc.N` / `-beta.N` suffix).

- While below 1.0.0, minor bumps may contain breaking changes.
- A release candidate is `X.Y.Z-rc.N`, set in all four files at once.
- **1.0.0 requires** every blocker in `docs/release/release-checklist.md` to be closed. Today the status is NOT READY (see `docs/release/final-release-audit.md`).

## Where it is shown

Settings -> "About Easy Editing" shows the version, build target (web or desktop) and channel. `app_info` in the Rust backend reports the Cargo package version on desktop (compiled in sale-readiness pass).

## History

| Version | Notes |
|---------|-------|
| 0.1.0 | Phases 01-10 plus sale-readiness desktop verify (`CHANGELOG.md`, `docs/SALE-READINESS.md`). Tag `v0.1.0` marks source/eval sale readiness, not a 1.0.0 production release. |
