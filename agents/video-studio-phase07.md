# Easy Editing Phase 07 Agent Instructions

## Video Trimming & Clip Editing Invariants

1. **Source Time vs. Timeline Time**: Never confuse `sourceInMs..sourceOutMs` (position in original media) with `startMs..endOfClip` (position in project timeline). Always convert with `timelineToSourceMs` / `sourceToTimelineMs` (`src/lib/composition/time.ts`).
2. **Non-Destructive Editing**: Trimming, splitting, and section removal update `VideoClip` metadata only—never modify or duplicate original video files on disk.
3. **Frame-Rate Precision**: Store timestamps as integer milliseconds (`Math.round`); use `stepFrameMs` and `snapMsToFrame` against `composition.settings.frameRate`.
4. **Audio Synchronization**: Keep `VideoClip.volume`, `muted`, `audioEnabled`, and `hasAudioStream` synchronized between `evaluateComposition` (`PreviewStage` `VideoLayer`) and `buildRenderPlan` (`atrim`, `atempoFilters`, `adelay`).
5. **Single Editor & Renderer**: Keep trimming inside `/editor?project=<id>` (`VideoTrimInspector` + `Timeline` trim handles) and export inside `buildRenderPlan`. Do not expose unimplemented features such as reverse playback.
