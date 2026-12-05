# Media Testing

## Unit tests

`pnpm test` covers:

- `tests/unit/path.test.ts` — traversal rejection, joins, relative paths, extensions.
- `tests/unit/media-validation.test.ts` — PNG/MP3/WAV signatures, MIME mismatch,
  unsupported/empty/oversized files, canonical MIME.
- `tests/unit/media-import.test.ts` — successful workspace import, thumbnail cache,
  duplicate skip, invalid-file rejection, tracked-only temp cleanup, temp cleanup on
  copy failure. Uses `tests/unit/helpers/memory-file-service.ts`.
- Existing editor/timeline/project tests remain.

## Browser e2e

`pnpm test:e2e` uses Chromium and real OPFS workspace storage:

- Dashboard/project/editor/settings/help smoke tests.
- Import `tests/fixtures/sample.png`, see it in the library, reload the project and
  verify persistence.
- Re-import the same file and verify duplicate skip.
- Remove the reference.
- Delete the exact workspace file for one project, reload, verify "Missing", then
  relink the fixture and verify success.

Fixtures: `tests/fixtures/sample.png` (valid 1×1 PNG), `sample.wav` (valid silence).

## Constraints

- OPFS is used because the FSA picker cannot be automated reliably.
- Tests do not fake metadata/thumbnails; the browser produces real decode results.
- jsdom does not decode media; browser behavior belongs in Playwright.
- E2E tests may share an origin workspace. Each test creates its own project and
  only deletes its own media path.

Run:

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e
pnpm build
```

`pnpm exec playwright install chromium` is required once.
