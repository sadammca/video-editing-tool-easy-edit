# Skill: Production Packaging

## Purpose
Produce installers only for platforms that were actually built, installed and tested.

## When to use
Use when enabling Tauri bundling, adding icons, deciding on FFmpeg bundling or writing install instructions.

## Required context
- `docs/release/build-and-installation.md`, `platform-support.md`, `third-party-licenses.md`.
- `scripts/prune-desktop-assets.mjs` and `build:desktop` behaviour.

## Files to inspect
- `src-tauri/tauri.conf.json` (`bundle.active`, icons, identifier, version)
- `src-tauri/Cargo.toml`, `Cargo.lock` (missing today)
- `package.json` scripts, `.nvmrc`

## Implementation instructions
1. Check preconditions: icons present, `Cargo.lock` committed, version consistent in all four files.
2. Run `pnpm build:desktop` and confirm `out/` has no `ffmpeg/` folder and the bundle inlines build target `desktop`.
3. Decide FFmpeg strategy (sidecar vs documented prerequisite); get a licence review before bundling any binary.
4. Build with `pnpm desktop:build` on the target OS only.
5. Install on a clean machine; run Journeys A-D; record OS, artifact and checksum.
6. Update `platform-support.md` after, not before, that evidence exists.

## Coding standards
- No auto-updater and no network calls at launch.
- Do not claim signing or notarisation unless performed.
- Keep version strings single-sourced and tested.

## Testing requirements
- `tests/unit/version-consistency.test.ts` passes.
- Clean-machine install notes recorded.

## Common mistakes
- Shipping `public/ffmpeg` (32 MB wasm) inside the desktop bundle.
- Listing Windows/Linux as supported from a macOS-only run.
- Enabling the Tauri updater plugin.

## Completion checklist
- [ ] Icons and lockfile committed
- [ ] Installer installed on a clean machine
- [ ] Checksums recorded
- [ ] Platform table matches evidence
