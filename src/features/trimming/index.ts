export {
  clampTrimRange,
  pixelToSourceMs,
  slideTrimRange,
  sourceMsToPercent,
  type TrimRange,
} from "./trim-bar-math";
export {
  applyVideoSections,
  keepVideoSection,
  normalizeSourceSections,
  remainingSourceRanges,
  removeVideoSection,
  resetVideoTrim,
  setVideoPlaybackSpeed,
  splitVideoClip,
  trimVideoEnd,
  trimVideoStart,
  type SectionTrimMode,
  type SourceSection,
  type TrimOperationResult,
} from "./trim-operations";
