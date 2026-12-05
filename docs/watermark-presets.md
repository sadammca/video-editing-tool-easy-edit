# Watermark Presets

## Local Workspace Persistence

- **Storage Location**: `<workspaceRoot>/Workspace-Settings/watermark-presets.json` via `FileService` (`src/features/watermark/watermark-preset-service.ts`).
- **Model (`WatermarkPreset` in `src/types/watermark.ts`)**: Stores preset ID, name, `watermarkKind`, `mediaId` reference (never binary image data), text/typography fields, alignment, position mode, margins, dimensions, scale, rotation, opacity, blend mode, and default duration behavior.
- **Operations**:
  - `createWatermarkPresetFromClip`
  - `saveWatermarkPreset` (create or update)
  - `listWatermarkPresets`
  - `duplicateWatermarkPreset`
  - `deleteWatermarkPreset`
  - `applyPresetToWatermarkClip` / `addWatermarkFromPreset`
