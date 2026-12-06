# Animations and transitions

Select an **image or video** clip, then open **Animation & Transitions**.

## Animation

Use the Animation tab for:

- **Entrance** — Fade In, Zoom In/Out, slides, Rotate In, Bounce In
- **Emphasis** — Pulse, Shake, Zoom Pulse, Rotate, Floating, Bounce
- **Exit** — Fade Out, Zoom Out, slides, Rotate Out, Bounce Out
- **Custom** — animate Position X/Y, Scale, Rotation and Opacity with duration and delay

Camera moves (Ken Burns / pan) for images still live under the Image tool.

## Transitions

Transitions blend the cut **into** the selected clip from the clip that ends where it starts (image↔image, image↔video, video↔video).

Library categories: Basic (None, Cut, Cross Dissolve, Fade to Black/White), Slide, Zoom, and Creative (Blur, Wipe, Circle Reveal).

Apply a transition from the library, drag one onto a timeline boundary marker, or select an existing marker to edit duration, direction, easing, or remove it. Invalid durations are rejected instead of silently stored.

## Keyframes

Add keyframes for Position X/Y, Scale X/Y, Rotation and Opacity at the playhead. Select, move, retime, change easing, or delete them. Markers appear on the selected clip on the timeline.

## Preview and export

Preview playback and FFmpeg export evaluate the same motion channel expressions, so entrance/exit/emphasis/custom animations, keyframes and transitions match between scrubbing, playback and the exported file.
