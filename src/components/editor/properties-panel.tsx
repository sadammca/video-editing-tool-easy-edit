"use client";

import { useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  ImagePlus,
  Layers,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Trash2,
  Type,
  Upload,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { WatermarkInspector } from "@/components/watermark/watermark-inspector";
import { useProjects } from "@/features/projects/projects-provider";
import type { StudioProject } from "@/features/projects/types";
import { useEditor } from "@/features/video-editor/editor-store";
import { getToolDefinition } from "@/features/video-editor/tools";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import {
  ANIMATION_PRESETS,
  EASING_OPTIONS,
  resetAnimation,
  startEndForAnimation,
} from "@/lib/composition/animation";
import {
  DEFAULT_BACKGROUND,
  DEFAULT_TRANSFORM,
  MIN_CLIP_DURATION_MS,
  SHAPE_COLOR_SWATCHES,
} from "@/lib/composition/defaults";
import { imageClips } from "@/lib/composition/evaluation";
import {
  addAudioClip,
  addImageClip,
  addLogoClip,
  addShapeClip,
  addTextClip,
  duplicateClip,
  nudgeClipOrder,
  removeClip,
  resizeClip,
  sortedClips,
  splitClip,
  timelineDurationMs,
  updateClip,
} from "@/lib/composition/timeline";
import { validateComposition } from "@/lib/composition/validation";
import { importProjectMediaFiles } from "@/lib/media/project-media-import";
import { formatTimecode } from "@/lib/utilities/format";
import type { MediaKind, MediaReference } from "@/types";
import type {
  AnimationPreset,
  AudioClip,
  CompositionAspectRatio,
  CompositionClip,
  CompositionTransform,
  EasingId,
  FitMode,
  ImageClip,
  LogoAlignment,
  LogoClip,
  ProjectComposition,
  ShapeClip,
  ShapeKind,
  TextAlign,
  TextClip,
  TextWeight,
  TransitionType,
} from "@/types/composition";

import { VideoTrimInspector } from "./video-trim-inspector";
import {
  ColorField,
  InspectorField,
  ReadonlyField,
  SelectField,
  SliderField,
} from "./inspector-controls";

const FIT_MODES: readonly { value: FitMode; label: string }[] = [
  { value: "cover", label: "Cover" },
  { value: "contain", label: "Contain" },
  { value: "blur", label: "Blur background" },
];

const ANIMATION_OPTIONS = ANIMATION_PRESETS.map((preset) => ({
  value: preset.value,
  label:
    preset.group === "None" || preset.group === "Custom"
      ? preset.label
      : `${preset.group} · ${preset.label}`,
}));

const TRANSITIONS: readonly { value: TransitionType; label: string }[] = [
  { value: "none", label: "None" },
  { value: "fade", label: "Fade" },
  { value: "crossfade", label: "Crossfade" },
  { value: "slide-left", label: "Slide left" },
  { value: "slide-right", label: "Slide right" },
  { value: "zoom", label: "Zoom" },
];

const LOGO_ALIGNMENTS: readonly { value: LogoAlignment; label: string }[] = [
  { value: "top-left", label: "Top left" },
  { value: "top-center", label: "Top center" },
  { value: "top-right", label: "Top right" },
  { value: "center", label: "Center" },
  { value: "bottom-left", label: "Bottom left" },
  { value: "bottom-center", label: "Bottom center" },
  { value: "bottom-right", label: "Bottom right" },
];

const LOGO_CUSTOM_POSITION = "custom";

const LOGO_POSITION_OPTIONS: readonly { value: string; label: string }[] = [
  ...LOGO_ALIGNMENTS,
  { value: LOGO_CUSTOM_POSITION, label: "Custom (drag in preview)" },
];

const TEXT_ALIGNMENTS: { value: TextAlign; label: string; icon: typeof AlignLeft }[] = [
  { value: "left", label: "Align left", icon: AlignLeft },
  { value: "center", label: "Align center", icon: AlignCenter },
  { value: "right", label: "Align right", icon: AlignRight },
];

const FONT_FAMILIES = ["Inter", "Georgia", "Arial", "Courier New", "Times New Roman"] as const;
const FONT_WEIGHTS: readonly { value: TextWeight; label: string }[] = [
  { value: "300", label: "Light" },
  { value: "400", label: "Regular" },
  { value: "500", label: "Medium" },
  { value: "600", label: "Semi bold" },
  { value: "700", label: "Bold" },
];

const ASPECT_RATIO_CHOICES: readonly { value: CompositionAspectRatio; label: string }[] = [
  { value: "16:9", label: "16:9 Landscape" },
  { value: "9:16", label: "9:16 Vertical" },
  { value: "1:1", label: "1:1 Square" },
  { value: "4:5", label: "4:5 Portrait" },
  { value: "4:3", label: "4:3 Classic" },
];

function useCompositionEditor() {
  const { state, updateComposition, dispatch, selectedClip } = useEditor();
  const composition = state.composition;
  return {
    composition,
    updateComposition,
    dispatch,
    selectedClip,
    playheadMs: state.playheadMs,
  };
}

function findTrackByKind(composition: ProjectComposition, kind: string) {
  return composition.tracks.find((track) => track.kind === kind) ?? null;
}

function DirectImportButton({
  project,
  accept,
  label,
  onImported,
}: {
  project: StudioProject;
  accept: string;
  label: string;
  onImported: (reference: MediaReference) => void;
}) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const { saveProject } = useProjects();
  const { composition } = useCompositionEditor();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file || !service || !workspace) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const outcome = await importProjectMediaFiles({
        files: [file],
        service,
        workspaceRoot: workspace.rootPath,
        project,
        composition,
        saveProject,
      });
      const first = outcome.imported[0]?.reference;
      if (first) {
        onImported(first);
      } else if (outcome.skipped[0]?.duplicateOf) {
        const existing = project.mediaItems.find(
          (item) => item.id === outcome.skipped[0]?.duplicateOf,
        );
        if (existing) {
          onImported(existing);
        }
      } else if (outcome.failed[0]) {
        setError(outcome.failed[0].message);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Import failed.");
    } finally {
      setBusy(false);
      if (inputRef.current) {
        inputRef.current.value = "";
      }
    }
  };

  return (
    <div className="space-y-1">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!service || !workspace || busy}
        onClick={() => inputRef.current?.click()}
      >
        <Upload className="h-3.5 w-3.5" aria-hidden />
        {busy ? "Importing…" : label}
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        aria-label={label}
        onChange={(event) => void handleFiles(Array.from(event.target.files ?? []))}
      />
      {error ? (
        <p role="alert" className="text-[11px] text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function MediaChoice({
  project,
  kind,
  value,
  onChange,
  label,
}: {
  project: StudioProject;
  kind: MediaKind;
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
}) {
  const options = project.mediaItems.filter((item) => item.kind === kind);
  return (
    <InspectorField label={label}>
      <select
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
        className="h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-xs text-foreground"
        aria-label={label}
      >
        <option value="">
          {options.length === 0 ? "No matching media imported" : "Choose media"}
        </option>
        {options.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
            {item.availability === "missing" ? " (missing)" : ""}
          </option>
        ))}
      </select>
    </InspectorField>
  );
}

