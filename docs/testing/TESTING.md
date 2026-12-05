# Testing

## Commands

| Command | Scope |
| --- | --- |
| `pnpm typecheck` | TypeScript, no emit |
| `pnpm lint` | ESLint, flat config |
| `pnpm test` | Vitest unit/component tests |
| `pnpm test:e2e` | Playwright against `pnpm dev` |
| `pnpm build` | Next.js production build |
| `pnpm format:check` | Prettier check |

Install the browser once with `pnpm exec playwright install chromium`.

## Unit and component tests (`tests/unit`)

- `format.test.ts` — timecode, resolution and invalid-date formatting.
- `project-validation.test.ts` — name rules and aspect-ratio dimension math.
- `editor-store.test.tsx` — tool/clip selection, zoom/playhead clamping,
  track toggles, inspector patch merging.
- `timeline.test.tsx` — track/clip rendering, clip selection, zoom controls,
  visibility toggle.
- `path.test.ts` — workspace path traversal and extension parsing.
- `media-validation.test.ts` — signatures, MIME, size and unsupported files.
- `media-import.test.ts` — managed import, duplicate skip, temp cleanup and failure
  rollback using an in-memory file service.

Vitest uses jsdom, `tests/setup.ts` and the `@` alias to `src`. Media decoding
belongs in Playwright, because jsdom does not implement image/video/audio decode.

## End-to-end tests (`tests/e2e`)

- Dashboard shell renders with the persisted browser workspace.
- Creating a project navigates to `/editor?project=<id>`.
- The editor exposes all eight tools, preview, timeline and inspector.
- Settings and Help render their sections.
- Media import persists across reload, duplicate imports are skipped and references
  can be removed.
- A deleted workspace media file shows "Missing" and can be relinked with a stable
  media id.

Playwright starts `pnpm dev` automatically on `http://localhost:3000` and reuses
an existing server unless `CI` is set.

## Scope and honesty

- Tests exercise real browser OPFS persistence, file validation, copy, metadata,
  thumbnail generation, preview availability and relinking.
- Export/rendering/trimming remain unimplemented and are not claimed as tested.
- FSA folder selection is not automated; OPFS is the tested browser workspace.
- Native/Tauri behavior cannot be executed without a Rust toolchain; see the
  phase report for the blocked checks.
- Do not mark a command as passing unless it was actually run.
