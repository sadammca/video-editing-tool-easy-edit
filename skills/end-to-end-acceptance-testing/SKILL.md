# Skill: End To End Acceptance Testing

## Purpose
Run real user journeys through the UI and verify the produced files.

## When to use
Use when validating import-to-export flows, export changes, or any change that touches the composition or render plan.

## Required context
- `docs/release/acceptance-checklist.md`.
- Fixture media: `tests/fixtures/{sample.png,sample-2.png,sample.wav,sample.webm}` (the webm has no audio).

## Files to inspect
- `tests/e2e/app.spec.ts`
- `src/components/editor/export-dialog.tsx`
- `src/lib/export/{render-plan,browser-render-args}.ts`

## Implementation instructions
1. Journey A: new project, import images and audio, add text, export MP4 (720p and 1080p).
2. Journey B: import a silent video, add a text watermark, export MP4.
3. Journey C: project lifecycle (backup, rename, duplicate, archive, restore, delete).
4. Journey D: missing media relink; trim and split persist across reload.
5. For each export: confirm a download, parse MP4/MOV track durations, play in Chrome (`currentTime` advances), capture a frame and look at it.
6. Test cancel (dialog returns to idle, no download) and WebM availability messaging.
7. Add or update an e2e test for any defect found.

## Coding standards
- Playwright with system Chrome for H.264; bundled Chromium cannot always decode MP4.
- Wait on events (download, status), not fixed sleeps, except documented render waits.

## Testing requirements
- Real-export e2e asserts filename extension, size, and `ftyp` signature.
- Exclude temporary probe specs from gates.

## Common mistakes
- Using a hidden duplicate heading that breaks `getByText` locators.
- Judging an export by its file size.
- Running a long render through a buffered pipe and mistaking silence for a hang.

## Completion checklist
- [ ] Journeys A-D executed with results recorded
- [ ] Exports verified for duration, playback and content
- [ ] Regression tests added for defects
