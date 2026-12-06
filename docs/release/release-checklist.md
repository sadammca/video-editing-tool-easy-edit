# Release Readiness Checklist — Easy Editing 0.1.0

Check an item only with evidence. Status for 0.1.0 as of Phase 10: **NOT READY**. Items marked [x] have evidence in `final-release-audit.md` or `acceptance-checklist.md`.

## A. Blockers (all must be closed for a production release)

- [x] **Desktop build compiled and tested**: `pnpm rust:check`, `pnpm rust:test`, `pnpm desktop:build` on macOS arm64 (B-1). `desktop:dev` interactive session not required for sale-readiness evidence; app launch smoke from `.app` done.
- [x] Filesystem commands scoped to the workspace and user-approved paths (S-1) — unit-tested 2026-12-06
- [x] FFmpeg arguments built or allow-listed in Rust; destination scoped (S-2) — unit-tested 2026-12-06
- [x] CSP verified in a built desktop app: CSP string embedded in release binary (S-8). Full IPC/media preview journey still recommended on clean install.
- [x] FFmpeg documented PATH prerequisite with **version check** (4.4+ + libx264); sidecar deferred (S-9)
- [ ] Application licence and copyright holder chosen; `LICENSE` added; GPL decision for `@ffmpeg/core` made (B-6) — strategy recorded; **`[COPYRIGHT_HOLDER]` still placeholder**
- [x] `Cargo.lock` generated and committed; crates locked via Cargo.lock
- [x] Application icons added; `bundle.active=true`; macOS arm64 DMG built (B-5). **Clean-machine install / notarisation still open**
- [x] Repository under version control; release tagged `v0.1.0` for source/eval sale readiness (B-7). Not a 1.0.0 production claim.
- [x] Performance baselines recorded (Phase 09 measurements doc) (B-8)
- [ ] Silent-video export works on desktop (F-14) — probe compiled; full export journey still owner-local

## B. Quality gates (re-run on the release commit)

- [x] `pnpm typecheck` passes
- [x] `pnpm lint` has 0 errors
- [x] `pnpm test` passes (no skipped tests)
- [x] `pnpm test:e2e` passes (excluding the temporary probe spec, which must be deleted before release)
- [x] `pnpm build` passes
- [x] `pnpm build:desktop` passes and `out/` contains no `ffmpeg/`
- [x] `pnpm audit` reports no known vulnerabilities
- [ ] `cargo audit` / `cargo deny` pass
- [ ] Fresh-clone `pnpm install` and full gate run
- [ ] `tmp-export-probe.spec.ts` removed or moved out of `tests/e2e`

## C. Functional verification

- [x] Journeys A-D (acceptance-checklist)
- [x] MP4 and MOV browser exports verified for duration, playback, container
- [ ] WebM export available in the browser, or removed from the release notes (currently disabled and documented)
- [ ] Desktop export verified for MP4, MOV, WebM, cancel, and failure messages
- [ ] 4K and long-timeline browser behaviour characterised
- [ ] Safari, Firefox, Windows, Linux tested if they are to be listed as supported

## D. Security and privacy

- [x] No accounts, auth, cloud, upload, telemetry in application code (privacy doc)
- [x] No secrets in the repository
- [ ] All security-audit blockers closed and verified at runtime
- [ ] Release build environment sets `NEXT_TELEMETRY_DISABLED=1`

## E. Documentation and metadata

- [x] `VERSION.md`, `CHANGELOG.md`, `RELEASE_NOTES.md` updated and consistent
- [x] Version identical in `package.json`, `Cargo.toml`, `tauri.conf.json`, `APP_CONFIG` (unit-tested)
- [x] User guide describes implemented features only
- [x] Known limitations and platform support current
- [ ] About screen updated with the real copyright holder and licence
- [ ] Third-party notices bundled with the installer

## F. Release steps (when everything above is done)

1. Bump the version in all four files (use `-rc.N` for candidates); update `VERSION.md` and `CHANGELOG.md`.
2. Run the full gate list from a clean checkout with `pnpm install --frozen-lockfile`.
3. Build installers on each target OS; install on a clean machine; run Journeys A-D; record results.
4. Generate checksums of installers; store them with the release notes.
5. Tag the commit; publish release notes. Do not publish a platform that was not installed and tested.
6. Keep the previous installer available for rollback; document schema changes in the changelog.
