# Split Video

## Implementation (`splitVideoClip` & `splitClip`)

- Validates `clip.startMs + MIN_CLIP_DURATION_MS <= playheadMs <= endOfClip(clip) - MIN_CLIP_DURATION_MS`.
- Converts `playheadMs` to exact source split point via `timelineToSourceMs(clip, playheadMs)`.
- Produces two non-destructive `VideoClip` segments sharing the exact same `mediaId`:
  - Segment A: `sourceInMs .. splitSourceMs`, `startMs .. playheadMs`
  - Segment B: `splitSourceMs .. sourceOutMs`, `playheadMs .. endOfClip`
- Preserves `playbackSpeed`, `volume`, `muted`, `audioEnabled`, `hasAudioStream`, `visible`, `transform`, and `transition`.

## Error Handling

Splitting outside the clip or too close to either edge (`< 250ms` remaining) returns an explicit error message and leaves the composition unchanged.
