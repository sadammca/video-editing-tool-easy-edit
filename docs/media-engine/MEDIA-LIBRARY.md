# Media Library UI

Implementation: `src/components/media/media-library-panel.tsx`.

## Placement

The editor keeps one surface. When the Media tool is selected, the library appears
beside the tool rail, before the preview stage. The rail remains the single place
to switch tools.

## Features

- Import local video, image and audio files (multiple selection).
- Search by name; filter All/Videos/Images/Audio with counts.
- Sort by newest, name or largest.
- Grid and list views.
- Thumbnail, duration and size on cards.
- Multi-select with Cmd/Ctrl click or "All"; selected count in the remove action.
- Details for the active item: kind, size, dimensions, duration, frame rate,
  codecs and availability.
- Preview, relink, reveal (disabled when unsupported) and remove reference.

## Honest states

- No project: import is disabled with an explanation that the demo editor does
  not persist files.
- Unsupported browser metadata: "Not available".
- Missing workspace file: "Missing" badge plus Relink.
- Browser reveal: disabled because the sandbox cannot open a native file manager.
- Removing media removes a project reference only. Imported workspace files and
  originals are not deleted.

## Accessibility

- Section landmark `aria-label="Media library"`.
- Category buttons use `tablist`/`tab` with `aria-selected`.
- Grid/list and selection buttons expose `aria-pressed`.
- Status and import errors use `role="status"`/`role="alert"`.
- Icon buttons have accessible names.

See `PREVIEW.md`, `RELINKING.md` and `TEMPORARY-FILES.md`.
