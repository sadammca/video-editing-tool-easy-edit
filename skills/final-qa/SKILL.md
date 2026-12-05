# Skill: Final Qa

## Purpose
Verify the whole product against reality before release, trusting executed evidence over earlier reports.

## When to use
Use for any final QA pass, release candidate check or audit that decides whether something works.

## Required context
- `docs/release/acceptance-checklist.md` and `docs/release/known-limitations.md`.
- `AGENTS.md` project commands and constraints.
- The real running app (`pnpm dev`) and a Chrome install.

## Files to inspect
- `tests/e2e/app.spec.ts`, `tests/unit/*`
- `src/lib/export/*`, `src/lib/platform/browser/browser-export-service.ts`
- `src/app/*` copy (Help, Settings) and `README.md` for false claims

## Implementation instructions
1. List features from the code (tools, dialogs), not from old reports.
2. Run each journey in the real UI; for exports, parse per-track durations, play in Chrome, sample frames.
3. Probe edge input: special characters in text, silent video, cancel, long timeline, missing media.
4. Isolate each failure with a minimal experiment before changing code (for example run ffmpeg.wasm directly with candidate arguments).
5. Fix in-scope defects with a regression test; log the rest with an ID.
6. Search UI copy and docs for statements that are no longer true.
7. Re-run all gates at the end and record exact output.

## Coding standards
- Evidence beats inspection; mark unrun items NOT RUN or unverified.
- Do not skip failing tests without documenting why.
- Do not add features during QA.

## Testing requirements
- Every fixed defect has a unit or e2e regression test.
- Real-export e2e checks the MP4 signature and download.

## Common mistakes
- Declaring a feature working because a unit test passes while the UI path is untouched.
- Checking only the container duration of an export.
- Trusting the previous phase report.
- Reading a passing run from a stale dev bundle while files are being edited concurrently.

## Completion checklist
- [ ] Acceptance checklist updated with real results
- [ ] Defects have IDs, fixes and tests
- [ ] False in-app and README copy corrected
- [ ] All gates re-run and recorded
