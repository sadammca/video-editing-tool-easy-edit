import { extensionOf } from "@/lib/utilities/path";
import type {
  MediaKind,
  MediaValidationCandidate,
  MediaValidationIssue,
  MediaValidationResult,
} from "@/types";

export const MEDIA_SIZE_LIMITS: Record<MediaKind, number> = {
  image: 200 * 1024 * 1024,
  audio: 2 * 1024 * 1024 * 1024,
  video: 20 * 1024 * 1024 * 1024,
};

export const SUPPORTED_EXTENSIONS: Record<MediaKind, readonly string[]> = {
  image: ["jpg", "jpeg", "png", "webp", "gif", "bmp"],
  video: ["mp4", "mov", "webm", "mkv", "avi", "m4v"],
  audio: ["mp3", "wav", "aac", "m4a", "ogg", "flac"],
};

const EXTENSION_KIND: Record<string, MediaKind> = Object.fromEntries(
  Object.entries(SUPPORTED_EXTENSIONS).flatMap(([kind, extensions]) =>
    extensions.map((extension) => [extension, kind as MediaKind]),
  ),
);

const CANONICAL_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  bmp: "image/bmp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  avi: "video/x-msvideo",
  m4v: "video/x-m4v",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  aac: "audio/aac",
  m4a: "audio/mp4",
  ogg: "audio/ogg",
  flac: "audio/flac",
};

const ALLOWED_MIME: Record<string, readonly string[]> = {
  jpg: ["image/jpeg"],
  jpeg: ["image/jpeg"],
  png: ["image/png"],
  webp: ["image/webp"],
  gif: ["image/gif"],
  bmp: ["image/bmp", "image/x-ms-bmp"],
  mp4: ["video/mp4", "application/mp4"],
  mov: ["video/quicktime"],
  webm: ["video/webm"],
  mkv: ["video/x-matroska", "video/mkv"],
  avi: ["video/x-msvideo", "video/avi"],
  m4v: ["video/x-m4v", "video/mp4"],
  mp3: ["audio/mpeg", "audio/mp3"],
  wav: ["audio/wav", "audio/x-wav", "audio/wave"],
  aac: ["audio/aac", "audio/aacp"],
  m4a: ["audio/mp4", "audio/x-m4a", "audio/m4a"],
  ogg: ["audio/ogg", "application/ogg"],
  flac: ["audio/flac", "audio/x-flac"],
};

const GENERIC_MIME = new Set(["", "application/octet-stream", "binary/octet-stream"]);

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let value = "";
  for (let index = start; index < start + length; index += 1) {
    const byte = bytes[index];
    if (byte === undefined) {
      return value;
    }
    value += String.fromCharCode(byte);
  }
  return value;
}

function isRiff(bytes: Uint8Array, type: string): boolean {
  return ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === type;
}

function matchesSignature(extension: string, bytes: Uint8Array): boolean {
  if (bytes.length < 4) {
    return false;
  }
  switch (extension) {
    case "jpg":
    case "jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "png":
      return (
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
      );
    case "gif":
      return ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a";
    case "webp":
      return isRiff(bytes, "WEBP");
    case "bmp":
      return ascii(bytes, 0, 2) === "BM";
    case "mp4":
    case "mov":
    case "m4v":
    case "m4a":
      return ascii(bytes, 4, 4) === "ftyp";
    case "webm":
    case "mkv":
      return (
        bytes[0] === 0x1a &&
        bytes[1] === 0x45 &&
        bytes[2] === 0xdf &&
        bytes[3] === 0xa3
      );
    case "avi":
      return isRiff(bytes, "AVI ");
    case "wav":
      return isRiff(bytes, "WAVE");
    case "mp3":
      return (
        ascii(bytes, 0, 3) === "ID3" ||
        (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
      );
    case "aac":
      return bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xf0) === 0xf0;
    case "ogg":
      return ascii(bytes, 0, 4) === "OggS";
    case "flac":
      return ascii(bytes, 0, 4) === "fLaC";
    default:
      return false;
  }
}

function issue(code: MediaValidationIssue["code"], message: string): MediaValidationIssue {
  return { code, message };
}

/** Validate extension, MIME type, file signature and size. */
export function validateMediaCandidate(
  candidate: MediaValidationCandidate,
): MediaValidationResult {
  const extension = extensionOf(candidate.name);
  const kind = EXTENSION_KIND[extension] ?? null;
  const issues: MediaValidationIssue[] = [];

  if (!extension || !kind) {
    issues.push(
      issue(
        "unsupported-extension",
        extension
          ? `".${extension}" is not a supported media format.`
          : "The file has no recognizable extension.",
      ),
    );
    return { valid: false, kind: null, extension: extension || null, mimeType: candidate.mimeType, issues };
  }

  if (!candidate.name || candidate.name.includes("\u0000")) {
    issues.push(issue("invalid-name", "The file name is not valid."));
  }

  if (candidate.sizeBytes <= 0) {
    issues.push(issue("empty-file", "The file is empty."));
  } else if (candidate.sizeBytes > MEDIA_SIZE_LIMITS[kind]) {
    issues.push(
      issue("too-large", `The file exceeds the ${kind} import size limit.`),
    );
  }

  const normalizedMime = candidate.mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
  const allowed = ALLOWED_MIME[extension] ?? [];
  if (!GENERIC_MIME.has(normalizedMime) && !allowed.includes(normalizedMime)) {
    issues.push(
      issue(
        "mime-mismatch",
        `The reported MIME type "${normalizedMime}" does not match .${extension}.`,
      ),
    );
  }

  if (!matchesSignature(extension, candidate.header)) {
    issues.push(
      issue(
        "signature-mismatch",
        `The file content does not look like a valid .${extension} file.`,
      ),
    );
  }

  return {
    valid: issues.length === 0,
    kind,
    extension,
    mimeType: GENERIC_MIME.has(normalizedMime)
      ? (CANONICAL_MIME[extension] ?? "application/octet-stream")
      : normalizedMime,
    issues,
  };
}

export function mediaKindFromExtension(extension: string): MediaKind | null {
  return EXTENSION_KIND[extension.toLowerCase()] ?? null;
}

export function canonicalMimeForExtension(extension: string): string {
  return CANONICAL_MIME[extension.toLowerCase()] ?? "application/octet-stream";
}

function acceptForExtensions(extensions: readonly string[]): string {
  return extensions.map((extension) => `.${extension}`).join(",");
}

export const MEDIA_ACCEPT_ATTRIBUTE = acceptForExtensions(
  Object.values(SUPPORTED_EXTENSIONS).flat(),
);

/** File picker `accept` for one media kind, or every supported kind when `"all"`. */
export function mediaAcceptAttributeFor(kind: MediaKind | "all"): string {
  if (kind === "all") {
    return MEDIA_ACCEPT_ATTRIBUTE;
  }
  return acceptForExtensions(SUPPORTED_EXTENSIONS[kind]);
}
