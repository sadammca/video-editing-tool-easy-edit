# Media Validation

Implementation: `src/lib/media/media-validation-service.ts`.

## Supported formats

| Kind | Extensions | Canonical MIME examples |
| --- | --- | --- |
| Image | jpg, jpeg, png, webp, gif, bmp | image/jpeg, image/png, image/webp |
| Video | mp4, mov, webm, mkv, avi, m4v | video/mp4, video/quicktime, video/webm |
| Audio | mp3, wav, aac, m4a, ogg, flac | audio/mpeg, audio/wav, audio/mp4 |

Each extension maps to a kind and one or more allowed MIME types.

## Checks

- Unsupported or missing extension → `unsupported-extension`.
- Empty file → `empty-file`.
- Size caps: image 200 MB, audio 2 GB, video 20 GB → `too-large`.
- Reported MIME that conflicts with the extension → `mime-mismatch`. Generic
  `application/octet-stream` and empty MIME values use the canonical extension MIME.
- Leading bytes must match the container signature → `signature-mismatch`.
- Invalid/control characters in a name → `invalid-name`.

Signature checks cover JPEG, PNG, GIF, WebP, BMP, ISO base media (`ftyp` for
MP4/MOV/M4V/M4A), Matroska/WebM, AVI, WAV, MP3/ID3, AAC, OGG and FLAC.

## Failure policy

Validation runs before any workspace write. Invalid files produce a failed import
entry with human-readable messages. Metadata probing is separate: a file may be
stored with a warning when this browser cannot decode it, but it is never reported
as having fake metadata.

Tests: `tests/unit/media-validation.test.ts`.
