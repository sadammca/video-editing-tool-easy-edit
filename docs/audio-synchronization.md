# Audio Synchronization

## Source Video Audio & Independent Audio Track

- Each `VideoClip` carries `volume` (`0..200`), `muted`, `audioEnabled`, and `hasAudioStream`.
- In `evaluateComposition` (`src/lib/composition/evaluation.ts`), `audioGain` is `0` when muted, audio disabled, or `hasAudioStream === false`; otherwise `Math.min(1, volume / 100)`.
- `VideoLayer` (`src/components/editor/preview-stage.tsx`) syncs `<video>` `currentTime`, `playbackRate`, `volume`, and `muted` directly to `frame.video`.
- In `buildRenderPlan` (`src/lib/export/render-plan.ts`), enabled video audio is trimmed via `atrim=start=...:end=...`, speed-adjusted with `atempoFilters(playbackSpeed)`, delayed to `clip.startMs` via `adelay`, and mixed into `[a_out]` alongside any independent `AudioClip` tracks.
- Silent videos (`hasAudioStream === false`) skip `[inputIdx:a]` cleanly so export never fails on video-only files.
