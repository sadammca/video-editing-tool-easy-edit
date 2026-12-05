# Clip Properties Inspector

## Video Clip Sections (`src/components/editor/video-trim-inspector.tsx`)

1. **General**: Clip name, source file name, original duration (`"Not available"` if `null`), selected source & timeline duration.
2. **Trim**: Source start (`sourceInMs`) slider + exact timecode input + `±1` frame step + `Set In`; source end (`sourceOutMs`) slider + exact timecode input + `±1` frame step + `Set Out`; `Reset trim`; `Split at playhead`; section start/end inputs with `Remove section` and `Keep section`.
3. **Audio**: Volume (`0..200%`), Mute switch, Audio stream enabled switch, silent-stream notice when `hasAudioStream === false`.
4. **Playback & Transform**: Playback speed (`0.25×..4×`), visibility switch, `Preview trimmed segment`, Position X/Y, Scale, Rotation, and Fit mode (`cover`/`contain`/`blur`). Reverse playback is intentionally omitted because it is not supported by the current FFmpeg pipeline.
5. **Actions**: Duplicate, Earlier, Later, Remove.
