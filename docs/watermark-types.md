# Watermark Types

## Supported Types

1. **Image Watermark (`watermarkKind: "image"`)**:
   - Supported formats: `png`, `jpg`, `jpeg`, `webp` (checked by `isSupportedWatermarkImageExtension` in `src/lib/composition/watermark.ts` and validated on import via Phase 04 `validateMediaCandidate`).
   - Preserves original aspect ratio when `preserveAspectRatio` is enabled.
2. **Logo Watermark (`watermarkKind: "logo"`)**:
   - Selects an already imported project image or imports a new logo via `importProjectMediaFiles`.
   - Preserves PNG/WebP alpha transparency (`format=rgba`, `fillcolor=black@0` on rotation) and aspect ratio.
3. **Text Watermark (`watermarkKind: "text"`)**:
   - Custom multi-line text, `fontFamily` (`SAFE_WATERMARK_FONTS`), `fontSize` (`8..240px`), `fontWeight` (`300`–`700`), `color`, `align` (`left`, `center`, `right`), opacity, optional `textBackgroundColor` + `textBackgroundOpacity`, and optional `textOutlineColor` + `textOutlineWidth`.

## Error Handling

- Unsupported extensions (e.g., `.gif`, `.bmp`) fail `validateComposition` with `unsupported-watermark-format`.
- Empty text watermarks fail validation with `empty-watermark-text`.
- Non-standard font families emit an `unsupported-watermark-font` warning.
