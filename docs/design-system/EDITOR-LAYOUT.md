# Editor Layout

The editor is a single route (`/editor?project=<id>`) that hosts every tool.
There are no separate trimming, watermark or branding applications.

## Regions

```
┌─────────────────────────────────────────────────────────────┐
│ EditorToolbar: back, project name, undo/redo, save, export  │
├──────────────┬───────────────────────────┬──────────────────┤
│ LeftTools    │ PreviewStage              │ PropertiesPanel  │
│ (10 tools)   │ aspect-ratio canvas       │ per-tool form    │
│              │ playback + preview zoom   │ collapsible      │
├──────────────┴───────────────────────────┴──────────────────┤
│ Timeline: ruler, playhead, 7 tracks, clips, zoom            │
└─────────────────────────────────────────────────────────────┘
```

Below `lg` (1024px) the side rail and inspector become a horizontal tool bar
plus a sheet (bottom sheet on phones, right drawer on tablets). The same
components and composition model are reused — there is no separate mobile app.

## Layout tokens

| Token | Role |
| --- | --- |
| `--toolbar-height` | 56px editor toolbar |
| `--tools-rail-width` | Tool rail (10–14rem by breakpoint) |
| `--inspector-width` | Inspector (16–20rem by breakpoint) |
| `--media-library-width` | Media library column |
| `--timeline-height` | `clamp` between ~11rem and 22rem |
| `--editor-shell-height` | `100dvh` so mobile browser chrome does not hide the timeline |

## Breakpoint matrix

| Width | Layout |
| --- | --- |
| ≥ 1920px | Wide rail and inspector, tall timeline, large preview |
| ~1366–1919px | Standard desktop: vertical rail, expanded inspector from `xl` |
| ~1024–1279px | Vertical rail, inspector collapsed by default |
| ~768–1023px | Horizontal tool bar, inspector/media as right drawer |
| ≤ 767px | Compact toolbar, stacked preview, timeline, bottom tool bar; tools open as bottom sheets. Timeline chrome stacks (title/duration/zoom on row 1, clip actions on row 2) so Split/Duplicate/Delete never overlap the ruler. Track labels use a narrow icon column. |

Cross-cutting rules:

- Touch targets use `.touch-target` (44px on coarse pointers).
- Bottom chrome uses `.safe-pb` (`env(safe-area-inset-bottom)`).
- No page-level horizontal scroll; only the timeline and media lists scroll.
- Preview canvas is sized with `fitSizeInContainer` and zoomed by explicit
  width/height inside a scroll viewport (not CSS `transform: scale`).
- Playhead/current time appears once in the preview transport row; the timeline
  header shows total duration only.
- Timeline ruler ticks are zoom-aware (`buildRulerTicks`).

## Tool-to-inspector mapping

| Tool | Inspector |
| --- | --- |
| Media Library | Imported media summary and quick guidance |
| Image Editing | Duration, X/Y/Scale/Rotation/Opacity/Flip/Fit, Animation, Transition in |
| Trim & Duration | Video clip start/end trim, frame step, split, section remove/keep, audio, speed |
| Logo & Branding | Logo source/import, alignment, margin, size, opacity, rotation, scenes |
| Watermark | Image/logo/text watermarks, presets, 7 alignments + custom X/Y, blend mode, timing, batch |
| Text & Overlays | Text content/font/weight/align/color, Rectangle/Circle shapes, transform |
| Audio Editing | Background audio selection/import, volume, fade in/out, trim, preview |
| Background | Solid color / image / video, fit mode, scale, X/Y, opacity, blur, reset |
| Animation & Transitions | Animation preset, custom pan/zoom, easing, speed, transitions, preview |
| Export | Format, resolution, aspect ratio, frame rate, quality/bitrate, validation |

## Timeline behavior

- Seven composition tracks: `Images`, `Audio`, `Text`, `Shapes`, `Logos`, `Watermarks`, `Videos`.
- Track headers show a kind icon, label, visibility and lock.
- Clips are colour-coded by kind (video warning, audio success, text/image primary tones).
- Clicking a clip selects its track and clip (`Shift`/`Cmd`/`Ctrl`+click multi-selects); locked tracks block selection.
- Focused clips support keyboard nudge: arrows move, Shift+arrows resize/trim end, Ctrl/Cmd+arrows trim start (video).
- Trim handles are sibling buttons over the clip edges (not nested interactive content).
- Ruler supports click, drag and arrow keys (`±500ms`); the playhead clamps to `[0, durationMs]` and stacks above the label column.
- Zoom is clamped to 50%–400% with reset; the ruler and clips reflow.
- Empty state appears when no clip exists (`durationMs === 0`).

## Constraints

- Static export compatible: no dynamic route segments; project id is a query
  parameter.
- Browser export uses ffmpeg.wasm (`browser-export-service.ts`) for MP4 and MOV.
  WebM stays disabled in the browser. Mobile export is supported but
  memory-heavy; treat real-device performance as unverified unless tested.
- Browser workspaces are labelled as browser storage/folder, never native.
