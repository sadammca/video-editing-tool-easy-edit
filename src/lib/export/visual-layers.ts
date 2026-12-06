import { buildClipChannels, type ClipChannels } from "@/lib/composition/channels";
import {
  MAX_EXPR_NODES,
  PI,
  evalExpr,
  exprSize,
  isConstant,
  mul,
  num,
  toFfmpeg,
  type Expr,
} from "@/lib/composition/expr";
import {
  BLUR_LEVELS,
  BLUR_MAX_SIGMA_FRACTION,
  mainLayerZ,
  resolveTransitions,
  trackOrderByClipId,
  visualBaseZ,
  visualClips,
  type ResolvedTransition,
  type VisualClip,
} from "@/lib/composition/transitions";
import type { MediaReference } from "@/types";
import type { FitMode, ProjectComposition, VideoClip } from "@/types/composition";

/** Mask/opacity planes are generated at 1/PLANE_DOWNSCALE size and scaled back up. */
const PLANE_DOWNSCALE = 4;
/** Source window kept in front of a held video frame so the last decoded frame exists. */
const HOLD_WINDOW_SEC = 0.2;

const sec = (ms: number): string => (Math.max(0, ms) / 1000).toFixed(3);
const num4 = (value: number): string => String(Number(value.toFixed(4)));
const signed = (value: number): string => (value < 0 ? `(${num4(value)})` : num4(value));

/**
 * Cover-fit blurred backdrop. The blur is computed at 1/BLUR_DOWNSCALE size and scaled back
 * up: a sigma-24 blur is so soft that the result is visually the same, but it costs about
 * 1/64th of a full-resolution gblur on every frame.
 */
const BLUR_DOWNSCALE = 8;
export function blurredBackground(w: number, h: number): string {
  const even = (value: number) => Math.max(2, Math.round(value / BLUR_DOWNSCALE / 2) * 2);
  const sw = even(w);
  const sh = even(h);
  return `scale=${sw}:${sh}:force_original_aspect_ratio=increase,crop=${sw}:${sh},gblur=sigma=${24 / BLUR_DOWNSCALE},scale=${w}:${h}:flags=bilinear`;
}

export interface VisualLayerContext {
  composition: ProjectComposition;
  mediaById: ReadonlyMap<string, MediaReference>;
  registerInput: (key: string, reference: MediaReference, loop?: boolean) => number;
  width: number;
  height: number;
  fps: number;
  filterParts: string[];
  /** Label of the stream the layers are drawn onto. */
  currentVideo: string;
}

interface LayerSpec {
  id: string;
  clip: VisualClip;
  role: "main" | "hold";
  channels: ClipChannels;
  /** Timeline seconds between which the layer is drawn. */
  fromSec: number;
  untilSec: number;
  /** Timeline seconds that expression time zero maps to. */
  epochSec: number;
  /** Timeline seconds of the first frame of the layer stream. */
  streamStartSec: number;
  /** Seconds of layer stream (before any hold padding). */
  lengthSec: number;
  /** Source seconds kept before the last frame of a held video clip. */
  windowSrcSec: number;
  /** Transition driving the mask (only the incoming clip has one). */
  maskDurationSec: number;
  z: number;
}

function checkSize(expr: Expr, what: string): void {
  if (exprSize(expr) > MAX_EXPR_NODES) {
    throw new Error(`The animation on a clip is too complex to export (${what}). Remove some keyframes.`);
  }
}

/** FFmpeg expression text for `expr` using the supplied time variable. */
function ff(expr: Expr, tVar: string): string {
  return toFfmpeg(expr, tVar);
}

function fitFilters(
  src: string,
  tag: string,
  fit: FitMode,
  w: number,
  h: number,
): { parts: string[]; label: string } {
  const label = `fit_${tag}`;
  if (fit === "blur") {
    return {
      parts: [
        `[${src}]split=2[fbg_${tag}][ffg_${tag}]`,
        `[fbg_${tag}]${blurredBackground(w, h)}[fbgb_${tag}]`,
        `[ffg_${tag}]scale=${w}:${h}:force_original_aspect_ratio=decrease[ffgb_${tag}]`,
        `[fbgb_${tag}][ffgb_${tag}]overlay=(W-w)/2:(H-h)/2,setsar=1,format=rgba[${label}]`,
      ],
      label,
    };
  }
  if (fit === "contain") {
    return {
      parts: [
        `[${src}]scale=${w}:${h}:force_original_aspect_ratio=decrease,format=rgba,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black@0,setsar=1[${label}]`,
      ],
      label,
    };
  }
  return {
    parts: [
      `[${src}]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1,format=rgba[${label}]`,
    ],
    label,
  };
}

