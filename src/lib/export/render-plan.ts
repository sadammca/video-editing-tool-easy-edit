import { RESOLUTION_OPTIONS } from "@/features/projects/options";
import { startEndForAnimation } from "@/lib/composition/animation";
import { imageClips, videoClips } from "@/lib/composition/evaluation";
import { endOfClip, sortedClips, timelineDurationMs } from "@/lib/composition/timeline";
import { validateComposition } from "@/lib/composition/validation";
import { computeWatermarkBox } from "@/lib/composition/watermark";
import { assertSafeRelativePath, joinWorkspacePath } from "@/lib/utilities/path";
import { computeDimensions } from "@/lib/utilities/project-validation";
import type { MediaReference } from "@/types";
import type {
  AudioClip,
  CompositionAspectRatio,
  CompositionFormat,
  CompositionQuality,
  CompositionResolution,
  ImageClip,
  LogoAlignment,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  TextClip,
  TransitionType,
  VideoClip,
  WatermarkClip,
} from "@/types/composition";
import type { WatermarkPreset } from "@/types/watermark";

export interface RenderInputSource {
  mediaId: string;
  path: string;
  kind: MediaReference["kind"];
  loop?: boolean;
}

export interface RenderPlan {
  outputWidth: number;
  outputHeight: number;
  frameRate: number;
  format: CompositionFormat;
  videoCodec: "libx264" | "libvpx-vp9";
  audioCodec: "aac" | "libopus";
  durationMs: number;
  inputs: RenderInputSource[];
  filterComplex: string;
  hasAudio: boolean;
  outputPath: string;
  ffmpegArgs: string[];
}

function shortEdgeForResolution(resolution: CompositionResolution): number {
  return (
    RESOLUTION_OPTIONS.find((item) => item.id === resolution)?.shortEdge ?? 1080
  );
}

export function resolveExportDimensions(
  aspectRatio: CompositionAspectRatio,
  resolution: CompositionResolution,
): { width: number; height: number } {
  const { width, height } = computeDimensions(
    aspectRatio,
    shortEdgeForResolution(resolution),
  );
  // Ensure even dimensions required by yuv420p hardware/software encoders.
  return {
    width: width % 2 === 0 ? width : width + 1,
    height: height % 2 === 0 ? height : height + 1,
  };
}

function resolveMediaPath(
  reference: MediaReference,
  workspaceRoot?: string,
): string {
  if (reference.sourceKind === "external-reference") {
    if (!reference.sourcePath || reference.sourcePath.includes("\u0000")) {
      throw new Error(`Invalid external media path for "${reference.name}".`);
    }
    return reference.sourcePath;
  }
  const safeRelative = assertSafeRelativePath(
    reference.relativePath ?? reference.sourcePath,
  );
  const root = workspaceRoot ?? reference.workspaceRoot ?? "";
  return root ? joinWorkspacePath(root, safeRelative) : safeRelative;
}

/**
 * Escape a value for a single-quoted drawtext option inside a filter graph.
 * Verified against ffmpeg 5.1 (ffmpeg.wasm): `'` must be written as `'\\\''`
 * (close quote, escape through both parse levels, reopen) and real newlines must be
 * kept as newline characters. Combine with `expansion=none` so `%` and `\` in user
 * text are drawn literally instead of being treated as drawtext expansion syntax.
 */
export function escapeDrawtext(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "'\\\\\\''");
}

const DRAWTEXT_LITERAL = ":expansion=none";

function fontFileOption(fontFile?: string): string {
  return fontFile ? `:fontfile='${escapeDrawtext(fontFile)}'` : "";
}

function seconds(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(3);
}

function crfForQuality(
  codec: RenderPlan["videoCodec"],
  quality: CompositionQuality,
): string | null {
  if (quality === "custom") return null;
  if (codec === "libvpx-vp9") {
    return quality === "low" ? "36" : quality === "medium" ? "31" : "24";
  }
  return quality === "low" ? "28" : quality === "medium" ? "23" : "18";
}

function xfadeName(type: TransitionType): string | null {
  switch (type) {
    case "fade":
    case "crossfade":
      return "fade";
    case "slide-left":
      return "slideleft";
    case "slide-right":
      return "slideright";
    case "zoom":
      return "smoothup";
    default:
      return null;
  }
}

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

/** Colours reach the FFmpeg filter string, so only plain `#rrggbb` is allowed through. */
function safeHexColor(value: string, fallback: string): string {
  return HEX_COLOR_PATTERN.test(value) ? value.toLowerCase() : fallback;
}

/** Decimal value of the two hex digits of `#rrggbb` starting at `offset` (1, 3 or 5). */
function hexChannel(color: string, offset: number): number {
  return Number.parseInt(color.slice(offset, offset + 2), 16);
}

function logoOverlayCoords(
  alignment: LogoAlignment,
  marginPercent: number,
  w: number,
  h: number,
): { x: string; y: string } {
  const mx = Math.round((w * marginPercent) / 100);
  const my = Math.round((h * marginPercent) / 100);
  switch (alignment) {
    case "top-left":
      return { x: `${mx}`, y: `${my}` };
    case "top-center":
      return { x: `(W-w)/2`, y: `${my}` };
    case "top-right":
      return { x: `W-w-${mx}`, y: `${my}` };
    case "center":
      return { x: `(W-w)/2`, y: `(H-h)/2` };
    case "bottom-left":
      return { x: `${mx}`, y: `H-h-${my}` };
    case "bottom-center":
      return { x: `(W-w)/2`, y: `H-h-${my}` };
    case "bottom-right":
      return { x: `W-w-${mx}`, y: `H-h-${my}` };
  }
}

