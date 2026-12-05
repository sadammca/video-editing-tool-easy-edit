# Editor Layout

The editor is a single route (`/editor?project=<id>`) that hosts every tool.
There are no separate trimming, watermark or branding applications.

## Regions

```
┌─────────────────────────────────────────────────────────────┐
│ EditorToolbar: back, project name, undo/redo, save, export  │
├──────────────┬───────────────────────────┬──────────────────┤
│ LeftTools    │ PreviewStage              │ PropertiesPanel  │
│ (9 tools)    │ aspect-ratio canvas       │ per-tool form    │
│              │ playback + preview zoom   │ collapsible      │
├──────────────┴───────────────────────────┴──────────────────┤
│ Timeline: ruler, playhead, 5 tracks, clips, zoom            │
└─────────────────────────────────────────────────────────────┘
```

- Toolbar height: `--toolbar-height` (56px).
- Tool rail: 192px, 224px at `xl`.
- Inspector: `--inspector-width` (288px), collapsible to 40px.
- Timeline: `--timeline-height` (240px), horizontal scroll.
- The workspace gate replaces the content regions when no validated workspace
  exists; it never renders a fake workspace.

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
- Clicking a clip selects its track and clip (`Shift`/`Cmd`/`Ctrl`+click multi-selects); locked tracks block selection.
- Ruler supports click, drag and arrow keys (`±500ms`); the playhead clamps to `[0, durationMs]`.
- Per-track visibility and lock toggles update state immediately.
- Zoom is clamped to 50%–400% with reset; the ruler and clips reflow.
- Empty state appears when no clip exists (`durationMs === 0`).

## Constraints

- Static export compatible: no dynamic route segments; project id is a query
  parameter.
- Browser export remains disabled and honestly labelled until native Tauri +
  FFmpeg runtime is active.
