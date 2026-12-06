import type { RenderInputSource } from "@/lib/export/render-plan";
import type { ProjectComposition } from "@/types/composition";
import type { ExportFormat } from "@/types/export";

/** Virtual font path written into the ffmpeg.wasm filesystem for drawtext. */
export const BROWSER_FONT_PATH = "/fonts/font.ttf";
/**
 * ffmpeg.wasm is far slower than native FFmpeg, so encode speed dominates export time. `ultrafast`
 * trades larger files (at the same CRF) for a much shorter render than `veryfast`.
 */
export const BROWSER_X264_PRESET = "ultrafast";

/** Flags that only make sense for the native renderer's stdout progress pipe. */
const NATIVE_PROGRESS_FLAGS = new Set(["-nostats"]);

export const EXPORT_MIME_TYPES: Record<ExportFormat, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

function extensionOf(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? "";
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) {
    return "bin";
  }
  return name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
}

export function virtualInputName(index: number, originalPath: string): string {
  return `in_${index}.${extensionOf(originalPath)}`;
}

/**
 * Rewrite a native render plan's argument list for ffmpeg.wasm: each `-i`
 * path becomes its virtual `in_<i>.<ext>` name and the stdout progress flags
 * are dropped (progress comes from ffmpeg.wasm events and logs instead).
 */
export function prepareBrowserFfmpegArgs(
  args: readonly string[],
  inputs: readonly RenderInputSource[],
): { args: string[]; virtualNames: string[] } {
  const virtualNames = inputs.map((input, index) => virtualInputName(index, input.path));
  const next: string[] = [];
  let inputIndex = 0;

  for (let i = 0; i < args.length; i += 1) {
    const token = args[i]!;
    if (token === "-progress" && args[i + 1] === "pipe:1") {
      i += 1;
      continue;
    }
    if (NATIVE_PROGRESS_FLAGS.has(token)) {
      continue;
    }
    if (token === "-i" && i + 1 < args.length) {
      const input = inputs[inputIndex];
      const path = args[i + 1]!;
      if (!input || input.path !== path) {
        throw new Error(`Render plan input ${inputIndex} does not match its -i argument.`);
      }
      next.push("-i", virtualNames[inputIndex]!);
      inputIndex += 1;
      i += 1;
      continue;
    }
    next.push(token);
  }

  if (inputIndex !== inputs.length) {
    throw new Error("Render plan inputs and -i arguments are out of sync.");
  }
  return { args: next, virtualNames };
}

/** Parse the `time=HH:MM:SS.xx` field from an FFmpeg stats log line, in ms. */
export function parseFfmpegLogTimeMs(line: string): number | null {
  const match = /time=\s*(-?)(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(line);
  if (!match || match[1] === "-") {
    return null;
  }
  const hours = Number(match[2]);
  const minutes = Number(match[3]);
  const secs = Number(match[4]);
  if (![hours, minutes, secs].every(Number.isFinite)) {
    return null;
  }
  return Math.round(((hours * 60 + minutes) * 60 + secs) * 1000);
}

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

const HEAVY_PIXELS = 3840 * 2160;
const HEAVY_DURATION_SEC = 5 * 60;
const HEAVY_PIXEL_SECONDS = 1920 * 1080 * HEAVY_DURATION_SEC;

/**
 * ffmpeg.wasm runs single-threaded inside a ~2 GB WebAssembly heap. Returns a
 * warning (never an error) for renders likely to be very slow or run out of memory.
 */
export function browserRenderLoadWarning(
  width: number,
  height: number,
  durationMs: number,
): string | null {
  const pixels = width * height;
  const durationSec = durationMs / 1000;
  if (
    pixels >= HEAVY_PIXELS ||
    durationSec > HEAVY_DURATION_SEC ||
    pixels * durationSec > HEAVY_PIXEL_SECONDS
  ) {
    return "This is a heavy render for the browser. ffmpeg.wasm has about 2 GB of memory and limited speed in a browser tab, so 4K or long exports may be very slow or fail. Consider 1080p or a shorter timeline.";
  }
  return null;
}

/**
 * True when ffmpeg's stream listing (printed by `ffmpeg -i <file>`) contains an audio
 * stream. Used to probe video inputs inside ffmpeg.wasm because browser metadata cannot
 * report audio presence.
 */
export function logHasAudioStream(lines: readonly string[]): boolean {
  return lines.some((line) => /Stream #\d+:\d+[^:]*(\([^)]*\))?: Audio:/.test(line));
}

/**
 * Returns a copy of the composition where video clips of the given media items are
 * flagged `hasAudioStream: false`, so the render plan does not reference a missing
 * `[N:a]` stream (which makes FFmpeg fail with "matches no streams").
 */
export function markVideoClipsWithoutAudio(
  composition: ProjectComposition,
  silentMediaIds: ReadonlySet<string>,
): ProjectComposition {
  if (silentMediaIds.size === 0) {
    return composition;
  }
  return {
    ...composition,
    tracks: composition.tracks.map((track) => ({
      ...track,
      clips: track.clips.map((clip) =>
        clip.type === "video" && silentMediaIds.has(clip.mediaId)
          ? { ...clip, hasAudioStream: false }
          : clip,
      ),
    })),
  } as ProjectComposition;
}
