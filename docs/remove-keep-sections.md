# Remove & Keep Selected Sections

## Remove Selected Section (`removeVideoSection`)

- Takes `[sectionInMs, sectionOutMs)` in source time inside a `VideoClip`.
- **Start / End Overlap**: Delegates to `trimVideoStart` or `trimVideoEnd`.
- **Middle Section**: Splits into Segment A (`sourceInMs..sectionInMs`) and Segment B (`sectionOutMs..sourceOutMs`), joins Segment B immediately after Segment A on `track-videos`, and ripples subsequent clips cleanly.
- **Guard**: Rejects removing the entire clip (`sourceInMs..sourceOutMs`) or creating segments shorter than `250ms`.

## Keep Selected Section (`keepVideoSection`)

- Sets `sourceInMs = sectionInMs` and `sourceOutMs = sectionOutMs` while retaining the original `mediaId` and `sourceDurationMs`, so the rest of the source file remains non-destructively accessible via Reset Trim or inspector edits.

Both operations dispatch single atomic `APPLY_COMPOSITION` actions supporting full Undo/Redo.
