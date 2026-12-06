# Third-party notices — Easy Editing

This product includes third-party software. Full engineering inventory:
`docs/release/third-party-licenses.md`. Licensing strategy:
`docs/release/licence-decision.md`.

## Browser renderer — ffmpeg.wasm core (GPL-2.0-or-later)

The web build serves `@ffmpeg/core` 0.12.10, a GPL-licensed build of FFmpeg
(configure includes `--enable-gpl` and GPL encoders such as x264/x265).

- Package: `@ffmpeg/core` (npm)
- Copied into `public/ffmpeg/` by `scripts/copy-ffmpeg-core.mjs` at install/build
- Source availability: obtain corresponding source from the `@ffmpeg/core`
  package authors / FFmpeg project; this repository does not modify the core
  binaries beyond copying them for local serving

Wrappers `@ffmpeg/ffmpeg` and `@ffmpeg/util` are MIT-licensed.

The **desktop** static export deliberately removes these wasm assets
(`scripts/prune-desktop-assets.mjs`) and does not distribute this GPL core.

## Desktop renderer — FFmpeg on PATH

Not bundled. If you install FFmpeg yourself, its licence depends on how that
binary was built. Easy Editing does not redistribute it.

## Inter font (SIL Open Font License 1.1)

`public/ffmpeg/fonts/Inter-Regular.ttf` — see
`public/ffmpeg/fonts/Inter-LICENSE.txt`.

## Other production dependencies

Most npm UI/runtime packages are MIT, Apache-2.0, or ISC. See
`docs/release/third-party-licenses.md` for the counted inventory from
`pnpm licenses list`.