/** Custom logo position: centre at (50 + x)% / (50 + y)% of the canvas. */
function logoCustomOverlayCoords(
  xPercent: number,
  yPercent: number,
  w: number,
  h: number,
): { x: string; y: string } {
  const cx = Math.round((w * (50 + xPercent)) / 100);
  const cy = Math.round((h * (50 + yPercent)) / 100);
  return { x: `${cx}-w/2`, y: `${cy}-h/2` };
}

function buildImageSceneFilter(
  inputIndex: number,
  clip: ImageClip,
  w: number,
  h: number,
  fps: number,
  outputLabel: string,
): string {
  const durSec = seconds(clip.durationMs);
  const frames = Math.max(1, Math.round((clip.durationMs / 1000) * fps));
  const { start, end } = startEndForAnimation(clip.animation);
  const baseScale = clip.transform.scale / 100;
  const startZoom = Math.max(0.5, (baseScale * start.scale) / 100);
  const endZoom = Math.max(0.5, (baseScale * end.scale) / 100);

  const fitFilters: string[] = [];
  if (clip.transform.fit === "blur") {
    fitFilters.push(
      `[${inputIndex}:v]split=2[bg_${inputIndex}][fg_${inputIndex}]`,
      `[bg_${inputIndex}]${blurredBackground(w, h)}[bgb_${inputIndex}]`,
      `[fg_${inputIndex}]scale=${w}:${h}:force_original_aspect_ratio=decrease[fgb_${inputIndex}]`,
      `[bgb_${inputIndex}][fgb_${inputIndex}]overlay=(W-w)/2:(H-h)/2,setsar=1`,
    );
  } else if (clip.transform.fit === "contain") {
    fitFilters.push(
      `[${inputIndex}:v]scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1`,
    );
  } else {
    fitFilters.push(
      `[${inputIndex}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`,
    );
  }

  const transforms: string[] = [];
  if (clip.transform.flipX) transforms.push("hflip");
  if (clip.transform.flipY) transforms.push("vflip");
  if (clip.transform.rotation !== 0) {
    const rad = ((clip.transform.rotation * Math.PI) / 180).toFixed(4);
    transforms.push(`rotate=${rad}:fillcolor=black@0`);
  }

  if (clip.animation.preset !== "none" && clip.animation.preset !== "fade-in" && clip.animation.preset !== "fade-out") {
    const panXExpr = `iw/2-(iw/zoom/2)+(${((start.x + end.x) / 200).toFixed(4)}*iw)`;
    const panYExpr = `ih/2-(ih/zoom/2)+(${((start.y + end.y) / 200).toFixed(4)}*ih)`;
    transforms.push(
      `zoompan=z='${startZoom.toFixed(3)}+(${(endZoom - startZoom).toFixed(3)})*on/${frames}':x='${panXExpr}':y='${panYExpr}':d=${frames}:s=${w}x${h}:fps=${fps}`,
    );
  } else {
    transforms.push(`fps=${fps},trim=duration=${durSec},setpts=PTS-STARTPTS`);
  }

  if (clip.animation.preset === "fade-in") {
    transforms.push(`fade=t=in:st=0:d=${seconds(clip.animation.durationMs || clip.durationMs)}:alpha=1`);
  } else if (clip.animation.preset === "fade-out") {
    const fadeDur = clip.animation.durationMs || clip.durationMs;
    transforms.push(
      `fade=t=out:st=${seconds(Math.max(0, clip.durationMs - fadeDur))}:d=${seconds(fadeDur)}:alpha=1`,
    );
  }

  if (clip.transform.opacity < 100) {
    transforms.push(
      `format=rgba,colorchannelmixer=aa=${(clip.transform.opacity / 100).toFixed(3)}`,
    );
  }

  const head = fitFilters.slice(0, -1).join(";");
  const tail = `${fitFilters[fitFilters.length - 1]},${transforms.join(",")}[${outputLabel}]`;
  return head ? `${head};${tail}` : tail;
}

/**
 * Shared FFmpeg filter builder for watermark clips. Used identically by the
 * project composition renderer and the batch video watermark renderer.
 */
