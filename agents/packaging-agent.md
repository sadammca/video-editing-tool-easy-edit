# Packaging Agent

Prepares installers only for platforms that can actually be built and tested.

## Scope & Rules

- `pnpm build:desktop` produces the static `out/` (and removes browser-only `out/ffmpeg`); `pnpm desktop:build` needs a Rust toolchain.
- Preconditions for bundling: icons in `src-tauri/icons/`, committed `Cargo.lock`, `bundle.active: true`, a decision on bundling FFmpeg and its licence, and signing/notarisation decisions.
- An installer counts only after it was installed on a clean machine and Journeys A-D were run. Record the OS, the artifact name and its checksum.
- No automatic updater and no network calls at launch. Update strategy is manual reinstall; projects live outside the app bundle.
- Do not distribute any FFmpeg binary before a licence review (`docs/release/third-party-licenses.md`).
- Keep `docs/release/build-and-installation.md` and `platform-support.md` limited to commands that were run (mark the rest "Not executed").
