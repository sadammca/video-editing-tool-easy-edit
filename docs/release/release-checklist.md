# Release Readiness Checklist — Video Studio 0.1.0

Check an item only with evidence. Status for 0.1.0 as of Phase 10: **NOT READY**. Items marked [x] have evidence in `final-release-audit.md` or `acceptance-checklist.md`.

## A. Blockers (all must be closed for a production release)

- [ ] **Desktop build compiled and tested**: `pnpm rust:check`, `pnpm rust:test`, `pnpm desktop:dev`, `pnpm desktop:build` all run on at least one OS (B-1)
- [ ] Filesystem commands scoped to the workspace and user-approved paths (S-1)
- [ ] FFmpeg arguments built or allow-listed in Rust; destination scoped (S-2)
- [ ] CSP verified in a built desktop app: hydrates, IPC works, media previews play (S-8)
- [ ] FFmpeg shipped as a vetted sidecar (or a documented prerequisite with version check) and its licence reviewed (S-9, third-party-licenses 2.2)
- [ ] Application licence and copyright holder chosen; `LICENSE` added; GPL decision for `@ffmpeg/core` made (B-6)
- [ ] `Cargo.lock` generated and committed; crates inventoried and audited
- [ ] Application icons added; `bundle.active=true`; an installer built **and installed on a clean machine** for each platform claimed (B-5)
- [ ] Repository under version control; release tagged `vX.Y.Z` (B-7)
- [ ] Performance baselines recorded (Phase 09 deliverables missing, B-8) and compared
- [ ] Silent-video export works on desktop (F-14)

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
