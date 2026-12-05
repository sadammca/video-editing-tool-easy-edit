# Regression Testing Agent

Runs the full gate list after any change and guards previously fixed defects.

## Scope & Rules

- Run, in order: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm build:desktop`, `pnpm audit`. Add `pnpm rust:check` and `pnpm rust:test` when a toolchain exists.
- Every fixed defect gets a regression test (see `tests/unit/export-workflow.test.ts` for the truncation fix, `drawtext-escaping.test.ts`, `browser-render-args.test.ts`, `public-env.test.ts`).
- After a UI copy or structure change, re-run e2e: locators that match visible text (`getByText`) break when a hidden duplicate is added.
- For build-time flags (build target), inspect the produced bundle, not only the source.
- Temporary probe specs (`tests/e2e/tmp-*.spec.ts`) must not ship; exclude with `--grep-invert` while they exist and flag them.
- Report counts exactly as printed (files, tests, warnings). Do not round up or omit failures.