function noSelection(message: string) {
  return (
    <p className="rounded-md border border-dashed border-border p-3 text-xs text-text-muted">
      {message}
    </p>
  );
}

function TransformControls({
  transform,
  coalescePrefix,
  onChange,
}: {
  transform: CompositionTransform;
  coalescePrefix: string;
  onChange: (patch: Partial<CompositionTransform>, coalesceKey?: string) => void;
}) {
  return (
    <div className="space-y-3">
      <SliderField
        label="Position X"
        value={transform.x}
        min={-100}
        max={100}
        suffix="%"
        onChange={(x) => onChange({ x }, `${coalescePrefix}-x`)}
      />
      <SliderField
        label="Position Y"
        value={transform.y}
        min={-100}
        max={100}
        suffix="%"
        onChange={(y) => onChange({ y }, `${coalescePrefix}-y`)}
      />
      <SliderField
        label="Scale"
        value={transform.scale}
        min={1}
        max={400}
        suffix="%"
        onChange={(scale) => onChange({ scale }, `${coalescePrefix}-scale`)}
      />
      <SliderField
        label="Rotation"
        value={transform.rotation}
        min={-180}
        max={180}
        suffix="°"
        onChange={(rotation) => onChange({ rotation }, `${coalescePrefix}-rotation`)}
      />
      <SliderField
        label="Opacity"
        value={transform.opacity}
        min={0}
        max={100}
        suffix="%"
        onChange={(opacity) => onChange({ opacity }, `${coalescePrefix}-opacity`)}
      />
      <SelectField
        label="Fit mode"
        value={transform.fit}
        options={FIT_MODES}
        onChange={(fit) => onChange({ fit })}
      />
      <div className="flex items-center gap-4 text-xs text-text-secondary">
        <label className="flex items-center gap-2">
          <Switch
            checked={transform.flipX}
            onCheckedChange={(flipX) => onChange({ flipX })}
            aria-label="Flip horizontally"
          />
          Flip horizontal
        </label>
        <label className="flex items-center gap-2">
          <Switch
            checked={transform.flipY}
            onCheckedChange={(flipY) => onChange({ flipY })}
            aria-label="Flip vertically"
          />
          Flip vertical
        </label>
      </div>
    </div>
  );
}

function AnimationControlsSection({
  clip,
  onUpdateClip,
  onPreview,
}: {
  clip: ImageClip;
  onUpdateClip: (patch: Partial<ImageClip>, coalesceKey?: string) => void;
  onPreview: () => void;
}) {
  const animation = clip.animation;
  const updateAnimation = (
    patch: Partial<ImageClip["animation"]>,
    coalesceKey?: string,
  ) => onUpdateClip({ animation: { ...animation, ...patch } }, coalesceKey);
  const bounds = startEndForAnimation(animation);

  return (
    <div className="space-y-3 rounded-md border border-border p-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
        Animation
      </p>
      <SelectField
        label="Animation preset"
        value={animation.preset}
        options={ANIMATION_OPTIONS}
        onChange={(preset: AnimationPreset) => updateAnimation({ preset })}
      />
      <SliderField
        label="Animation duration"
        value={animation.durationMs}
        min={0}
        max={Math.max(1000, clip.durationMs)}
        step={100}
        suffix="ms"
        onChange={(durationMs) =>
          updateAnimation({ durationMs }, `anim-${clip.id}-duration`)
        }
      />
      <SliderField
        label="Animation speed"
        value={animation.speed}
        min={0.25}
        max={3}
        step={0.05}
        suffix="×"
        onChange={(speed) => updateAnimation({ speed }, `anim-${clip.id}-speed`)}
      />
      <SelectField
        label="Easing"
        value={animation.easing}
        options={EASING_OPTIONS}
        onChange={(easing: EasingId) => updateAnimation({ easing })}
      />
      {animation.preset === "custom-pan-zoom" ? (
        <div className="space-y-2 rounded border border-border/70 p-2">
          <p className="text-[10px] uppercase tracking-wide text-text-muted">
            Custom start → end
          </p>
          {(
            [
              ["startScale", "Start scale", 1, 400],
              ["endScale", "End scale", 1, 400],
              ["startX", "Start X", -100, 100],
              ["endX", "End X", -100, 100],
              ["startY", "Start Y", -100, 100],
              ["endY", "End Y", -100, 100],
            ] as const
          ).map(([key, label, min, max]) => (
            <SliderField
              key={key}
              label={label}
              value={animation.custom[key]}
              min={min}
              max={max}
              suffix={key.includes("Scale") ? "%" : "%"}
              onChange={(value) =>
                updateAnimation(
                  { custom: { ...animation.custom, [key]: value } },
                  `anim-${clip.id}-${key}`,
                )
              }
            />
          ))}
        </div>
      ) : animation.preset !== "none" ? (
        <p className="text-[10px] text-text-muted">
          Start ({bounds.start.x}%, {bounds.start.y}%, {bounds.start.scale}%) → End (
          {bounds.end.x}%, {bounds.end.y}%, {bounds.end.scale}%)
        </p>
      ) : null}
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={onPreview}>
          <Play className="h-3.5 w-3.5" aria-hidden /> Preview animation
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => onUpdateClip(resetAnimation(clip))}
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset animation
        </Button>
      </div>
    </div>
  );
}

function TransitionControlsSection({
  clip,
  previousClip,
  onUpdateClip,
  onPreviewTransition,
}: {
  clip: ImageClip;
  previousClip: ImageClip | null;
  onUpdateClip: (patch: Partial<ImageClip>, coalesceKey?: string) => void;
  onPreviewTransition: () => void;
}) {
  const maxDurationMs = Math.min(
    5000,
    clip.durationMs,
    previousClip ? previousClip.durationMs : clip.durationMs,
  );
  const clampedDuration = Math.min(clip.transition.durationMs, maxDurationMs);

  return (
    <div className="space-y-3 rounded-md border border-border p-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
        Transition in
      </p>
      <SelectField
        label="Transition type"
        value={clip.transition.type}
        options={TRANSITIONS}
        onChange={(type) =>
          onUpdateClip({
            transition: {
              type,
              durationMs:
                type === "none"
                  ? clip.transition.durationMs
                  : Math.min(Math.max(250, clip.transition.durationMs), maxDurationMs),
            },
          })
        }
      />
      <SliderField
        label="Transition duration"
        value={clampedDuration}
        min={0}
        max={Math.max(0, maxDurationMs)}
        step={50}
        suffix="ms"
        onChange={(durationMs) =>
          onUpdateClip(
            { transition: { ...clip.transition, durationMs } },
            `trans-${clip.id}-duration`,
          )
        }
      />
      {previousClip && previousClip.durationMs < clip.durationMs ? (
        <p className="text-[10px] text-text-muted">
          Max {maxDurationMs}ms (limited by previous clip duration).
        </p>
      ) : null}
      {clip.transition.type !== "none" ? (
        <Button size="sm" variant="outline" onClick={onPreviewTransition}>
          <Play className="h-3.5 w-3.5" aria-hidden /> Preview transition
        </Button>
      ) : null}
    </div>
  );
}

