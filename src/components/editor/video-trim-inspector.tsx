"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  Video,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useProjects } from "@/features/projects/projects-provider";
import type { StudioProject } from "@/features/projects/types";
import {
  resetVideoTrim,
  setVideoPlaybackSpeed,
  splitVideoClip,
  trimVideoEnd,
  trimVideoStart,
} from "@/features/trimming";
import { useEditor } from "@/features/video-editor/editor-store";
import { usePlatform } from "@/hooks/use-platform";
import { useWorkspace } from "@/hooks/use-workspace";
import {
  MIN_CLIP_DURATION_MS,
  resolveTargetTrack,
  tracksOfKind,
} from "@/lib/composition/defaults";
import {
  formatPreciseTimecode,
  parseTimecodeInput,
  stepFrameMs,
  timelineToSourceMs,
} from "@/lib/composition/time";
import {
  addVideoClip,
  duplicateClip,
  endOfClip,
  nudgeClipOrder,
  removeClip,
  sortedClips,
  updateClip,
} from "@/lib/composition/timeline";
import { importProjectMediaFiles } from "@/lib/media/project-media-import";
import type { CompositionTransform, FitMode, VideoClip } from "@/types/composition";

import {
  InspectorField,
  ReadonlyField,
  SelectField,
  SliderField,
} from "./inspector-controls";
import { VideoTrimBar } from "./video-trim-bar";

const FIT_MODES: readonly { value: FitMode; label: string }[] = [
  { value: "cover", label: "Cover" },
  { value: "contain", label: "Contain" },
  { value: "blur", label: "Blur background" },
];

