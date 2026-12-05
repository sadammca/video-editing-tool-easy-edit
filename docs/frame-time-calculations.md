# Frame & Time Calculations

## Integer Timestamp & Frame Math (`src/lib/composition/time.ts`)

- Internal timestamps are stored in integer milliseconds (`Math.round`), preventing floating-point drift across repeated trims or moves.
- Frame helpers convert via the project's configured `frameRate`:
  - `frameDurationMs(fps)` = `1000 / fps`
  - `msToFrameIndex(ms, fps)` = `Math.round((ms * fps) / 1000)`
  - `frameIndexToMs(frameIndex, fps)` = `Math.round((frameIndex * 1000) / fps)`
  - `stepFrameMs(ms, deltaFrames, fps)` steps by integer frame indices.
- `formatPreciseTimecode(ms)` formats `mm:ss.mmm` / `hh:mm:ss.mmm`; `parseTimecodeInput` parses `hh:mm:ss.mmm`, `mm:ss.mmm`, `ss.mmm`, `1250ms`, and `2.5s`.

## Variable Frame Rate (VFR) Limitation

Browser `<video>` elements seek using decoded presentation timestamps and do not expose VFR PTS tables directly. Frame stepping computes target timestamps using the project frame rate; exact VFR frame stepping requires native FFprobe packet/frame indexing in the desktop runtime.