function maskExpression(
  channels: ClipChannels,
  tVar: string,
): string {
  const mask = channels.mask;
  if (!mask) return "1";
  const p = `(${ff(mask.progress, tVar)})`;
  if (mask.kind === "wipe") {
    switch (mask.direction) {
      case "left":
        return `clip(W*${p}-(W-1-X),0,1)`;
      case "up":
        return `clip(H*${p}-(H-1-Y),0,1)`;
      case "down":
        return `clip(H*${p}-Y,0,1)`;
      default:
        return `clip(W*${p}-X,0,1)`;
    }
  }
  const radius = "hypot(W/2,H/2)";
  const dist = "hypot(X+0.5-W/2,Y+0.5-H/2)";
  return mask.direction === "close"
    ? `clip(${dist}-(1-${p})*${radius}+0.5,0,1)`
    : `clip(${p}*${radius}-${dist}+0.5,0,1)`;
}

/** Emit one layer's filter chain and return the label of its full-canvas RGBA stream. */
function emitLayer(ctx: VisualLayerContext, spec: LayerSpec): string {
  const { width: w, height: h, fps, filterParts } = ctx;
  const { clip, channels } = spec;
  const media = ctx.mediaById.get(clip.mediaId);
  if (!media) {
    throw new Error(`Missing media for "${clip.label}".`);
  }
  const tag = spec.id;
  const inputIdx = ctx.registerInput(`${spec.role === "main" ? "" : "hold:"}${clip.type}:${clip.id}:${media.id}`, media, false);

  // 1. Source frames, with the clip-local timeline starting at 0.
  let holdPadSec = 0;
  let imageHoldSec = 0;
  const src = `src_${tag}`;
  if (clip.type === "video") {
    const speed = clip.playbackSpeed.toFixed(4);
    if (spec.role === "main") {
      filterParts.push(
        `[${inputIdx}:v]trim=start=${sec(clip.sourceInMs)}:end=${sec(clip.sourceOutMs)},setpts=(PTS-STARTPTS)/${speed},fps=${fps}[${src}]`,
      );
    } else {
      filterParts.push(
        `[${inputIdx}:v]trim=start=${(clip.sourceOutMs / 1000 - spec.windowSrcSec).toFixed(3)}:end=${sec(clip.sourceOutMs)},setpts=(PTS-STARTPTS)/${speed},fps=${fps}[${src}]`,
      );
      holdPadSec = spec.untilSec - spec.fromSec + 0.5;
    }
  } else if (spec.role === "main") {
    filterParts.push(
      `[${inputIdx}:v]fps=${fps},trim=duration=${spec.lengthSec.toFixed(3)},setpts=PTS-STARTPTS[${src}]`,
    );
  } else {
    imageHoldSec = spec.untilSec - spec.fromSec + 0.5;
    filterParts.push(
      `[${inputIdx}:v]fps=${fps},trim=duration=${(spec.untilSec - spec.fromSec + 0.5).toFixed(3)},setpts=PTS-STARTPTS[${src}]`,
    );
  }

  // 2. Fit into the canvas (RGBA, transparent where the fit leaves gaps).
  const fit = fitFilters(src, tag, clip.transform.fit, w, h);
  filterParts.push(...fit.parts);
  let current = fit.label;
  const step = (chain: string): void => {
    const next = `${current}_${filterParts.length}`;
    filterParts.push(`[${current}]${chain}[${next}]`);
    current = next;
  };

  if (holdPadSec > 0) {
    step(`tpad=stop_mode=clone:stop_duration=${holdPadSec.toFixed(3)}`);
  }

  // Time variables for each filter family. `n` counts frames of this stream; the stream
  // starts `offsetSec` after expression time zero.
  const offsetSec = spec.streamStartSec - spec.epochSec;
  const frameT = `(n/${fps}+${signed(offsetSec)})`;
  const geqT = `(T+${signed(offsetSec)})`;

  // 3. Flip (static, matches the preview's mirrored layer).
  const flips: string[] = [];
  if (clip.transform.flipX) flips.push("hflip");
  if (clip.transform.flipY) flips.push("vflip");
  if (flips.length > 0) step(flips.join(","));

  // 4. Blur steps (transitions only).
  if (!isConstant(channels.blur) || evalExpr(channels.blur, 0) > 0) {
    checkSize(channels.blur, "blur");
    const blur = ff(channels.blur, frameT);
    const sigmaMax = w * BLUR_MAX_SIGMA_FRACTION;
    const steps: string[] = [];
    for (let level = 1; level <= BLUR_LEVELS; level += 1) {
      const sigma = (sigmaMax * level) / BLUR_LEVELS;
      steps.push(
        `gblur=sigma=${sigma.toFixed(2)}:steps=2:enable='eq(round((${blur})*${BLUR_LEVELS}),${level})'`,
      );
    }
    step(steps.join(","));
  }

  // 5. Opacity and mask: a constant opacity is a plain alpha multiply; anything that
  // changes over time becomes a grey plane merged into the alpha channel.
  const opacityConstant = isConstant(channels.opacity);
  const opacityValue = opacityConstant ? evalExpr(channels.opacity, 0) : 1;
  if (!channels.mask && opacityConstant) {
    if (opacityValue < 0.9995) {
      step(`colorchannelmixer=aa=${opacityValue.toFixed(3)}`);
    }
  } else {
    checkSize(channels.opacity, "opacity");
    const opacityAt = (tVar: string): string => `(${ff(channels.opacity, tVar)})`;
    const planes: string[] = [];
    const planeSegment = (
      index: number,
      sizeW: number,
      sizeH: number,
      durationSec: number,
      expression: string,
    ): string => {
      const label = `plane_${tag}_${index}`;
      const scaleUp = sizeW === w && sizeH === h ? "" : `,scale=${w}:${h}:flags=bilinear,setsar=1`;
      filterParts.push(
        `color=c=black:s=${sizeW}x${sizeH}:r=${fps}:d=${durationSec.toFixed(3)},format=gray,geq=lum='255*clip(${expression},0,1)'${scaleUp},format=gray[${label}]`,
      );
      return label;
    };
    const totalSec = spec.lengthSec + holdPadSec + imageHoldSec;
    if (channels.mask) {
      const lowW = Math.max(2, Math.round(w / PLANE_DOWNSCALE / 2) * 2);
      const lowH = Math.max(2, Math.round(h / PLANE_DOWNSCALE / 2) * 2);
      checkSize(channels.mask.progress, "transition mask");
      const maskSec = Math.min(spec.maskDurationSec, totalSec);
      planes.push(
        planeSegment(
          0,
          lowW,
          lowH,
          maskSec,
          `${maskExpression(channels, geqT)}*${opacityAt(geqT)}`,
        ),
      );
      if (totalSec - maskSec > 0.5 / fps) {
        const tail = `(T+${signed(offsetSec + maskSec)})`;
        planes.push(planeSegment(1, 2, 2, totalSec - maskSec, opacityAt(tail)));
      }
    } else {
      planes.push(planeSegment(0, 2, 2, totalSec, opacityAt(geqT)));
    }
    let plane = planes[0]!;
    if (planes.length > 1) {
      const joined = `plane_${tag}`;
      filterParts.push(`${planes.map((label) => `[${label}]`).join("")}concat=n=${planes.length}:v=1:a=0[${joined}]`);
      plane = joined;
    }
    const merged = `merged_${tag}`;
    if (clip.transform.fit === "contain") {
      // Keep the transparent letterbox: multiply the layer's own alpha by the plane.
      filterParts.push(
        `[${current}]split=2[mrgb_${tag}][malpha_${tag}]`,
        `[malpha_${tag}]alphaextract[mam_${tag}]`,
        `[mam_${tag}][${plane}]blend=all_mode=multiply[mam2_${tag}]`,
        `[mrgb_${tag}][mam2_${tag}]alphamerge,format=rgba[${merged}]`,
      );
    } else {
      filterParts.push(`[${current}][${plane}]alphamerge,format=rgba[${merged}]`);
    }
    current = merged;
  }

  // 6. Geometry: rotate (in layer space), then scale, then translate at overlay time.
  const rotationConstant = isConstant(channels.rotation);
  const rotationValue = rotationConstant ? evalExpr(channels.rotation, 0) : 0;
  const rotated = !rotationConstant || Math.abs(rotationValue) > 1e-6;
  if (rotated) {
    checkSize(channels.rotation, "rotation");
    const diagonal = Math.ceil(Math.hypot(w, h) / 2) * 2;
    const angle = rotationConstant
      ? num4((rotationValue * PI) / 180)
      : ff(mul(channels.rotation, num(PI / 180)), frameT);
    step(`rotate=a='${angle}':ow=${diagonal}:oh=${diagonal}:fillcolor=black@0:bilinear=1`);
  }

  const scaleConstant = isConstant(channels.scaleX) && isConstant(channels.scaleY);
  const sx = scaleConstant ? evalExpr(channels.scaleX, 0) : 1;
  const sy = scaleConstant ? evalExpr(channels.scaleY, 0) : 1;
  const scaled = !scaleConstant || Math.abs(sx - 1) > 1e-4 || Math.abs(sy - 1) > 1e-4;
  if (scaled) {
    checkSize(channels.scaleX, "scale");
    checkSize(channels.scaleY, "scale");
    const wExpr = scaleConstant ? num4(sx) : ff(channels.scaleX, frameT);
    const hExpr = scaleConstant ? num4(sy) : ff(channels.scaleY, frameT);
    step(
      `scale=w='max(2,round(iw*${wExpr}))':h='max(2,round(ih*${hExpr}))':flags=bicubic${scaleConstant ? "" : ":eval=frame"}`,
    );
  }

  step(`setpts=PTS-STARTPTS+${spec.streamStartSec.toFixed(4)}/TB`);
  const finalLabel = `layer_${tag}`;
  filterParts[filterParts.length - 1] = filterParts[filterParts.length - 1]!.replace(
    /\[[^\]]+\]$/,
    `[${finalLabel}]`,
  );
  return finalLabel;
}