export function VideoTrimInspector({ project }: { project: StudioProject }) {
  const { service } = usePlatform();
  const { workspace } = useWorkspace();
  const { saveProject } = useProjects();
  const { state, updateComposition, dispatch, selectedClip } = useEditor();
  const composition = state.composition;
  const fps = composition.settings.frameRate;

  const videoTracks = tracksOfKind(composition, "video");
  const videos = videoTracks.flatMap((track) =>
    sortedClips(track).filter((clip): clip is VideoClip => clip.type === "video"),
  );
  const videoTrack = resolveTargetTrack(
    composition,
    "video",
    state.selectedTrackId,
  );
  const clip = selectedClip?.type === "video" ? (selectedClip as VideoClip) : null;

  const [inInput, setInInput] = useState("");
  const [outInput, setOutInput] = useState("");
  const [trimError, setTrimError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    if (!clip) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs draft inputs when trim bounds change externally
    setInInput(formatPreciseTimecode(clip.sourceInMs));
    setOutInput(formatPreciseTimecode(clip.sourceOutMs));
    setTrimError(null);
  }, [clip?.id, clip?.sourceInMs, clip?.sourceOutMs]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleImportVideo = async (files: File[]) => {
    const file = files[0];
    if (!file || !service || !workspace || !videoTrack) return;
    setImporting(true);
    setTrimError(null);
    try {
      const outcome = await importProjectMediaFiles({
        files: [file],
        service,
        workspaceRoot: workspace.rootPath,
        project,
        composition,
        saveProject,
      });
      const ref =
        outcome.imported[0]?.reference ??
        project.mediaItems.find((item) => item.id === outcome.skipped[0]?.duplicateOf);
      if (ref && ref.kind === "video") {
        const added = addVideoClip(composition, {
          mediaId: ref.id,
          label: ref.name,
          trackId: videoTrack.id,
          sourceDurationMs: ref.metadata.durationMs,
        });
        updateComposition(() => added.composition);
        dispatch({
          type: "SELECT_CLIP",
          trackId: added.clip.trackId,
          clipId: added.clip.id,
        });
      } else if (outcome.failed[0]) {
        setTrimError(outcome.failed[0].message);
      }
    } catch (cause) {
      setTrimError(cause instanceof Error ? cause.message : "Video import failed.");
    } finally {
      setImporting(false);
    }
  };

  if (!clip) {
    const importedVideos = project.mediaItems.filter((item) => item.kind === "video");
    return (
      <div className="space-y-3">
        <p className="rounded-md border border-dashed border-border p-3 text-xs text-text-muted">
          Select a video clip on the timeline to trim start/end, split, or edit sections.
        </p>
        {importedVideos.length > 0 && videoTrack ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              const first = importedVideos[0]!;
              const outcome = addVideoClip(composition, {
                mediaId: first.id,
                label: first.name,
                trackId: videoTrack.id,
                sourceDurationMs: first.metadata.durationMs,
              });
              updateComposition(() => outcome.composition);
              dispatch({
                type: "SELECT_CLIP",
                trackId: outcome.clip.trackId,
                clipId: outcome.clip.id,
              });
            }}
          >
            <Video className="h-3.5 w-3.5" aria-hidden /> Add first video
          </Button>
        ) : null}
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-input bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-accent">
          <Video className="h-3.5 w-3.5" aria-hidden />
          {importing ? "Importing…" : "Import video"}
          <input
            type="file"
            accept=".mp4,.mov,.webm,.mkv,.avi,.m4v"
            className="hidden"
            aria-label="Import video file"
            disabled={importing}
            onChange={(event) => void handleImportVideo(Array.from(event.target.files ?? []))}
          />
        </label>
        {videos.length > 0 ? (
          <div className="space-y-1">
            <p className="text-[10px] uppercase tracking-wide text-text-muted">
              Video clips
            </p>
            {videos.map((item) => (
              <Button
                key={item.id}
                size="sm"
                variant="outline"
                className="w-full justify-start"
                onClick={() =>
                  dispatch({
                    type: "SELECT_CLIP",
                    trackId: item.trackId,
                    clipId: item.id,
                  })
                }
              >
                {item.label} ({formatPreciseTimecode(item.durationMs)})
              </Button>
            ))}
          </div>
        ) : null}
        {trimError ? (
          <p role="alert" className="text-[11px] text-error">
            {trimError}
          </p>
        ) : null}
      </div>
    );
  }

  const mediaRef = project.mediaItems.find((item) => item.id === clip.mediaId) ?? null;
  const maxSource = clip.sourceDurationMs ?? Math.max(clip.sourceOutMs, 30_000);
  const selectedSourceDuration = Math.max(0, clip.sourceOutMs - clip.sourceInMs);
  const canSplitAtPlayhead =
    state.playheadMs >= clip.startMs + MIN_CLIP_DURATION_MS &&
    state.playheadMs <= endOfClip(clip) - MIN_CLIP_DURATION_MS;

  const update = (patch: Partial<VideoClip>, coalesceKey?: string) =>
    updateComposition(
      (next) => updateClip<VideoClip>(next, clip.id, patch),
      coalesceKey,
    );
  const updateTransform = (
    patch: Partial<CompositionTransform>,
    coalesceKey?: string,
  ) => update({ transform: { ...clip.transform, ...patch } }, coalesceKey);

  const applyExactIn = () => {
    const parsed = parseTimecodeInput(inInput);
    if (parsed === null || parsed < 0 || parsed >= clip.sourceOutMs) {
      setTrimError("Start time must be a valid timecode before End time.");
      return;
    }
    setTrimError(null);
    updateComposition((next) => trimVideoStart(next, clip.id, parsed));
  };

  const applyExactOut = () => {
    const parsed = parseTimecodeInput(outInput);
    if (
      parsed === null ||
      parsed <= clip.sourceInMs ||
      (clip.sourceDurationMs !== null && parsed > clip.sourceDurationMs)
    ) {
      setTrimError("End time must be after Start time and within source duration.");
      return;
    }
    setTrimError(null);
    updateComposition((next) => trimVideoEnd(next, clip.id, parsed));
  };

  return (
    <div className="space-y-4">
      {/* General */}
      <div className="space-y-2.5 rounded-md border border-border p-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          General
        </p>
        <InspectorField label="Clip name" htmlFor="video-clip-name">
          <Input
            id="video-clip-name"
            value={clip.label}
            onChange={(event) => update({ label: event.target.value || "Video" })}
            aria-label="Video clip name"
          />
        </InspectorField>
        <ReadonlyField label="Source file" value={mediaRef?.name ?? "Missing reference"} />
        <ReadonlyField
          label="Original duration"
          value={
            clip.sourceDurationMs !== null
              ? formatPreciseTimecode(clip.sourceDurationMs)
              : "Not available"
          }
        />
        <ReadonlyField
          label="Selected duration"
          value={`${formatPreciseTimecode(selectedSourceDuration)} (timeline ${formatPreciseTimecode(clip.durationMs)})`}
        />
      </div>

      {/* Trim */}
      <div className="space-y-3 rounded-md border border-border p-2">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
            Trim ({fps} FPS)
          </p>
          <Button
            size="sm"
            variant="ghost"
            className="h-6 px-2 text-[11px]"
            onClick={() => {
              setTrimError(null);
              updateComposition((next) => resetVideoTrim(next, clip.id));
            }}
          >
            <RotateCcw className="h-3 w-3" aria-hidden /> Reset trim
          </Button>
        </div>

        <VideoTrimBar clip={clip} media={mediaRef} fps={fps} />

        <SliderField
          label="Start time (source in)"
          value={clip.sourceInMs}
          min={0}
          max={Math.max(0, clip.sourceOutMs - MIN_CLIP_DURATION_MS)}
          step={10}
          suffix="ms"
          onChange={(ms) =>
            updateComposition(
              (next) => trimVideoStart(next, clip.id, ms),
              `trim-in-${clip.id}`,
            )
          }
        />
        <div className="flex items-center gap-1">
          <Input
            value={inInput}
            onChange={(event) => setInInput(event.target.value)}
            onBlur={applyExactIn}
            aria-label="Exact start timecode"
            className="h-7 font-mono text-xs"
          />
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7 shrink-0"
            aria-label="Step start backward 1 frame"
            onClick={() =>
              updateComposition((next) =>
                trimVideoStart(next, clip.id, stepFrameMs(clip.sourceInMs, -1, fps)),
              )
            }
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7 shrink-0"
            aria-label="Step start forward 1 frame"
            onClick={() =>
              updateComposition((next) =>
                trimVideoStart(next, clip.id, stepFrameMs(clip.sourceInMs, 1, fps)),
              )
            }
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[10px]"
            onClick={() =>
              updateComposition((next) =>
                trimVideoStart(next, clip.id, timelineToSourceMs(clip, state.playheadMs)),
              )
            }
          >
            Set In
          </Button>
        </div>

        <SliderField
          label="End time (source out)"
          value={clip.sourceOutMs}
          min={clip.sourceInMs + MIN_CLIP_DURATION_MS}
          max={Math.max(clip.sourceInMs + MIN_CLIP_DURATION_MS, maxSource)}
          step={10}
          suffix="ms"
          onChange={(ms) =>
            updateComposition(
              (next) => trimVideoEnd(next, clip.id, ms),
              `trim-out-${clip.id}`,
            )
          }
        />
        <div className="flex items-center gap-1">
          <Input
            value={outInput}
            onChange={(event) => setOutInput(event.target.value)}
            onBlur={applyExactOut}
            aria-label="Exact end timecode"
            className="h-7 font-mono text-xs"
          />
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7 shrink-0"
            aria-label="Step end backward 1 frame"
            onClick={() =>
              updateComposition((next) =>
                trimVideoEnd(next, clip.id, stepFrameMs(clip.sourceOutMs, -1, fps)),
              )
            }
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-7 w-7 shrink-0"
            aria-label="Step end forward 1 frame"
            onClick={() =>
              updateComposition((next) =>
                trimVideoEnd(next, clip.id, stepFrameMs(clip.sourceOutMs, 1, fps)),
              )
            }
          >
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-[10px]"
            onClick={() =>
              updateComposition((next) =>
                trimVideoEnd(next, clip.id, timelineToSourceMs(clip, state.playheadMs)),
              )
            }
          >
            Set Out
          </Button>
        </div>

        <div className="space-y-2 border-t border-border pt-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            Split
          </p>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            disabled={!canSplitAtPlayhead}
            onClick={() => {
              const outcome = splitVideoClip(composition, clip.id, state.playheadMs);
              if (outcome.error) {
                setTrimError(outcome.error);
                return;
              }
              setTrimError(null);
              updateComposition(() => outcome.composition);
            }}
          >
            <Scissors className="h-3.5 w-3.5" aria-hidden /> Split at playhead
          </Button>
        </div>

        <p className="rounded-md border border-dashed border-border bg-surface-2/60 px-2 py-1.5 text-[11px] text-text-secondary">
          Keep or delete one or more ranges with the section strip under the preview.
        </p>

        {trimError ? (
          <p role="alert" className="text-[11px] text-error">
            {trimError}
          </p>
        ) : null}
      </div>

      {/* Audio */}
      <div className="space-y-2.5 rounded-md border border-border p-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          Audio
        </p>
        <SliderField
          label="Volume"
          value={clip.volume}
          min={0}
          max={200}
          suffix="%"
          onChange={(volume) => update({ volume }, `vid-vol-${clip.id}`)}
        />
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>Mute clip</span>
          <Switch
            checked={clip.muted}
            onCheckedChange={(muted) => update({ muted })}
            aria-label="Mute video clip"
          />
        </div>
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>Audio stream enabled</span>
          <Switch
            checked={clip.audioEnabled}
            onCheckedChange={(audioEnabled) => update({ audioEnabled })}
            aria-label="Enable video audio stream"
          />
        </div>
        {clip.hasAudioStream === false ? (
          <p className="text-[10px] text-text-muted">
            Source video has no audio stream.
          </p>
        ) : null}
      </div>

      {/* Playback & Transform */}
      <div className="space-y-2.5 rounded-md border border-border p-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
          Playback & transform
        </p>
        <SliderField
          label="Playback speed"
          value={clip.playbackSpeed}
          min={0.25}
          max={4}
          step={0.05}
          suffix="×"
          onChange={(speed) =>
            updateComposition(
              (next) => setVideoPlaybackSpeed(next, clip.id, speed),
              `vid-speed-${clip.id}`,
            )
          }
        />
        <div className="flex items-center justify-between text-xs text-text-secondary">
          <span>Visible</span>
          <Switch
            checked={clip.visible}
            onCheckedChange={(visible) => update({ visible })}
            aria-label="Video clip visibility"
          />
        </div>
        <Button
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() =>
            dispatch({
              type: "PLAY_SEGMENT",
              startMs: clip.startMs,
              endMs: endOfClip(clip),
            })
          }
        >
          <Play className="h-3.5 w-3.5" aria-hidden /> Preview trimmed segment
        </Button>

        <SliderField
          label="Position X"
          value={clip.transform.x}
          min={-100}
          max={100}
          suffix="%"
          onChange={(x) => updateTransform({ x }, `vid-x-${clip.id}`)}
        />
        <SliderField
          label="Position Y"
          value={clip.transform.y}
          min={-100}
          max={100}
          suffix="%"
          onChange={(y) => updateTransform({ y }, `vid-y-${clip.id}`)}
        />
        <SliderField
          label="Scale"
          value={clip.transform.scale}
          min={1}
          max={400}
          suffix="%"
          onChange={(scale) => updateTransform({ scale }, `vid-scale-${clip.id}`)}
        />
        <SliderField
          label="Rotation"
          value={clip.transform.rotation}
          min={-180}
          max={180}
          suffix="°"
          onChange={(rotation) => updateTransform({ rotation }, `vid-rot-${clip.id}`)}
        />
        <SelectField
          label="Fit mode"
          value={clip.transform.fit}
          options={FIT_MODES}
          onChange={(fit) => updateTransform({ fit })}
        />
      </div>

      {/* Actions */}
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
        <Button
          size="sm"
          variant="destructive"
          onClick={() => {
            updateComposition((next) =>
              removeClip(next, clip.id, { ripple: state.rippleDeleteEnabled }),
            );
            dispatch({ type: "CLEAR_CLIP_SELECTION" });
          }}
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
        </Button>
      </div>
    </div>
  );
}
