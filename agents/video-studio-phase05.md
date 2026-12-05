# Video Studio Phase 05 Agent Instructions

## Composition & Editor Invariants

1. **Single Source of Truth**: Keep preview (`PreviewStage`) and FFmpeg export (`buildRenderPlan`) synchronized through `evaluateComposition`, `evaluateImageTransform`, `audioGainAt`, and `src/types/composition.ts`. Never add CSS-only animations as source of truth.
2. **Media Import Pipeline**: Always route new media imports through `importProjectMediaFiles` -> `importMediaSources` (`src/lib/media/media-import-service.ts`). Never duplicate validation or bypass workspace staging.
3. **Persistence**: `BrowserProjectStore` and `studioProjectToConfig` persist `ProjectConfig.composition` inside `Projects/<id>/project.json`. Never store binary media in JSON or React state.
4. **FFmpeg & Rust Safety**: Construct FFmpeg arguments as structured arrays (`string[]`), never shell command strings. Validate relative paths with `assertSafeRelativePath` (TS) and `security::validate_safe_relative_path` (Rust).
5. **Single Editor Surface**: Do not create separate trimming or watermark apps. Phase 06 watermark controls extend the existing `/editor?project=<id>` editor.
6. **Honest Capabilities**: Do not fake rendered output in browser builds or claim Rust/FFmpeg execution without the toolchain present.