function ClipActions({ clip }: { clip: CompositionClip }) {
  const { composition, updateComposition, dispatch } = useCompositionEditor();
  const clipIndex =
    composition.tracks
      .find((track) => track.id === clip.trackId)
      ?.clips.filter((item) => item.startMs < clip.startMs).length ?? 0;
  const canSplit = clip.durationMs >= MIN_CLIP_DURATION_MS * 2;

  return (
    <div className="flex flex-wrap gap-1 border-t border-border pt-3">
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          const outcome = duplicateClip(composition, clip.id);
          if (outcome.clip) {
            updateComposition(() => outcome.composition);
            dispatch({
              type: "SELECT_CLIP",
              trackId: outcome.clip.trackId,
              clipId: outcome.clip.id,
            });
          }
        }}
      >
        <Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={!canSplit}
        title={canSplit ? "Split clip at midpoint" : "Clip is too short to split"}
        onClick={() => {
          const outcome = splitClip(
            composition,
            clip.id,
            clip.startMs + clip.durationMs / 2,
          );
          if (outcome.secondClipId) {
            updateComposition(() => outcome.composition);
          }
        }}
      >
        <Scissors className="h-3.5 w-3.5" aria-hidden /> Split
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          updateComposition((next) => nudgeClipOrder(next, clip.id, -1))
        }
      >
        <Minus className="h-3.5 w-3.5" aria-hidden /> Earlier
      </Button>
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          updateComposition((next) => nudgeClipOrder(next, clip.id, 1))
        }
      >
        <Plus className="h-3.5 w-3.5" aria-hidden /> Later
      </Button>
      <span className="px-1 text-[10px] text-text-muted">Order {clipIndex + 1}</span>
      <Button
        size="sm"
        variant="destructive"
        onClick={() => {
          updateComposition((next) => removeClip(next, clip.id));
          dispatch({ type: "CLEAR_CLIP_SELECTION" });
        }}
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
      </Button>
    </div>
  );
}

function previousImageClipFor(
  composition: ProjectComposition,
  clip: ImageClip,
): ImageClip | null {
  const images = imageClips(composition);
  const idx = images.findIndex((item) => item.id === clip.id);
  return idx > 0 ? (images[idx - 1] ?? null) : null;
}

function ImageInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition, dispatch, selectedClip } =
    useCompositionEditor();
  const clip = selectedClip?.type === "image" ? (selectedClip as ImageClip) : null;

  if (!clip) {
    return (
      <div className="space-y-3">
        {noSelection(
          "Select an image clip on the timeline to edit its transform, animation and transition.",
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={
            !findTrackByKind(composition, "image") ||
            project.mediaItems.every((item) => item.kind !== "image")
          }
          onClick={() => {
            const track = findTrackByKind(composition, "image");
            const media = project.mediaItems.find((item) => item.kind === "image");
            if (!track || !media) return;
            const outcome = addImageClip(composition, {
              mediaId: media.id,
              label: media.name,
              trackId: track.id,
            });
            updateComposition(() => outcome.composition);
            dispatch({
              type: "SELECT_CLIP",
              trackId: outcome.clip.trackId,
              clipId: outcome.clip.id,
            });
          }}
        >
          <ImagePlus className="h-3.5 w-3.5" aria-hidden /> Add first image
        </Button>
      </div>
    );
  }

  const update = (patch: Partial<ImageClip>, coalesceKey?: string) =>
    updateComposition(
      (next) => updateClip<ImageClip>(next, clip.id, patch),
      coalesceKey,
    );
  const updateTransform = (
    patch: Partial<CompositionTransform>,
    coalesceKey?: string,
  ) => update({ transform: { ...clip.transform, ...patch } }, coalesceKey);
  const previousClip = previousImageClipFor(composition, clip);

  return (
    <div className="space-y-4">
      <ReadonlyField label="Image clip" value={clip.label} />
      <SliderField
        label="Duration"
        value={clip.durationMs}
        min={250}
        max={30000}
        step={100}
        suffix="ms"
        onChange={(durationMs) =>
          updateComposition(
            (next) => resizeClip(next, clip.id, durationMs),
            `clip-${clip.id}-duration`,
          )
        }
      />
      <TransformControls
        transform={clip.transform}
        coalescePrefix={`clip-${clip.id}`}
        onChange={updateTransform}
      />
      <Button
        size="sm"
        variant="ghost"
        onClick={() => update({ transform: { ...DEFAULT_TRANSFORM } })}
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset transform
      </Button>

      <AnimationControlsSection
        clip={clip}
        onUpdateClip={update}
        onPreview={() => dispatch({ type: "PLAY", playheadMs: clip.startMs })}
      />

      <TransitionControlsSection
        clip={clip}
        previousClip={previousClip}
        onUpdateClip={update}
        onPreviewTransition={() =>
          dispatch({
            type: "PLAY",
            playheadMs: Math.max(0, clip.startMs - 400),
          })
        }
      />

      <ClipActions clip={clip} />
    </div>
  );
}

function TrimInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition, dispatch, selectedClip } =
    useCompositionEditor();
  if (!selectedClip || selectedClip.type === "video") {
    return <VideoTrimInspector project={project} />;
  }
  const totalDuration = Math.max(1000, timelineDurationMs(composition));

  return (
    <div className="space-y-4">
      <ReadonlyField label="Clip" value={selectedClip.label} />
      <ReadonlyField label="Starts at" value={formatTimecode(selectedClip.startMs)} />
      <SliderField
        label="Duration"
        value={selectedClip.durationMs}
        min={250}
        max={30000}
        step={100}
        suffix="ms"
        onChange={(durationMs) =>
          updateComposition(
            (next) => resizeClip(next, selectedClip.id, durationMs),
            `trim-${selectedClip.id}-duration`,
          )
        }
      />
      <SliderField
        label="Start position"
        value={selectedClip.startMs}
        min={0}
        max={totalDuration}
        step={100}
        suffix="ms"
        onChange={(startMs) =>
          updateComposition(
            (next) => updateClip(next, selectedClip.id, { startMs }),
            `trim-${selectedClip.id}-start`,
          )
        }
      />
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={selectedClip.durationMs < MIN_CLIP_DURATION_MS * 2}
          onClick={() => {
            const midpoint = selectedClip.startMs + selectedClip.durationMs / 2;
            const outcome = splitClip(composition, selectedClip.id, midpoint);
            if (outcome.secondClipId) {
              updateComposition(() => outcome.composition);
              dispatch({ type: "SET_PLAYHEAD", playheadMs: midpoint });
            }
          }}
        >
          <Scissors className="h-3.5 w-3.5" aria-hidden /> Split at midpoint
        </Button>
      </div>
      <ClipActions clip={selectedClip} />
    </div>
  );
}

function LogoInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition, dispatch, selectedClip } =
    useCompositionEditor();
  const selected =
    selectedClip?.type === "logo" ? (selectedClip as LogoClip) : null;
  const imageMedia = project.mediaItems.filter((item) => item.kind === "image");
  const logoTrack = findTrackByKind(composition, "logo");
  const existingLogos = logoTrack
    ? sortedClips(logoTrack).filter((clip): clip is LogoClip => clip.type === "logo")
    : [];
  const [sourceId, setSourceId] = useState<string>(imageMedia[0]?.id ?? "");

  const update = (patch: Partial<LogoClip>, coalesceKey?: string) => {
    if (!selected) return;
    updateComposition(
      (next) => updateClip<LogoClip>(next, selected.id, patch),
      coalesceKey,
    );
  };

  const addLogoForMedia = (mediaId: string, label: string) => {
    const track = findTrackByKind(composition, "logo");
    if (!track) return;
    const timelineTotal = timelineDurationMs(composition);
    const outcome = addLogoClip(composition, {
      mediaId,
      label,
      trackId: track.id,
      durationMs: timelineTotal > 0 ? timelineTotal : 5_000,
    });
    updateComposition(() => outcome.composition);
    dispatch({
      type: "SELECT_CLIP",
      trackId: outcome.clip.trackId,
      clipId: outcome.clip.id,
    });
  };

  const totalTimeline = Math.max(30_000, timelineDurationMs(composition));

  return (
    <div className="space-y-4">
      <InspectorField label="Logo source">
        <select
          value={selected?.mediaId ?? sourceId}
          onChange={(event) => {
            const value = event.target.value;
            setSourceId(value);
            if (selected) update({ mediaId: value });
          }}
          className="h-9 w-full rounded-md border border-input bg-surface-2 px-2 text-xs text-foreground"
          aria-label="Logo source"
        >
          <option value="">
            {imageMedia.length === 0 ? "Import an image first" : "Choose image"}
          </option>
          {imageMedia.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </InspectorField>

      <DirectImportButton
        project={project}
        accept=".jpg,.jpeg,.png,.webp,.gif,.bmp"
        label="Import logo image"
        onImported={(ref) => {
          setSourceId(ref.id);
          if (selected) {
            update({ mediaId: ref.id, label: ref.name });
          } else {
            addLogoForMedia(ref.id, ref.name);
          }
        }}
      />

      {!selected ? (
        <div className="space-y-3">
          <Button
            size="sm"
            disabled={!sourceId}
            onClick={() => {
              const media = project.mediaItems.find((item) => item.id === sourceId);
              if (media) addLogoForMedia(media.id, media.name);
            }}
          >
            <ImagePlus className="h-3.5 w-3.5" aria-hidden /> Add logo
          </Button>
          {existingLogos.length > 0 ? (
            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-wide text-text-muted">
                Logo layers
              </p>
              {existingLogos.map((logo) => (
                <Button
                  key={logo.id}
                  size="sm"
                  variant="outline"
                  className="w-full justify-start"
                  onClick={() =>
                    dispatch({
                      type: "SELECT_CLIP",
                      trackId: logo.trackId,
                      clipId: logo.id,
                    })
                  }
                >
                  {logo.label} ({formatTimecode(logo.durationMs)})
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      ) : (
        <>
          <p className="rounded-md border border-dashed border-border bg-surface-2 px-2 py-1.5 text-[11px] text-text-secondary">
            Drag the logo anywhere in the preview to position it.
          </p>
          <SelectField
            label="Position"
            value={
              selected.positionMode === "custom" ? LOGO_CUSTOM_POSITION : selected.alignment
            }
            options={LOGO_POSITION_OPTIONS}
            onChange={(value) => {
              if (value === LOGO_CUSTOM_POSITION) {
                update({ positionMode: "custom" });
              } else {
                update({
                  positionMode: "preset",
                  alignment: value as LogoAlignment,
                });
              }
            }}
          />
          {selected.positionMode === "custom" ? (
            <>
              <SliderField
                label="Position X"
                value={selected.transform.x}
                min={-50}
                max={50}
                step={0.5}
                suffix="%"
                onChange={(x) =>
                  update(
                    { transform: { ...selected.transform, x } },
                    `logo-${selected.id}-x`,
                  )
                }
              />
              <SliderField
                label="Position Y"
                value={selected.transform.y}
                min={-50}
                max={50}
                step={0.5}
                suffix="%"
                onChange={(y) =>
                  update(
                    { transform: { ...selected.transform, y } },
                    `logo-${selected.id}-y`,
                  )
                }
              />
            </>
          ) : (
            <SliderField
              label="Margin"
              value={selected.margin}
              min={0}
              max={20}
              suffix="%"
              onChange={(margin) => update({ margin }, `logo-${selected.id}-margin`)}
            />
          )}
          <SliderField
            label="Size"
            value={selected.transform.scale}
            min={1}
            max={100}
            suffix="%"
            onChange={(scale) =>
              update(
                { transform: { ...selected.transform, scale } },
                `logo-${selected.id}-scale`,
              )
            }
          />
          <SliderField
            label="Opacity"
            value={selected.transform.opacity}
            min={0}
            max={100}
            suffix="%"
            onChange={(opacity) =>
              update(
                { transform: { ...selected.transform, opacity } },
                `logo-${selected.id}-opacity`,
              )
            }
          />
          <SliderField
            label="Rotation"
            value={selected.transform.rotation}
            min={-180}
            max={180}
            suffix="°"
            onChange={(rotation) =>
              update(
                { transform: { ...selected.transform, rotation } },
                `logo-${selected.id}-rotation`,
              )
            }
          />
          <SliderField
            label="Start position"
            value={selected.startMs}
            min={0}
            max={totalTimeline}
            step={100}
            suffix="ms"
            onChange={(startMs) =>
              update({ startMs }, `logo-${selected.id}-start`)
            }
          />
          <SliderField
            label="Display duration"
            value={selected.durationMs}
            min={250}
            max={totalTimeline}
            step={100}
            suffix="ms"
            onChange={(durationMs) =>
              updateComposition(
                (next) => resizeClip(next, selected.id, durationMs),
                `logo-${selected.id}-duration`,
              )
            }
          />
          <div className="flex items-center justify-between">
            <span className="text-xs text-text-secondary">
              Apply to all image scenes
            </span>
            <Switch
              checked={selected.applyToAllScenes}
              onCheckedChange={(applyToAllScenes) =>
                update({ applyToAllScenes })
              }
              aria-label="Apply logo to all image scenes"
            />
          </div>
          {!selected.applyToAllScenes ? (
            <div className="space-y-1">
              <p className="text-[10px] uppercase tracking-wide text-text-muted">
                Scenes
              </p>
              {imageClips(composition).map((scene) => {
                const checked = selected.sceneClipIds.includes(scene.id);
                return (
                  <label
                    key={scene.id}
                    className="flex items-center gap-2 text-xs text-text-secondary"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(event) =>
                        update({
                          sceneClipIds: event.target.checked
                            ? [...selected.sceneClipIds, scene.id]
                            : selected.sceneClipIds.filter((id) => id !== scene.id),
                        })
                      }
                    />
                    {scene.label}
                  </label>
                );
              })}
            </div>
          ) : null}
          <ClipActions clip={selected} />
        </>
      )}
      <p className="text-[10px] leading-relaxed text-text-muted">
        Watermark-specific controls arrive in Phase 6; logos remain editable in
        this same editor.
      </p>
    </div>
  );
}

function TextInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition, dispatch, selectedClip, playheadMs } =
    useCompositionEditor();
  const selectedText =
    selectedClip?.type === "text" ? (selectedClip as TextClip) : null;
  const selectedShape =
    selectedClip?.type === "shape" ? (selectedClip as ShapeClip) : null;
  const textTrack = findTrackByKind(composition, "text");
  const shapeTrack = findTrackByKind(composition, "shape");
  const totalTimeline = Math.max(30_000, timelineDurationMs(composition));

  const addText = () => {
    if (!textTrack) return;
    const outcome = addTextClip(composition, { trackId: textTrack.id });
    updateComposition(() => outcome.composition);
    dispatch({
      type: "SELECT_CLIP",
      trackId: outcome.clip.trackId,
      clipId: outcome.clip.id,
    });
  };
  const addShape = (shape: ShapeKind) => {
    if (!shapeTrack) return;
    // Show the new shape right away: start at the playhead and stay until the
    // end of the timeline (trim it afterwards on the timeline).
    const timelineEnd = timelineDurationMs(composition);
    const startMs = playheadMs < timelineEnd ? playheadMs : 0;
    const sameKind = shapeTrack.clips.filter(
      (clip) => clip.type === "shape" && (clip as ShapeClip).shape === shape,
    ).length;
    const outcome = addShapeClip(composition, {
      trackId: shapeTrack.id,
      shape,
      label: `${shape === "circle" ? "Circle" : "Rectangle"} ${sameKind + 1}`,
      startMs,
      durationMs: timelineEnd > startMs ? timelineEnd - startMs : undefined,
    });
    // Step each new shape diagonally so it never lands exactly on top of another.
    const nudge = (shapeTrack.clips.length % 6) * 6;
    const placed = updateClip<ShapeClip>(outcome.composition, outcome.clip.id, {
      transform: { ...outcome.clip.transform, x: nudge, y: nudge },
    });
    updateComposition(() => placed);
    dispatch({
      type: "SELECT_CLIP",
      trackId: outcome.clip.trackId,
      clipId: outcome.clip.id,
    });
  };

  const overlayItems = [
    ...(textTrack ? sortedClips(textTrack) : []),
    ...(shapeTrack ? sortedClips(shapeTrack) : []),
  ].filter((clip): clip is TextClip | ShapeClip => clip.type === "text" || clip.type === "shape");

  // Every text and shape layer, always visible, so any of them can be picked,
  // duplicated or removed without hunting on the timeline.
  const layersList =
    overlayItems.length > 0 ? (
      <div className="space-y-1.5 rounded-md border border-border p-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          Text &amp; shape layers ({overlayItems.length})
        </p>
        <ul className="space-y-1" aria-label="Text and shape layers">
          {overlayItems.map((item) => {
            const active = selectedClip?.id === item.id;
            return (
              <li
                key={item.id}
                className={
                  "flex items-center gap-1 rounded border px-1.5 py-1 text-xs " +
                  (active ? "border-primary bg-primary/10" : "border-border/70 bg-surface-2")
                }
              >
                <button
                  type="button"
                  aria-pressed={active}
                  aria-label={`Select ${item.label}`}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  onClick={() => {
                    dispatch({ type: "SELECT_CLIP", trackId: item.trackId, clipId: item.id });
                  }}
                >
                  {item.type === "shape" ? (
                    <span
                      aria-hidden
                      className={
                        "h-4 w-4 shrink-0 border " +
                        (item.shape === "circle" ? "rounded-full" : "rounded-[2px]")
                      }
                      style={{
                        backgroundColor: item.fill ?? "transparent",
                        borderColor: item.stroke,
                      }}
                    />
                  ) : (
                    <Type className="h-4 w-4 shrink-0 text-text-muted" aria-hidden />
                  )}
                  <span className="truncate font-medium">{item.label}</span>
                  <span className="ml-auto shrink-0 font-mono text-[10px] text-text-muted">
                    {formatTimecode(item.startMs)}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Duplicate ${item.label}`}
                  title="Duplicate"
                  className="rounded p-1 text-text-muted hover:text-foreground"
                  onClick={() => {
                    const outcome = duplicateClip(composition, item.id);
                    if (outcome.clip) {
                      updateComposition(() => outcome.composition);
                      dispatch({
                        type: "SELECT_CLIP",
                        trackId: outcome.clip.trackId,
                        clipId: outcome.clip.id,
                      });
                    }
                  }}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.label}`}
                  title="Delete"
                  className="rounded p-1 text-text-muted hover:text-destructive"
                  onClick={() => {
                    updateComposition((next) => removeClip(next, item.id));
                    if (active) {
                      dispatch({ type: "CLEAR_CLIP_SELECTION" });
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    ) : null;

  // Always available so another shape can be added without deselecting first.
  const addButtons = (
    <div className="flex flex-wrap gap-1">
      <Button size="sm" onClick={addText}>
        <Plus className="h-3.5 w-3.5" aria-hidden /> Add text
      </Button>
      <Button size="sm" variant="outline" onClick={() => addShape("rectangle")}>
        <Plus className="h-3.5 w-3.5" aria-hidden /> Rectangle
      </Button>
      <Button size="sm" variant="outline" onClick={() => addShape("circle")}>
        <Plus className="h-3.5 w-3.5" aria-hidden /> Circle
      </Button>
    </div>
  );

  if (selectedText) {
    const update = (patch: Partial<TextClip>, coalesceKey?: string) =>
      updateComposition(
        (next) => updateClip<TextClip>(next, selectedText.id, patch),
        coalesceKey,
      );
    return (
      <div className="space-y-4">
        {addButtons}
        {layersList}
        <InspectorField label="Text">
          <Textarea
            value={selectedText.text}
            onChange={(event) =>
              update({
                text: event.target.value,
                label: event.target.value.slice(0, 24) || "Text",
              })
            }
            aria-label="Text content"
            rows={3}
          />
        </InspectorField>
        <SelectField
          label="Font family"
          value={selectedText.fontFamily}
          options={FONT_FAMILIES.map((family) => ({
            value: family,
            label: family,
          }))}
          onChange={(fontFamily) => update({ fontFamily })}
        />
        <SliderField
          label="Font size"
          value={selectedText.fontSize}
          min={8}
          max={240}
          suffix="px"
          onChange={(fontSize) =>
            update({ fontSize }, `text-${selectedText.id}-fontSize`)
          }
        />
        <SelectField
          label="Font weight"
          value={selectedText.fontWeight}
          options={FONT_WEIGHTS}
          onChange={(fontWeight) => update({ fontWeight })}
        />
        <div className="space-y-1.5">
          <span className="text-xs font-medium uppercase tracking-wide text-text-secondary">
            Alignment
          </span>
          <div className="flex gap-1" role="group" aria-label="Text alignment">
            {TEXT_ALIGNMENTS.map(({ value, icon: Icon, label }) => (
              <Button
                key={value}
                type="button"
                size="icon"
                variant={selectedText.align === value ? "default" : "outline"}
                aria-label={label}
                aria-pressed={selectedText.align === value}
                onClick={() => update({ align: value })}
              >
                <Icon className="h-4 w-4" aria-hidden />
              </Button>
            ))}
          </div>
        </div>
        <InspectorField label="Color" htmlFor="text-color">
          <input
            id="text-color"
            type="color"
            value={selectedText.color}
            onChange={(event) => update({ color: event.target.value })}
            className="h-9 w-full cursor-pointer rounded-md border border-input bg-surface-2"
            aria-label="Text color"
          />
        </InspectorField>
        <TransformControls
          transform={selectedText.transform}
          coalescePrefix={`text-${selectedText.id}`}
          onChange={(patch, key) =>
            update({ transform: { ...selectedText.transform, ...patch } }, key)
          }
        />
        <SliderField
          label="Start position"
          value={selectedText.startMs}
          min={0}
          max={totalTimeline}
          step={100}
          suffix="ms"
          onChange={(startMs) =>
            update({ startMs }, `text-${selectedText.id}-start`)
          }
        />
        <SliderField
          label="Display duration"
          value={selectedText.durationMs}
          min={250}
          max={totalTimeline}
          step={100}
          suffix="ms"
          onChange={(durationMs) =>
            updateComposition(
              (next) => resizeClip(next, selectedText.id, durationMs),
              `text-${selectedText.id}-duration`,
            )
          }
        />
        <ClipActions clip={selectedText} />
      </div>
    );
  }

  if (selectedShape) {
    const update = (patch: Partial<ShapeClip>, coalesceKey?: string) =>
      updateComposition(
        (next) => updateClip<ShapeClip>(next, selectedShape.id, patch),
        coalesceKey,
      );
    return (
      <div className="space-y-4">
        {addButtons}
        {layersList}
        <SelectField
          label="Shape"
          value={selectedShape.shape}
          options={[
            { value: "rectangle", label: "Rectangle" },
            { value: "circle", label: "Circle" },
          ]}
          onChange={(shape) => update({ shape })}
        />
        <p className="rounded-md border border-dashed border-border bg-surface-2 px-2 py-1.5 text-[11px] text-text-secondary">
          Drag the shape in the preview to move it. Drag its corner handle to resize.
        </p>
        <ColorField
          label="Fill color"
          value={selectedShape.fill}
          swatches={SHAPE_COLOR_SWATCHES}
          allowNone
          noneLabel="No fill"
          onChange={(fill) =>
            // Without a fill or a border the shape would be invisible, so
            // turning the fill off guarantees a visible outline.
            update(
              fill === null && selectedShape.strokeWidth === 0
                ? { fill, strokeWidth: 4 }
                : { fill },
              fill === null ? undefined : `shape-${selectedShape.id}-fill`,
            )
          }
        />
        <ColorField
          label="Border color"
          value={selectedShape.stroke}
          swatches={SHAPE_COLOR_SWATCHES}
          onChange={(stroke) => {
            if (stroke === null) return;
            update(
              selectedShape.strokeWidth === 0 && selectedShape.fill === null
                ? { stroke, strokeWidth: 4 }
                : { stroke },
              `shape-${selectedShape.id}-stroke-color`,
            );
          }}
        />
        <SliderField
          label="Border width"
          value={selectedShape.strokeWidth}
          min={selectedShape.fill === null ? 1 : 0}
          max={24}
          suffix="px"
          onChange={(strokeWidth) =>
            update({ strokeWidth }, `shape-${selectedShape.id}-stroke`)
          }
        />
        <TransformControls
          transform={selectedShape.transform}
          coalescePrefix={`shape-${selectedShape.id}`}
          onChange={(patch, key) =>
            update({ transform: { ...selectedShape.transform, ...patch } }, key)
          }
        />
        <SliderField
          label="Start position"
          value={selectedShape.startMs}
          min={0}
          max={totalTimeline}
          step={100}
          suffix="ms"
          onChange={(startMs) =>
            update({ startMs }, `shape-${selectedShape.id}-start`)
          }
        />
        <SliderField
          label="Display duration"
          value={selectedShape.durationMs}
          min={250}
          max={totalTimeline}
          step={100}
          suffix="ms"
          onChange={(durationMs) =>
            updateComposition(
              (next) => resizeClip(next, selectedShape.id, durationMs),
              `shape-${selectedShape.id}-duration`,
            )
          }
        />
        <ClipActions clip={selectedShape} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {noSelection("Add a text layer or shape, then select it on the timeline to edit.")}
      {addButtons}
      {layersList}
      <MediaChoice
        project={project}
        kind="image"
        value={null}
        onChange={() => undefined}
        label="Images available for overlays"
      />
    </div>
  );
}

function AudioInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition, dispatch, selectedClip } =
    useCompositionEditor();
  const audioMedia = project.mediaItems.filter((item) => item.kind === "audio");
  const selected =
    selectedClip?.type === "audio" ? (selectedClip as AudioClip) : null;
  const audioTrack = findTrackByKind(composition, "audio");
  const existingAudio = audioTrack
    ? sortedClips(audioTrack).filter((clip): clip is AudioClip => clip.type === "audio")
    : [];
  const [sourceId, setSourceId] = useState(audioMedia[0]?.id ?? "");

  const addAudioForMedia = (media: MediaReference) => {
    const track = findTrackByKind(composition, "audio");
    if (!track) return;
    const outcome = addAudioClip(composition, {
      mediaId: media.id,
      label: media.name,
      trackId: track.id,
      sourceDurationMs: media.metadata.durationMs,
    });
    updateComposition(() => outcome.composition);
    dispatch({
      type: "SELECT_CLIP",
      trackId: outcome.clip.trackId,
      clipId: outcome.clip.id,
    });
  };

  if (!selected) {
    return (
      <div className="space-y-3">
        {noSelection("Import audio in the media library, then add it to the timeline.")}
        <MediaChoice
          project={project}
          kind="audio"
          value={sourceId || null}
          onChange={(id) => setSourceId(id ?? "")}
          label="Background audio"
        />
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            disabled={!sourceId}
            onClick={() => {
              const media = project.mediaItems.find((item) => item.id === sourceId);
              if (media) addAudioForMedia(media);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden /> Add audio to timeline
          </Button>
          <DirectImportButton
            project={project}
            accept=".mp3,.wav,.aac,.m4a,.ogg,.flac"
            label="Import audio"
            onImported={(ref) => {
              setSourceId(ref.id);
              addAudioForMedia(ref);
            }}
          />
        </div>
        {existingAudio.length > 0 ? (
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">
              Audio clips
            </p>
            {existingAudio.map((clip) => (
              <Button
                key={clip.id}
                size="sm"
                variant="outline"
                className="w-full justify-start"
                onClick={() =>
                  dispatch({
                    type: "SELECT_CLIP",
                    trackId: clip.trackId,
                    clipId: clip.id,
                  })
                }
              >
                {clip.label} ({formatTimecode(clip.durationMs)})
              </Button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  const update = (patch: Partial<AudioClip>, coalesceKey?: string) =>
    updateComposition(
      (next) => updateClip<AudioClip>(next, selected.id, patch),
      coalesceKey,
    );
  const maxAvailableDuration =
    selected.sourceDurationMs !== null
      ? Math.max(MIN_CLIP_DURATION_MS, selected.sourceDurationMs - selected.trimStartMs)
      : Math.max(30_000, timelineDurationMs(composition));
  const totalTimeline = Math.max(1000, timelineDurationMs(composition));

  return (
    <div className="space-y-4">
      <ReadonlyField label="Audio clip" value={selected.label} />
      <ReadonlyField
        label="Source trim range"
        value={`${formatTimecode(selected.trimStartMs)} – ${formatTimecode(selected.trimStartMs + selected.durationMs)}`}
      />
      <SliderField
        label="Volume"
        value={selected.volume}
        min={0}
        max={200}
        suffix="%"
        onChange={(volume) => update({ volume }, `audio-${selected.id}-volume`)}
      />
      <SliderField
        label="Fade in"
        value={selected.fadeInMs}
        min={0}
        max={Math.min(5000, selected.durationMs)}
        step={50}
        suffix="ms"
        onChange={(fadeInMs) => update({ fadeInMs }, `audio-${selected.id}-fadeIn`)}
      />
      <SliderField
        label="Fade out"
        value={selected.fadeOutMs}
        min={0}
        max={Math.min(5000, selected.durationMs)}
        step={50}
        suffix="ms"
        onChange={(fadeOutMs) => update({ fadeOutMs }, `audio-${selected.id}-fadeOut`)}
      />
      <SliderField
        label="Start position"
        value={selected.startMs}
        min={0}
        max={totalTimeline}
        step={50}
        suffix="ms"
        onChange={(startMs) => update({ startMs }, `audio-${selected.id}-start`)}
      />
      <SliderField
        label="Trim start"
        value={selected.trimStartMs}
        min={0}
        max={Math.max(0, (selected.sourceDurationMs ?? selected.durationMs) - MIN_CLIP_DURATION_MS)}
        step={50}
        suffix="ms"
        onChange={(trimStartMs) =>
          update({ trimStartMs }, `audio-${selected.id}-trimStart`)
        }
      />
      <SliderField
        label="Duration"
        value={selected.durationMs}
        min={250}
        max={maxAvailableDuration}
        step={50}
        suffix="ms"
        onChange={(durationMs) =>
          updateComposition(
            (next) => resizeClip(next, selected.id, durationMs),
            `audio-${selected.id}-duration`,
          )
        }
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => dispatch({ type: "PLAY", playheadMs: selected.startMs })}
      >
        <Play className="h-3.5 w-3.5" aria-hidden /> Preview audio
      </Button>
      <ClipActions clip={selected} />
    </div>
  );
}

function BackgroundInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition } = useCompositionEditor();
  const background = composition.background;
  const update = (patch: Partial<typeof background>, coalesceKey?: string) =>
    updateComposition(
      (next) => ({
        ...next,
        background: { ...next.background, ...patch },
      }),
      coalesceKey,
    );

  return (
    <div className="space-y-4">
      <SelectField
        label="Background type"
        value={background.type}
        options={[
          { value: "solid", label: "Solid color" },
          { value: "image", label: "Background image" },
          { value: "video", label: "Background video" },
        ]}
        onChange={(type) =>
          update({ type, mediaId: type === "solid" ? null : background.mediaId })
        }
      />
      {background.type === "solid" ? (
        <InspectorField label="Color" htmlFor="background-color">
          <input
            id="background-color"
            type="color"
            value={background.color}
            onChange={(event) => update({ color: event.target.value })}
            className="h-9 w-full cursor-pointer rounded-md border border-input bg-surface-2"
            aria-label="Background color"
          />
        </InspectorField>
      ) : (
        <div className="space-y-2">
          <MediaChoice
            project={project}
            kind={background.type === "video" ? "video" : "image"}
            value={background.mediaId}
            onChange={(mediaId) => update({ mediaId })}
            label={background.type === "video" ? "Background video" : "Background image"}
          />
          <DirectImportButton
            project={project}
            accept={
              background.type === "video"
                ? ".mp4,.mov,.webm,.mkv,.avi,.m4v"
                : ".jpg,.jpeg,.png,.webp,.gif,.bmp"
            }
            label={
              background.type === "video"
                ? "Import background video"
                : "Import background image"
            }
            onImported={(ref) => update({ mediaId: ref.id })}
          />
        </div>
      )}
      <SelectField
        label="Fit mode"
        value={background.fit}
        options={FIT_MODES}
        onChange={(fit) => update({ fit })}
      />
      <SliderField
        label="Scale"
        value={background.scale}
        min={10}
        max={300}
        suffix="%"
        onChange={(scale) => update({ scale }, "bg-scale")}
      />
      <SliderField
        label="Position X"
        value={background.x}
        min={-100}
        max={100}
        suffix="%"
        onChange={(x) => update({ x }, "bg-x")}
      />
      <SliderField
        label="Position Y"
        value={background.y}
        min={-100}
        max={100}
        suffix="%"
        onChange={(y) => update({ y }, "bg-y")}
      />
      <SliderField
        label="Opacity"
        value={background.opacity}
        min={0}
        max={100}
        suffix="%"
        onChange={(opacity) => update({ opacity }, "bg-opacity")}
      />
      <SliderField
        label="Blur"
        value={background.blur}
        min={0}
        max={80}
        suffix="px"
        onChange={(blur) => update({ blur }, "bg-blur")}
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() =>
          updateComposition((next) => ({
            ...next,
            background: { ...DEFAULT_BACKGROUND },
          }))
        }
      >
        <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset background
      </Button>
    </div>
  );
}

function EffectsInspector() {
  const { composition, updateComposition, selectedClip, dispatch } =
    useCompositionEditor();
  const clip = selectedClip?.type === "image" ? (selectedClip as ImageClip) : null;
  if (!clip) {
    return (
      <div className="space-y-3">
        {noSelection("Select an image clip to edit its animation and transition.")}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const track = findTrackByKind(composition, "image");
            if (!track || track.clips.length === 0) return;
            const first = track.clips[0];
            if (first)
              dispatch({
                type: "SELECT_CLIP",
                trackId: track.id,
                clipId: first.id,
              });
          }}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden /> Select first image
        </Button>
      </div>
    );
  }
  const update = (patch: Partial<ImageClip>, coalesceKey?: string) =>
    updateComposition(
      (next) => updateClip<ImageClip>(next, clip.id, patch),
      coalesceKey,
    );
  const previousClip = previousImageClipFor(composition, clip);

  return (
    <div className="space-y-4">
      <ReadonlyField label="Animating" value={clip.label} />
      <AnimationControlsSection
        clip={clip}
        onUpdateClip={update}
        onPreview={() => dispatch({ type: "PLAY", playheadMs: clip.startMs })}
      />
      <TransitionControlsSection
        clip={clip}
        previousClip={previousClip}
        onUpdateClip={update}
        onPreviewTransition={() =>
          dispatch({
            type: "PLAY",
            playheadMs: Math.max(0, clip.startMs - 400),
          })
        }
      />
      <p className="text-[10px] text-text-muted">
        Animation values are evaluated from the composition at the current time.
        Preview and export share this model.
      </p>
    </div>
  );
}

function ExportInspector({ project }: { project: StudioProject }) {
  const { composition, updateComposition } = useCompositionEditor();
  const exportSettings = composition.exportSettings;
  const validation = validateComposition(composition, project.mediaItems);
  const update = (patch: Partial<typeof exportSettings>) =>
    updateComposition((next) => ({
      ...next,
      exportSettings: { ...next.exportSettings, ...patch },
    }));

  return (
    <div className="space-y-4">
      <SelectField
        label="Format"
        value={exportSettings.format}
        options={[
          { value: "mp4", label: "MP4" },
          { value: "mov", label: "MOV" },
          { value: "webm", label: "WebM" },
        ]}
        onChange={(format) => update({ format })}
      />
      <SelectField
        label="Resolution"
        value={exportSettings.resolution}
        options={[
          { value: "720p", label: "720p" },
          { value: "1080p", label: "1080p" },
          { value: "1440p", label: "1440p" },
          { value: "4k", label: "4K" },
        ]}
        onChange={(resolution) => update({ resolution })}
      />
      <SelectField
        label="Aspect ratio"
        value={exportSettings.aspectRatio}
        options={ASPECT_RATIO_CHOICES}
        onChange={(aspectRatio) => update({ aspectRatio })}
      />
      <SelectField
        label="Frame rate"
        value={String(exportSettings.frameRate)}
        options={[24, 25, 30, 50, 60].map((rate) => ({
          value: String(rate),
          label: `${rate} fps`,
        }))}
        onChange={(value) =>
          update({ frameRate: Number(value) as 24 | 25 | 30 | 50 | 60 })
        }
      />
      <SelectField
        label="Quality"
        value={exportSettings.quality}
        options={[
          { value: "low", label: "Low" },
          { value: "medium", label: "Medium" },
          { value: "high", label: "High" },
          { value: "custom", label: "Custom bitrate" },
        ]}
        onChange={(quality) => update({ quality })}
      />
      {exportSettings.quality === "custom" ? (
        <InspectorField label="Bitrate (kbps)">
          <Input
            type="number"
            min={100}
            value={exportSettings.bitrateKbps ?? 6000}
            onChange={(event) => update({ bitrateKbps: Number(event.target.value) })}
            aria-label="Custom bitrate"
          />
        </InspectorField>
      ) : null}
      <div className="rounded-md border border-border bg-surface-2 p-2 text-[11px]">
        <p className="font-medium text-text-secondary">Validation</p>
        {validation.errors.length === 0 ? (
          <p className="mt-1 text-success">Project looks ready to render.</p>
        ) : (
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-error">
            {validation.errors.slice(0, 5).map((error) => (
              <li key={`${error.code}-${error.clipId ?? ""}`}>{error.message}</li>
            ))}
          </ul>
        )}
        {validation.warnings.slice(0, 3).map((warning) => (
          <p key={warning.code} className="mt-1 text-warning">
            {warning.message}
          </p>
        ))}
      </div>
      <p className="text-[10px] leading-relaxed text-text-muted">
        Use the Export button in the toolbar. Rendering requires the Tauri
        desktop runtime with FFmpeg installed; this browser build validates the
        project but does not fake an export.
      </p>
    </div>
  );
}

function ToolInspectorContent({ project }: { project: StudioProject }) {
  const { state } = useEditor();
  switch (state.tool) {
    case "media":
      return (
        <div className="space-y-3">
          <ReadonlyField
            label="Imported media"
            value={`${project.mediaItems.length} reference${project.mediaItems.length === 1 ? "" : "s"}`}
          />
          <p className="rounded-md border border-border bg-surface-2 p-2 text-[11px] text-text-muted">
            Select images and use “Add to timeline”. Relink unavailable files
            without losing timeline references.
          </p>
        </div>
      );
    case "image":
      return <ImageInspector project={project} />;
    case "trim":
      return <TrimInspector project={project} />;
    case "branding":
      return <LogoInspector project={project} />;
    case "watermark":
      return <WatermarkInspector project={project} />;
    case "text":
      return <TextInspector project={project} />;
    case "audio":
      return <AudioInspector project={project} />;
    case "background":
      return <BackgroundInspector project={project} />;
    case "effects":
      return <EffectsInspector />;
    case "export":
      return <ExportInspector project={project} />;
    default:
      return null;
  }
}

export function PropertiesPanel({
  project,
  resolution,
}: {
  project: StudioProject;
  resolution: { width: number; height: number };
}) {
  const { state } = useEditor();
  const [collapsed, setCollapsed] = useState(false);
  const tool = getToolDefinition(state.tool);

  return (
    <aside
      aria-label="Properties inspector"
      className={
        collapsed
          ? "flex w-10 shrink-0 flex-col border-l border-border bg-sidebar"
          : "flex w-[var(--inspector-width)] shrink-0 flex-col border-l border-border bg-sidebar"
      }
    >
      <div className="flex h-10 items-center justify-between border-b border-border px-2">
        {!collapsed ? (
          <span className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-text-muted">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
            {tool.label}
          </span>
        ) : null}
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          onClick={() => setCollapsed((value) => !value)}
          aria-label={collapsed ? "Expand inspector" : "Collapse inspector"}
          aria-expanded={!collapsed}
        >
          {collapsed ? (
            <ChevronLeft className="h-4 w-4" aria-hidden />
          ) : (
            <ChevronRight className="h-4 w-4" aria-hidden />
          )}
        </Button>
      </div>
      {!collapsed ? (
        <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
          <div className="mb-3 flex items-center justify-between text-[10px] text-text-muted">
            <span>Canvas</span>
            <span className="font-mono">
              {resolution.width} × {resolution.height}
            </span>
          </div>
          <ToolInspectorContent project={project} />
          <p className="mt-4 border-t border-border pt-2 text-[10px] leading-relaxed text-text-muted">
            Shortcuts: Del / Backspace removes the selected clip · Esc clears selection ·
            Ctrl/Cmd+Z undoes
          </p>
        </div>
      ) : null}
    </aside>
  );
}