export function appendWatermarkFilters(params: {
  watermarks: readonly WatermarkClip[];
  mediaById: ReadonlyMap<string, MediaReference>;
  registerInput: (key: string, reference: MediaReference) => number;
  width: number;
  height: number;
  durationSec: string;
  initialVideoLabel: string;
  filterParts: string[];
  /** Explicit drawtext font; required where fontconfig is unavailable (ffmpeg.wasm). */
  fontFile?: string;
}): string {
  const {
    watermarks,
    mediaById,
    registerInput,
    width,
    height,
    durationSec,
    filterParts,
    fontFile,
  } = params;
  let currentVideo = params.initialVideoLabel;

  watermarks.forEach((clip, idx) => {
    if (!clip.visible) {
      return;
    }
    const ref = clip.mediaId ? mediaById.get(clip.mediaId) : undefined;
    const aspect = ref?.metadata.aspectRatio ?? null;
    const box = computeWatermarkBox(clip, width, height, aspect);
    const enableExpr = clip.applyToEntireVideo
      ? `between(t,0,${durationSec})`
      : `between(t,${seconds(clip.startMs)},${seconds(endOfClip(clip))})`;

    if (clip.watermarkKind === "text") {
      if (clip.textBackgroundColor) {
        const bgAlpha = (clip.textBackgroundOpacity / 100).toFixed(2);
        const bgLabel = `v_wm_bg_${idx}`;
        filterParts.push(
          `[${currentVideo}]drawbox=x=${box.xPx}:y=${box.yPx}:w=${box.widthPx}:h=${box.heightPx}:color=${clip.textBackgroundColor}@${bgAlpha}:t=fill:enable='${enableExpr}'[${bgLabel}]`,
        );
        currentVideo = bgLabel;
      }

      const scaledSize = Math.max(
        10,
        Math.round(((clip.fontSize * height) / 1080) * (clip.transform.scale / 100)),
      );
      const alpha = (clip.transform.opacity / 100).toFixed(2);
      const borderPart =
        clip.textOutlineWidth > 0 && clip.textOutlineColor
          ? `:borderw=${clip.textOutlineWidth}:bordercolor=${clip.textOutlineColor}@${alpha}`
          : "";
      const xExpr =
        clip.align === "left"
          ? `${box.xPx}`
          : clip.align === "right"
            ? `${box.xPx + box.widthPx}-text_w`
            : `${box.xPx}+(${box.widthPx}-text_w)/2`;
      const yExpr = `${box.yPx}+(${box.heightPx}-text_h)/2`;
      const nextLabel = `v_wm_txt_${idx}`;
      filterParts.push(
        `[${currentVideo}]drawtext=text='${escapeDrawtext(clip.text)}'${fontFileOption(fontFile)}${DRAWTEXT_LITERAL}:fontsize=${scaledSize}:fontcolor=${clip.color}@${alpha}${borderPart}:x='${xExpr}':y='${yExpr}':enable='${enableExpr}'[${nextLabel}]`,
      );
      currentVideo = nextLabel;
      return;
    }

    if (!ref) {
      return;
    }
    const inputIdx = registerInput(`wm:${clip.id}:${ref.id}`, ref);
    const scaledLabel = `wm_s_${idx}`;
    const nextLabel = `v_wm_${idx}`;
    const filters: string[] = [
      `[${inputIdx}:v]format=rgba`,
      clip.preserveAspectRatio
        ? `scale=${Math.max(4, box.widthPx)}:-1`
        : `scale=${Math.max(4, box.widthPx)}:${Math.max(4, box.heightPx)}`,
    ];
    if (clip.transform.flipX) filters.push("hflip");
    if (clip.transform.flipY) filters.push("vflip");
    if (clip.transform.rotation !== 0) {
      const rad = ((clip.transform.rotation * Math.PI) / 180).toFixed(4);
      filters.push(`rotate=${rad}:ow=rotw(${rad}):oh=roth(${rad}):fillcolor=black@0`);
    }
    if (clip.transform.opacity < 100) {
      filters.push(
        `colorchannelmixer=aa=${(clip.transform.opacity / 100).toFixed(3)}`,
      );
    }
    filterParts.push(`${filters.join(",")}[${scaledLabel}]`);

    const overlayX =
      clip.transform.rotation !== 0
        ? `${box.xPx}-(overlay_w-${box.widthPx})/2`
        : `${box.xPx}`;
    const overlayY =
      clip.transform.rotation !== 0
        ? `${box.yPx}-(overlay_h-${box.heightPx})/2`
        : `${box.yPx}`;

    if (clip.blendMode !== "normal") {
      const overlayLabel = `wm_ov_${idx}`;
      filterParts.push(
        `[${currentVideo}][${scaledLabel}]overlay=${overlayX}:${overlayY}:enable='${enableExpr}'[${overlayLabel}]`,
      );
      filterParts.push(
        `[${currentVideo}][${overlayLabel}]blend=all_mode=${clip.blendMode}:enable='${enableExpr}'[${nextLabel}]`,
      );
    } else {
      filterParts.push(
        `[${currentVideo}][${scaledLabel}]overlay=${overlayX}:${overlayY}:enable='${enableExpr}'[${nextLabel}]`,
      );
    }
    currentVideo = nextLabel;
  });

  return currentVideo;
}

function atempoFilters(playbackSpeed: number): string {
  const speed = Math.max(0.25, Math.min(4, playbackSpeed));
  if (Math.abs(speed - 1) < 0.001) {
    return "";
  }
  const stages: number[] = [];
  let remaining = speed;
  while (remaining > 2) {
    stages.push(2);
    remaining /= 2;
  }
  while (remaining < 0.5) {
    stages.push(0.5);
    remaining /= 0.5;
  }
  stages.push(remaining);
  return stages.map((value) => `,atempo=${value.toFixed(4)}`).join("");
}

/**
 * Cover-fit blurred backdrop. The blur is computed at 1/BLUR_DOWNSCALE size and scaled back
 * up: a sigma-24 blur is so soft that the result is visually the same, but it costs about
 * 1/64th of a full-resolution gblur on every frame.
 */