function overlayExpression(
  channels: ClipChannels,
  w: number,
  h: number,
  overlayT: string,
): { x: string; y: string } {
  const axis = (expr: Expr, size: number, extent: string): string => {
    const centre = `(${size}-${extent})/2`;
    if (isConstant(expr)) {
      const px = (size * evalExpr(expr, 0)) / 100;
      return Math.abs(px) < 1e-6 ? centre : `${centre}+${signed(Number(px.toFixed(3)))}`;
    }
    checkSize(expr, "position");
    return `${centre}+${size}*(${ff(expr, overlayT)})/100`;
  };
  return { x: axis(channels.x, w, "overlay_w"), y: axis(channels.y, h, "overlay_h") };
}

/**
 * Draw every image and video layer onto `ctx.currentVideo`, in the same order the preview
 * stacks them: held outgoing clips, then playing clips, videos above images. Returns the
 * label of the finished stream.
 */
export function appendVisualLayers(ctx: VisualLayerContext): string {
  const { composition, filterParts, width: w, height: h, fps } = ctx;
  const clips = visualClips(composition);
  const resolved = resolveTransitions(composition);
  const orderByClip = trackOrderByClipId(composition);
  const incomingByClip = new Map<string, ResolvedTransition>(
    resolved.map((item) => [item.toClip.id, item]),
  );

  type Item =
    | { kind: "layer"; z: number; order: number; spec: LayerSpec }
    | { kind: "backdrop"; z: number; order: number; color: "black" | "white"; fromSec: number; untilSec: number };
  const items: Item[] = [];
  let order = 0;

  for (const item of resolved) {
    const incomingChannels = buildClipChannels(item.toClip, { role: "main", incoming: item });
    const fromSec = item.holdStartMs / 1000;
    const untilSec = (item.startMs + item.durationMs) / 1000;
    const holdZ = visualBaseZ(item.toClip, orderByClip.get(item.toClip.id) ?? 0) - 1;
    if (untilSec > fromSec + 1 / fps) {
      const outgoing = buildClipChannels(item.fromClip, { role: "outgoing", leaving: item });
      const isVideo = item.fromClip.type === "video";
      const fromVideo = item.fromClip as VideoClip;
      const windowSrcSec = isVideo
        ? Math.min(
            HOLD_WINDOW_SEC,
            (fromVideo.sourceOutMs - fromVideo.sourceInMs) / 1000,
            fromSec * fromVideo.playbackSpeed,
          )
        : 0;
      const windowSec = isVideo ? windowSrcSec / fromVideo.playbackSpeed : 0;
      const streamStartSec = fromSec - windowSec;
      items.push({
        kind: "layer",
        z: holdZ,
        order: (order += 1),
        spec: {
          id: `h${order}`,
          clip: item.fromClip,
          role: "hold",
          channels: outgoing,
          fromSec,
          untilSec,
          epochSec: item.startMs / 1000,
          streamStartSec,
          lengthSec: windowSec,
          windowSrcSec,
          maskDurationSec: 0,
          z: holdZ,
        },
      });
    }
    if (incomingChannels.backdrop) {
      items.push({
        kind: "backdrop",
        z: holdZ - 1,
        order: (order += 1),
        color: incomingChannels.backdrop,
        fromSec: item.startMs / 1000,
        untilSec: (item.startMs + item.durationMs) / 1000,
      });
    }
  }

  clips.forEach((clip, index) => {
    const incoming = incomingByClip.get(clip.id) ?? null;
    const channels = buildClipChannels(clip, { role: "main", incoming });
    const z = mainLayerZ(clip, orderByClip.get(clip.id) ?? 0);
    items.push({
      kind: "layer",
      z,
      order: (order += 1),
      spec: {
        id: `m${index}`,
        clip,
        role: "main",
        channels,
        fromSec: clip.startMs / 1000,
        untilSec: (clip.startMs + clip.durationMs) / 1000,
        epochSec: clip.startMs / 1000,
        streamStartSec: clip.startMs / 1000,
        lengthSec: clip.durationMs / 1000,
        windowSrcSec: 0,
        maskDurationSec: incoming ? incoming.durationMs / 1000 : 0,
        z,
      },
    });
  });

  items.sort((a, b) => a.z - b.z || a.order - b.order);

  let current = ctx.currentVideo;
  let counter = 0;
  for (const item of items) {
    counter += 1;
    const next = `v_vis_${counter}`;
    if (item.kind === "backdrop") {
      filterParts.push(
        `[${current}]drawbox=x=0:y=0:w=${w}:h=${h}:color=${item.color}:t=fill:enable='between(t,${item.fromSec.toFixed(3)},${item.untilSec.toFixed(3)})'[${next}]`,
      );
      current = next;
      continue;
    }
    const spec = item.spec;
    const layer = emitLayer(ctx, spec);
    const rotated = !isConstant(spec.channels.rotation) || Math.abs(evalExpr(spec.channels.rotation, 0)) > 1e-6;
    const scaled =
      !isConstant(spec.channels.scaleX) ||
      !isConstant(spec.channels.scaleY) ||
      Math.abs(evalExpr(spec.channels.scaleX, 0) - 1) > 1e-4 ||
      Math.abs(evalExpr(spec.channels.scaleY, 0) - 1) > 1e-4;
    const moved =
      !isConstant(spec.channels.x) ||
      !isConstant(spec.channels.y) ||
      Math.abs(evalExpr(spec.channels.x, 0)) > 1e-6 ||
      Math.abs(evalExpr(spec.channels.y, 0)) > 1e-6;
    const enable = `between(t,${spec.fromSec.toFixed(3)},${spec.untilSec.toFixed(3)})`;
    if (!rotated && !scaled && !moved) {
      filterParts.push(`[${current}][${layer}]overlay=0:0:eof_action=pass:enable='${enable}'[${next}]`);
    } else {
      const { x, y } = overlayExpression(spec.channels, w, h, `(t-${num4(spec.epochSec)})`);
      filterParts.push(
        `[${current}][${layer}]overlay=x='${x}':y='${y}':eval=frame:eof_action=pass:enable='${enable}'[${next}]`,
      );
    }
    current = next;
  }
  return current;
}

