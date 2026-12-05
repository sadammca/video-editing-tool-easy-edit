# Trimming Export Integration

## Frame-Accurate FFmpeg Compilation (`src/lib/export/render-plan.ts`)

- Trimmed `VideoClip`s register as non-looping inputs (`loop: false`) and compile via `buildVideoSceneFilter`:
  - `trim=start=<sourceInSec>:end=<sourceOutSec>`
  - `setpts=(PTS-STARTPTS)/<playbackSpeed>+<startSec>/TB`
  - Fit (`cover`/`contain`/`blur`), flips, rotation, opacity, and target `fps`
  - `overlay=0:0:enable='between(t,start,end)':eof_action=pass` onto `[currentVideo]`
- **Trade-off**: Re-encoding (`trim` + `setpts`) is used instead of `-c copy` stream-copy trimming so in/out points remain frame-accurate regardless of keyframe spacing and work seamlessly alongside images, watermarks, and text overlays.
- **Preflight Validation**: `validateComposition` checks missing source videos, negative `sourceInMs`, `sourceOutMs <= sourceInMs`, `sourceOutMs > sourceDurationMs`, invalid speed, and invalid volume before export starts.