const BLUR_DOWNSCALE = 8;
function blurredBackground(w: number, h: number): string {
  const even = (value: number) => Math.max(2, Math.round(value / BLUR_DOWNSCALE / 2) * 2);
  const sw = even(w);
  const sh = even(h);
  return `scale=${sw}:${sh}:force_original_aspect_ratio=increase,crop=${sw}:${sh},gblur=sigma=${24 / BLUR_DOWNSCALE},scale=${w}:${h}:flags=bilinear`;
}

function buildVideoSceneFilter(
  inputIndex: number,
  clip: VideoClip,
  w: number,
  h: number,
  fps: number,
  outputLabel: string,
): string {
  const trimPart = `trim=start=${seconds(clip.sourceInMs)}:end=${seconds(clip.sourceOutMs)},setpts=(PTS-STARTPTS)/${clip.playbackSpeed.toFixed(4)}+${seconds(clip.startMs)}/TB`;
  const fitFilters: string[] = [];
  if (clip.transform.fit === "blur") {
    fitFilters.push(
      `[${inputIndex}:v]${trimPart},split=2[vbg_${inputIndex}][vfg_${inputIndex}]`,
      `[vbg_${inputIndex}]${blurredBackground(w, h)}[vbgb_${inputIndex}]`,
      `[vfg_${inputIndex}]scale=${w}:${h}:force_original_aspect_ratio=decrease[vfgb_${inputIndex}]`,
      `[vbgb_${inputIndex}][vfgb_${inputIndex}]overlay=(W-w)/2:(H-h)/2,setsar=1`,
    );
  } else if (clip.transform.fit === "contain") {
    fitFilters.push(
      `[${inputIndex}:v]${trimPart},scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1`,
    );
  } else {
    fitFilters.push(
      `[${inputIndex}:v]${trimPart},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1`,
    );
  }

  const extras: string[] = [`fps=${fps}`];
  if (clip.transform.flipX) extras.push("hflip");
  if (clip.transform.flipY) extras.push("vflip");
  if (clip.transform.rotation !== 0) {
    const rad = ((clip.transform.rotation * Math.PI) / 180).toFixed(4);
    extras.push(`rotate=${rad}:fillcolor=black@0`);
  }
  if (clip.transform.opacity < 100) {
    extras.push(
      `format=rgba,colorchannelmixer=aa=${(clip.transform.opacity / 100).toFixed(3)}`,
    );
  }
  const head = fitFilters.slice(0, -1).join(";");
  const tail = `${fitFilters[fitFilters.length - 1]},${extras.join(",")}[${outputLabel}]`;
  return head ? `${head};${tail}` : tail;
}

/**
 * Compile a validated ProjectComposition into a deterministic FFmpeg render
 * plan and argument array. No shell strings are ever constructed.
 */
