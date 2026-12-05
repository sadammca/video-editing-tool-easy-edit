export {
  addWatermarkFromPreset,
  applyPresetToWatermarkClip,
  createWatermarkPresetFromClip,
  deleteWatermarkPreset,
  duplicateWatermarkPreset,
  listWatermarkPresets,
  saveWatermarkPreset,
  watermarkPresetsFilePath,
} from "./watermark-preset-service";
export {
  buildBatchOutputPath,
  createBatchItemsFromFiles,
  runBatchWatermarkJob,
} from "./batch-watermark-service";
