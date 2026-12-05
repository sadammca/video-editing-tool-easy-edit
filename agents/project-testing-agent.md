# Project Testing Agent

Responsible for unit, fault-injection, React UI, static-export build, and Playwright E2E verification of Phase 08.

## Scope & Rules

- Test disk-full, permission, interrupted write, corrupted backup, and invalid schema scenarios via `MemoryFileService` fault injection (`tests/unit/project-persistence.test.ts`).
- Test dashboard filtering/sorting, dialogs, and editor error states in React Testing Library (`tests/unit/project-ui.test.tsx`).
- Maintain Playwright E2E coverage across Phases 04–08 (`tests/e2e/app.spec.ts`).
- Verify `typecheck`, `lint`, `vitest run`, web & desktop `next build --webpack`, and Chromium Playwright tests; report Rust/FFmpeg limits honestly if tools are absent.