export function buildRenderPlan(params: {
  composition: ProjectComposition;
  mediaItems: MediaReference[];
  outputPath: string;
  workspaceRoot?: string;
  /** Explicit drawtext font path; omitted on desktop where fontconfig resolves fonts. */
  fontFile?: string;
  /** libx264 `-preset`; omitted keeps the encoder default. */
  x264Preset?: string;
}): RenderPlan {
  const { composition, mediaItems, outputPath, workspaceRoot, fontFile, x264Preset } = params;
  if (!outputPath || outputPath.includes("\u0000")) {
    throw new Error("Invalid export output path.");
  }

  const validation = validateComposition(composition, mediaItems);
  if (!validation.valid) {
    throw new Error(
      validation.errors[0]?.message ?? "Composition validation failed.",
    );
  }

  const mediaById = new Map(mediaItems.map((item) => [item.id, item]));
  const exportSettings = composition.exportSettings;
  const { width, height } = resolveExportDimensions(
    exportSettings.aspectRatio,
    exportSettings.resolution,
  );
  const fps = exportSettings.frameRate;
  const durationMs = timelineDurationMs(composition);
  const durationSec = seconds(durationMs);
  const format = exportSettings.format;
  const videoCodec: RenderPlan["videoCodec"] =
    format === "webm" ? "libvpx-vp9" : "libx264";
  const audioCodec: RenderPlan["audioCodec"] =
    format === "webm" ? "libopus" : "aac";

  const inputs: RenderInputSource[] = [];
  const inputIndexByKey = new Map<string, number>();

  const registerInput = (
    key: string,
    reference: MediaReference,
    loop?: boolean,
  ): number => {
    const existing = inputIndexByKey.get(key);
    if (existing !== undefined) {
      return existing;
    }
    const index = inputs.length;
    inputs.push({
      mediaId: reference.id,
      path: resolveMediaPath(reference, workspaceRoot),
      kind: reference.kind,
      loop,
    });
    inputIndexByKey.set(key, index);
    return index;
  };

  const filterParts: string[] = [];
  const bg = composition.background;

  // 1. Background base stream [base]
  if (bg.type === "solid" || !bg.mediaId) {
    filterParts.push(
      `color=c=${bg.color}:s=${width}x${height}:r=${fps}:d=${durationSec}[base]`,
    );
  } else {
    const bgMedia = mediaById.get(bg.mediaId);
    if (!bgMedia) {
      throw new Error("Background media reference is missing.");
    }
    const bgIdx = registerInput(`bg:${bgMedia.id}`, bgMedia, bgMedia.kind === "video");
    const bgFit =
      bg.fit === "contain"
        ? `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=black`
        : `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`;
    const bgOpacity =
      bg.opacity < 100
        ? `,format=rgba,colorchannelmixer=aa=${(bg.opacity / 100).toFixed(3)}`
        : "";
    filterParts.push(
      `[${bgIdx}:v]${bgFit},setsar=1,fps=${fps},trim=duration=${durationSec}${bgOpacity}[base]`,
    );
  }

  let currentVideo = "base";
  const scenes = imageClips(composition);

  // 2. Image scenes + transitions
  const sceneLabels: { clip: ImageClip; label: string }[] = [];
  scenes.forEach((clip, index) => {
    const media = mediaById.get(clip.mediaId);
    if (!media) {
      throw new Error(`Missing media for "${clip.label}".`);
    }
    const inputIdx = registerInput(`img:${clip.id}:${media.id}`, media);
    const label = `scene_${index}`;
    filterParts.push(buildImageSceneFilter(inputIdx, clip, width, height, fps, label));
    sceneLabels.push({ clip, label });
  });

  if (sceneLabels.length === 1) {
    const single = sceneLabels[0]!;
    filterParts.push(
      `[${currentVideo}][${single.label}]overlay=0:0:enable='between(t,${seconds(single.clip.startMs)},${seconds(endOfClip(single.clip))})'[v_scenes]`,
    );
    currentVideo = "v_scenes";
  } else if (sceneLabels.length > 1) {
    let prevLabel = sceneLabels[0]!.label;
    let offsetMs = sceneLabels[0]!.clip.durationMs;
    for (let i = 1; i < sceneLabels.length; i += 1) {
      const curr = sceneLabels[i]!;
      const transition = xfadeName(curr.clip.transition.type) ?? "fade";
      // xfade needs at least one output frame of overlap; a 1 ms transition makes it
      // drop the incoming scene entirely, so "none" uses a single-frame cut.
      const oneFrameMs = Math.ceil(1000 / fps);
      const transMs =
        curr.clip.transition.type === "none"
          ? oneFrameMs
          : Math.max(oneFrameMs, curr.clip.transition.durationMs);
      const nextLabel = `xf_${i}`;
      const offsetSec = seconds(Math.max(0, offsetMs - transMs));
      filterParts.push(
        `[${prevLabel}][${curr.label}]xfade=transition=${transition}:duration=${seconds(transMs)}:offset=${offsetSec}[${nextLabel}]`,
      );
      prevLabel = nextLabel;
      offsetMs += curr.clip.durationMs - transMs;
    }
    // eof_action=pass keeps the base layer running for the full timeline once the
    // scene chain ends (shortest=1 truncated the video below the audio length).
    filterParts.push(
      `[${currentVideo}][${prevLabel}]overlay=0:0:eof_action=pass[v_scenes]`,
    );
    currentVideo = "v_scenes";
  }

  // 2b. Trimmed video clips (frame-accurate trim + audio synchronization)
  const videos = videoClips(composition).filter((clip) => {
    const track = composition.tracks.find((item) => item.id === clip.trackId);
    return Boolean(track?.visible) && clip.visible;
  });
  const videoAudioLabels: string[] = [];
  videos.forEach((clip, idx) => {
    const media = mediaById.get(clip.mediaId);
    if (!media) {
      throw new Error(`Missing media for "${clip.label}".`);
    }
    const inputIdx = registerInput(`vid:${clip.id}:${media.id}`, media, false);
    const clipLabel = `vid_scene_${idx}`;
    const nextLabel = `v_vid_${idx}`;
    filterParts.push(buildVideoSceneFilter(inputIdx, clip, width, height, fps, clipLabel));
    filterParts.push(
      `[${currentVideo}][${clipLabel}]overlay=0:0:enable='between(t,${seconds(clip.startMs)},${seconds(endOfClip(clip))})':eof_action=pass[${nextLabel}]`,
    );
    currentVideo = nextLabel;

    if (clip.audioEnabled && !clip.muted && clip.hasAudioStream !== false) {
      const aLabel = `v_aud_${idx}`;
      const vol = (clip.volume / 100).toFixed(3);
      const delayMs = Math.max(0, Math.round(clip.startMs));
      filterParts.push(
        `[${inputIdx}:a]atrim=start=${seconds(clip.sourceInMs)}:end=${seconds(clip.sourceOutMs)},asetpts=PTS-STARTPTS${atempoFilters(clip.playbackSpeed)},volume=${vol},adelay=${delayMs}|${delayMs}[${aLabel}]`,
      );
      videoAudioLabels.push(`[${aLabel}]`);
    }
  });

  // 3. Shapes
  const shapeTracks = composition.tracks.filter(
    (track) => track.visible && track.kind === "shape",
  );
  shapeTracks.flatMap((t) => sortedClips(t)).forEach((raw, idx) => {
    const clip = raw as ShapeClip;
    const sw = Math.max(4, Math.round((width * clip.transform.scale) / 100));
    const sh =
      clip.shape === "circle"
        ? sw
        : Math.max(4, Math.round(sw * 0.62));
    const x = Math.round(width / 2 + (width * clip.transform.x) / 100 - sw / 2);
    const y = Math.round(height / 2 + (height * clip.transform.y) / 100 - sh / 2);
    const alpha = (clip.transform.opacity / 100).toFixed(2);
    const enable = `between(t,${seconds(clip.startMs)},${seconds(endOfClip(clip))})`;
    const fill = clip.fill === null ? null : safeHexColor(clip.fill, "#ffffff");
    const stroke = safeHexColor(clip.stroke, "#ffffff");
    const strokePx =
      clip.strokeWidth > 0
        ? Math.max(1, Math.round((clip.strokeWidth * height) / 1080))
        : 0;

    if (clip.shape === "circle") {
      const radius = sw / 2;
      const alpha255 = Math.round((clip.transform.opacity / 100) * 255);
      const dist = `hypot(X+0.5-${radius},Y+0.5-${radius})`;
      // geq evaluates its expression for every pixel of every frame, which is very
      // slow in single-threaded ffmpeg.wasm. The circle never changes, so it is
      // generated at 1 frame/second and `fps` repeats those frames up to the output
      // rate (~fps times less per-pixel work).
      const circleSource = (color: string, alphaExpr: string) =>
        `color=c=black:s=${sw}x${sw}:r=1:d=${durationSec},format=rgba,geq=r=${hexChannel(color, 1)}:g=${hexChannel(color, 3)}:b=${hexChannel(color, 5)}:a='${alphaExpr}',fps=${fps}`;
      const layers: { color: string; alphaExpr: string }[] = [];
      if (fill) {
        layers.push({
          color: fill,
          alphaExpr: `${alpha255}*clip(${radius}-${dist}+0.5,0,1)`,
        });
      }
      if (strokePx > 0) {
        const inner = Math.max(0, radius - strokePx);
        layers.push({
          color: stroke,
          alphaExpr: `${alpha255}*clip(${radius}-${dist}+0.5,0,1)*clip(${dist}-${inner}+0.5,0,1)`,
        });
      }
      layers.forEach((layer, layerIdx) => {
        const sourceLabel = `shape_src_${idx}_${layerIdx}`;
        const nextLabel = `v_shape_${idx}_${layerIdx}`;
        filterParts.push(`${circleSource(layer.color, layer.alphaExpr)}[${sourceLabel}]`);
        filterParts.push(
          `[${currentVideo}][${sourceLabel}]overlay=${x}:${y}:eof_action=pass:enable='${enable}'[${nextLabel}]`,
        );
        currentVideo = nextLabel;
      });
      return;
    }

    if (fill) {
      const nextLabel = `v_shape_${idx}_fill`;
      filterParts.push(
        `[${currentVideo}]drawbox=x=${x}:y=${y}:w=${sw}:h=${sh}:color=${fill}@${alpha}:t=fill:enable='${enable}'[${nextLabel}]`,
      );
      currentVideo = nextLabel;
    }
    if (strokePx > 0) {
      const nextLabel = `v_shape_${idx}_stroke`;
      filterParts.push(
        `[${currentVideo}]drawbox=x=${x}:y=${y}:w=${sw}:h=${sh}:color=${stroke}@${alpha}:t=${Math.min(strokePx, Math.floor(Math.min(sw, sh) / 2))}:enable='${enable}'[${nextLabel}]`,
      );
      currentVideo = nextLabel;
    }
  });

  // 4. Text overlays
  const textTracks = composition.tracks.filter(
    (track) => track.visible && track.kind === "text",
  );
  textTracks.flatMap((t) => sortedClips(t)).forEach((raw, idx) => {
    const clip = raw as TextClip;
    const scaledSize = Math.max(10, Math.round((clip.fontSize * height) / 1080));
    const xExpr =
      clip.align === "left"
        ? `w*0.06+(${(clip.transform.x / 100).toFixed(3)}*w)`
        : clip.align === "right"
          ? `w*0.94-text_w+(${(clip.transform.x / 100).toFixed(3)}*w)`
          : `(w-text_w)/2+(${(clip.transform.x / 100).toFixed(3)}*w)`;
    const yExpr = `(h-text_h)/2+(${(clip.transform.y / 100).toFixed(3)}*h)`;
    const nextLabel = `v_text_${idx}`;
    const alpha = (clip.transform.opacity / 100).toFixed(2);
    filterParts.push(
      `[${currentVideo}]drawtext=text='${escapeDrawtext(clip.text)}'${fontFileOption(fontFile)}${DRAWTEXT_LITERAL}:fontsize=${scaledSize}:fontcolor=${clip.color}@${alpha}:x='${xExpr}':y='${yExpr}':enable='between(t,${seconds(clip.startMs)},${seconds(endOfClip(clip))})'[${nextLabel}]`,
    );
    currentVideo = nextLabel;
  });

  // 5. Logo overlays
  const logoTracks = composition.tracks.filter(
    (track) => track.visible && track.kind === "logo",
  );
  logoTracks.flatMap((t) => sortedClips(t)).forEach((raw, idx) => {
    const clip = raw as LogoClip;
    const media = mediaById.get(clip.mediaId);
    if (!media) return;
    const inputIdx = registerInput(`logo:${clip.id}:${media.id}`, media);
    const logoWidth = Math.max(16, Math.round((width * clip.transform.scale) / 100));
    const coords =
      clip.positionMode === "custom"
        ? logoCustomOverlayCoords(clip.transform.x, clip.transform.y, width, height)
        : logoOverlayCoords(clip.alignment, clip.margin, width, height);
    const scaledLogo = `logo_s_${idx}`;
    const nextLabel = `v_logo_${idx}`;
    const alpha =
      clip.transform.opacity < 100
        ? `,format=rgba,colorchannelmixer=aa=${(clip.transform.opacity / 100).toFixed(3)}`
        : "";
    filterParts.push(
      `[${inputIdx}:v]scale=${logoWidth}:-1${alpha}[${scaledLogo}]`,
    );
    const ranges = clip.applyToAllScenes
      ? [`between(t,${seconds(clip.startMs)},${seconds(endOfClip(clip))})`]
      : scenes
          .filter((scene) => clip.sceneClipIds.includes(scene.id))
          .map(
            (scene) =>
              `between(t,${seconds(Math.max(clip.startMs, scene.startMs))},${seconds(Math.min(endOfClip(clip), endOfClip(scene)))})`,
          );
    const enableExpr = ranges.length > 0 ? ranges.join("+") : "0";
    filterParts.push(
      `[${currentVideo}][${scaledLogo}]overlay=${coords.x}:${coords.y}:enable='${enableExpr}'[${nextLabel}]`,
    );
    currentVideo = nextLabel;
  });

  // 5b. Watermark layers (image, transparent logo, text)
  const watermarkClips = composition.tracks
    .filter((track) => track.visible && track.kind === "watermark")
    .flatMap((track) => sortedClips(track))
    .filter((clip): clip is WatermarkClip => clip.type === "watermark")
    .sort((a, b) => a.layerOrder - b.layerOrder);

  if (watermarkClips.length > 0) {
    currentVideo = appendWatermarkFilters({
      watermarks: watermarkClips,
      mediaById,
      registerInput,
      width,
      height,
      durationSec,
      initialVideoLabel: currentVideo,
      filterParts,
      fontFile,
    });
  }

  // 6. Audio mix
  const audioClips = composition.tracks
    .filter((track) => track.visible && track.kind === "audio")
    .flatMap((track) => sortedClips(track))
    .filter((clip): clip is AudioClip => clip.type === "audio");

  const audioLabels: string[] = [];
  audioClips.forEach((clip, idx) => {
    const media = mediaById.get(clip.mediaId);
    if (!media) return;
    const inputIdx = registerInput(`audio:${clip.id}:${media.id}`, media);
    const trimStartSec = seconds(clip.trimStartMs);
    const trimEndSec = seconds(clip.trimStartMs + clip.durationMs);
    const delayMs = Math.max(0, Math.round(clip.startMs));
    const fadeIn =
      clip.fadeInMs > 0 ? `,afade=t=in:st=0:d=${seconds(clip.fadeInMs)}` : "";
    const fadeOut =
      clip.fadeOutMs > 0
        ? `,afade=t=out:st=${seconds(Math.max(0, clip.durationMs - clip.fadeOutMs))}:d=${seconds(clip.fadeOutMs)}`
        : "";
    const vol = (clip.volume / 100).toFixed(3);
    const label = `a_clip_${idx}`;
    filterParts.push(
      `[${inputIdx}:a]atrim=start=${trimStartSec}:end=${trimEndSec},asetpts=PTS-STARTPTS,volume=${vol}${fadeIn}${fadeOut},adelay=${delayMs}|${delayMs}[${label}]`,
    );
    audioLabels.push(`[${label}]`);
  });

  const allAudioLabels = [...videoAudioLabels, ...audioLabels];
  const hasAudio = allAudioLabels.length > 0;
  if (hasAudio) {
    if (allAudioLabels.length === 1) {
      filterParts.push(`${allAudioLabels[0]}apad=whole_dur=${durationSec}[a_out]`);
    } else {
      filterParts.push(
        `${allAudioLabels.join("")}amix=inputs=${allAudioLabels.length}:duration=longest:dropout_transition=0,apad=whole_dur=${durationSec}[a_out]`,
      );
    }
  }

  const filterComplex = filterParts.join(";");

  // Build safe argument array (never shell-interpolated).
  const ffmpegArgs: string[] = ["-y", "-progress", "pipe:1", "-nostats"];

  for (const input of inputs) {
    if (input.kind === "image") {
      ffmpegArgs.push("-loop", "1", "-i", input.path);
    } else if (input.kind === "video" && input.loop) {
      ffmpegArgs.push("-stream_loop", "-1", "-i", input.path);
    } else {
      ffmpegArgs.push("-i", input.path);
    }
  }

  ffmpegArgs.push(
    "-filter_complex",
    filterComplex,
    "-map",
    `[${currentVideo}]`,
  );

  if (hasAudio) {
    ffmpegArgs.push("-map", "[a_out]", "-c:a", audioCodec);
  } else {
    ffmpegArgs.push("-an");
  }

  ffmpegArgs.push("-c:v", videoCodec, "-pix_fmt", "yuv420p", "-r", String(fps));
  if (x264Preset && videoCodec === "libx264") {
    ffmpegArgs.push("-preset", x264Preset);
  }

  const crf = crfForQuality(videoCodec, exportSettings.quality);
  if (crf) {
    ffmpegArgs.push("-crf", crf);
  } else if (exportSettings.bitrateKbps) {
    ffmpegArgs.push("-b:v", `${exportSettings.bitrateKbps}k`);
  }

  if (format === "mp4") {
    ffmpegArgs.push("-movflags", "+faststart");
  }

  ffmpegArgs.push("-t", durationSec, outputPath);

  return {
    outputWidth: width,
    outputHeight: height,
    frameRate: fps,
    format,
    videoCodec,
    audioCodec,
    durationMs,
    inputs,
    filterComplex,
    hasAudio,
    outputPath,
    ffmpegArgs,
  };
}

