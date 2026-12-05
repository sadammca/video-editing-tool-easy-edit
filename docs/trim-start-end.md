# Trim Start & End

## Operations (`src/features/trimming/trim-operations.ts`)

- **Trim Start (`trimVideoStart`)**:
  - Clamps `sourceInMs` to `[0, sourceOutMs - minSourceSpanMs]`.
  - When `anchorEnd: true` (left handle drag on `Timeline`), shifts `startMs` so the clip's right edge stays anchored; otherwise ripples following clips on `track-videos`.
- **Trim End (`trimVideoEnd`)**:
  - Clamps `sourceOutMs` to `[sourceInMs + minSourceSpanMs, sourceDurationMs]`.
  - Recomputes `durationMs` and ripples subsequent clips cleanly.
- **Reset Trim (`resetVideoTrim`)**:
  - Restores `sourceInMs = 0` and `sourceOutMs = sourceDurationMs ?? sourceOutMs`.

## Visual trim bar

`VideoTrimBar` (`src/components/editor/video-trim-bar.tsx`) sits at the top of the Trim section:

- Full-source bar with a thumbnail strip (8 canvas frames from the preview URL, falling back to `thumbnailPath` then a plain track).
- Large start/end handles, a slideable kept range, and a playhead marker. Positions use `clampTrimRange` / `slideTrimRange` / `pixelToSourceMs` in `src/features/trimming/trim-bar-math.ts` and snap to frames via `snapMsToFrame`.
- Dragging calls `trimVideoStart` / `trimVideoEnd` with coalesce key `trim-bar-<clipId>` and updates the preview playhead with `sourceToTimelineMs`.
- Handles are keyboard-accessible (`role="slider"`; Arrow = 1 frame, Shift+Arrow = 1 second). Quick actions: Set start/end to playhead (Reset trim stays in the section header).

## Precision Controls

`VideoTrimInspector` still provides millisecond sliders, exact timecode inputs (`parseTimecodeInput`), `±1` frame step buttons (`stepFrameMs`), and `Set In` / `Set Out` at the current playhead under the visual bar.

## Section trim (Keep / Delete selected)

`VideoSectionTrim` (`src/components/editor/video-section-trim.tsx`) docks under the preview (`variant="dock"`) whenever a video clip is selected. The dock starts collapsed so the preview stays large; use **Show** / **Hide** on the Section trim bar to open Clideo-style cutting on a filmstrip:

- Drag the yellow handles on the filmstrip (or type From/To, or snap to the playhead).
- Press **Keep only this part** (leave only the yellow range) or **Delete this part** (trim that range off the start or end).
- Apply always leaves **one** video clip. Middle deletes that would split into A/B clips are rejected with a clear message; use Keep for the part you want instead.
- After a successful apply, the preview section dock closes so the trimmed video fills the preview again.
