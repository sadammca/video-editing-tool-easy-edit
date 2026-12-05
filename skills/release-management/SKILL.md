# Skill: Release Management

## Purpose
Decide release status honestly and keep version, changelog, notes and checklists consistent.

## When to use
Use when cutting a release candidate, updating release documents, or answering whether the product is ready.

## Required context
- `VERSION.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `docs/release/release-checklist.md`, `known-limitations.md`.

## Files to inspect
- `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, `src/config/app.ts`
- `tests/unit/version-consistency.test.ts`
- `docs/release/final-release-audit.md`

## Implementation instructions
1. Run gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm test:e2e`, `pnpm build`, `pnpm build:desktop`, `pnpm audit`.
2. Walk the release checklist; any unchecked blocker means NOT READY.
3. Update the version in all four files together; add a changelog entry and release notes.
4. Verify the About screen, Help page and README against current behaviour.
5. Write the verdict with reasons; do not start another phase without explicit approval.

## Coding standards
- Do not invent copyright, licence or legal text.
- Do not upgrade dependencies as part of a release.
- Use exact numbers from command output.

## Testing requirements
- Version consistency test must pass.
- All gates re-run on the final tree.

## Common mistakes
- Calling the build 'ready' because it compiles.
- Leaving temporary probe tests in `tests/e2e`.
- Publishing a platform that was not installed and tested.

## Completion checklist
- [ ] Version identical everywhere
- [ ] Changelog and release notes updated
- [ ] Verdict stated with blockers listed
- [ ] Approval requested before further work