/**
 * Compile a safe FFmpeg render plan for stamping a watermark preset onto a
 * standalone local video file (used by the optional Batch Watermark workflow).
 */
export function buildVideoWatermarkRenderPlan(params: {
  sourceVideoPath: string;
  outputPath: string;
  width: number;
  height: number;
  frameRate: number;
  durationMs: number;
  preset: WatermarkPreset;
  watermarkMedia?: MediaReference | null;
  workspaceRoot?: string;
  format: CompositionFormat;
}): RenderPlan {
  const {
    sourceVideoPath,
    outputPath,
    width,
    height,
    frameRate,
    durationMs,
    preset,
    watermarkMedia,
    workspaceRoot,
    format,
  } = params;

  if (!sourceVideoPath || sourceVideoPath.includes("\u0000")) {
    throw new Error("Invalid source video path.");
  }
  if (!outputPath || outputPath.includes("\u0000")) {
    throw new Error("Invalid output video path.");
  }
  if (preset.watermarkKind !== "text" && !watermarkMedia) {
    throw new Error("Selected watermark preset requires an image/logo media reference.");
  }

  const safeW = width % 2 === 0 ? width : width + 1;
  const safeH = height % 2 === 0 ? height : height + 1;
  const videoCodec: RenderPlan["videoCodec"] =
    format === "webm" ? "libvpx-vp9" : "libx264";
  const audioCodec: RenderPlan["audioCodec"] =
    format === "webm" ? "libopus" : "aac";

  const inputs: RenderInputSource[] = [
    { mediaId: "source-video", path: sourceVideoPath, kind: "video" },
  ];
  const mediaById = new Map<string, MediaReference>();
  if (watermarkMedia) {
    mediaById.set(watermarkMedia.id, watermarkMedia);
  }

  const registerInput = (_key: string, reference: MediaReference): number => {
    const existing = inputs.findIndex((item) => item.mediaId === reference.id);
    if (existing >= 0) {
      return existing;
    }
    inputs.push({
      mediaId: reference.id,
      path: resolveMediaPath(reference, workspaceRoot),
      kind: reference.kind,
    });
    return inputs.length - 1;
  };

  const clip: WatermarkClip = {
    id: `batch-${preset.id}`,
    trackId: "track-watermarks",
    type: "watermark",
    label: preset.name,
    watermarkKind: preset.watermarkKind,
    visible: true,
    mediaId: watermarkMedia?.id ?? preset.mediaId,
    text: preset.text,
    fontFamily: preset.fontFamily,
    fontSize: preset.fontSize,
    fontWeight: preset.fontWeight,
    color: preset.color,
    align: preset.align,
    textBackgroundColor: preset.textBackgroundColor,
    textBackgroundOpacity: preset.textBackgroundOpacity,
    textOutlineColor: preset.textOutlineColor,
    textOutlineWidth: preset.textOutlineWidth,
    alignment: preset.alignment,
    positionMode: preset.positionMode,
    marginX: preset.marginX,
    marginY: preset.marginY,
    widthPercent: preset.widthPercent,
    heightPercent: preset.heightPercent,
    preserveAspectRatio: preset.preserveAspectRatio,
    blendMode: preset.blendMode,
    applyToEntireVideo: preset.applyToEntireVideo,
    startMs: 0,
    durationMs: Math.max(250, durationMs || preset.defaultDurationMs),
    layerOrder: 1,
    locked: false,
    transform: { ...preset.transform },
  };

  const filterParts: string[] = [];
  const durationSec = seconds(Math.max(250, durationMs || preset.defaultDurationMs));
  const outLabel = appendWatermarkFilters({
    watermarks: [clip],
    mediaById,
    registerInput,
    width: safeW,
    height: safeH,
    durationSec,
    initialVideoLabel: "0:v",
    filterParts,
  });

  const filterComplex = filterParts.join(";");
  const ffmpegArgs: string[] = ["-y", "-progress", "pipe:1", "-nostats", "-i", sourceVideoPath];
  for (let i = 1; i < inputs.length; i += 1) {
    ffmpegArgs.push("-loop", "1", "-i", inputs[i]!.path);
  }
  ffmpegArgs.push(
    "-filter_complex",
    filterComplex,
    "-map",
    `[${outLabel}]`,
    "-map",
    "0:a?",
    "-c:v",
    videoCodec,
    "-pix_fmt",
    "yuv420p",
    "-r",
    String(frameRate),
    "-crf",
    videoCodec === "libvpx-vp9" ? "24" : "18",
    "-c:a",
    format === "webm" ? "libopus" : "copy",
  );
  if (format === "mp4") {
    ffmpegArgs.push("-movflags", "+faststart");
  }
  ffmpegArgs.push(outputPath);

  return {
    outputWidth: safeW,
    outputHeight: safeH,
    frameRate,
    format,
    videoCodec,
    audioCodec,
    durationMs,
    inputs,
    filterComplex,
    hasAudio: true,
    outputPath,
    ffmpegArgs,
  };
}
