# Watermark Properties Inspector

## Sections (`src/components/watermark/watermark-inspector.tsx`)

1. **General**: Watermark name (`label`), watermark type (`image` / `logo` / `text`), media source/import or text content, visibility switch, lock/unlock switch.
2. **Position**: Position mode (`preset` / `custom`), 7 predefined alignments, horizontal margin (`0..45%`), vertical margin (`0..45%`).
3. **Transform**: Position X (`-95..95%`), Position Y (`-95..95%`), Width (`2..100%`), Height (`2..100%` when aspect ratio is unlocked), Scale (`10..400%`), Rotation (`-180..180°`).
4. **Appearance**: Opacity (`0..100%`), Blend mode (`normal`, `multiply`, `screen`, `overlay`), Preserve aspect ratio switch, plus text typography/background/outline controls for text watermarks.
5. **Timing**: Toggle between `applyToEntireVideo` and explicit interval (`startMs`, `durationMs`, computed `endMs`), plus layer ordering, duplicate, and remove actions.

## Validation

Numeric sliders and schema parsers clamp all values to valid bounds (`opacity` `0..100`, `marginX`/`marginY` `0..45`, `durationMs >= 250`, `scale >= 1`).
