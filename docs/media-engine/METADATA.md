# Metadata Extraction

`MediaMetadata` is a fixed contract. Fields the active engine cannot read are
stored as `null` and displayed as "Not available".

## Browser behavior

| Field | Source | Limitation |
| --- | --- | --- |
| width / height | Image natural size; video element dimensions | Video `0` is stored as null |
| aspectRatio | Derived from width/height | Null when dimensions are unavailable |
| durationMs | Media element `duration` | Null when duration is not finite |
| frameRate | Not exposed | Always null in the browser |
| videoCodec / audioCodec | Not exposed consistently | Always null in the browser |
| sampleRate / channels | Not exposed consistently | Always null in the browser |

The browser probe returns this warning:
`Frame rate, codec and audio channel details are not exposed by browser media APIs.`

Probe failures add a separate import warning. They do not invent values.

## Timeouts and cancellation

Metadata reads have a 20-second default timeout and accept an `AbortSignal`.
Timers and listeners are cleaned up on success, error, timeout or abort.

## Desktop

A future Rust/FFprobe backend will fill the unavailable fields. Until then desktop
media capabilities are false and calls fail honestly. See `ARCHITECTURE.md`.
