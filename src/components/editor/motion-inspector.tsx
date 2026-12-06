"use client";

import { useMemo, useState } from "react";
import { Layers, Play, Plus, RotateCcw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useEditor } from "@/features/video-editor/editor-store";
import { EASING_OPTIONS } from "@/lib/composition/animation";
import {
  EMPHASIS_ANIMATIONS,
  ENTRANCE_ANIMATIONS,
  EXIT_ANIMATIONS,
  IDENTITY_VALUES,
  KEYFRAME_PROPERTIES,
  MAX_ANIMATION_MS,
  createDefaultMotion,
  hasMotion,
  sortedKeyframes,
} from "@/lib/composition/motion";
import {
  addKeyframeAt,
  applyTransitionType,
  deleteKeyframe,
  findVisualClip,
  previousVisualClip,
  removeTransition,
  updateClipMotion,
  updateKeyframe,
  updateTransition,
} from "@/lib/composition/motion-edit";
import {
  MIN_TRANSITION_MS,
  TRANSITION_CATEGORIES,
  TRANSITION_LIBRARY,
  isInstantTransition,
  listTransitionBoundaries,
  maxTransitionDurationMs,
  transitionInfo,
  type TransitionCategoryId,
  type VisualClip,
} from "@/lib/composition/transitions";
import { cn } from "@/lib/utils";
import type {
  AnimationValues,
  EasingId,
  EmphasisAnimationId,
  EntranceAnimationId,
  ExitAnimationId,
  ImageClip,
  Keyframe,
  KeyframeProperty,
  TransitionDirection,
  TransitionType,
  VideoClip,
} from "@/types/composition";

import {
  ReadonlyField,
  SelectField,
  SliderField,
} from "./inspector-controls";

export const TRANSITION_DRAG_MIME = "application/x-easy-edit-transition";

type MotionTab = "animation" | "transitions" | "keyframes";
type AnimationSubTab = "entrance" | "emphasis" | "exit" | "custom";

function noSelection(message: string) {
  return (
    <p className="rounded-md border border-dashed border-border p-3 text-xs text-text-muted">
      {message}
    </p>
  );
}

function PresetGrid<Id extends string>({
  presets,
  value,
  onSelect,
}: {
  presets: readonly { id: Id; label: string }[];
  value: Id | "none";
  onSelect: (id: Id | "none") => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      <button
        type="button"
        aria-pressed={value === "none"}
        onClick={() => onSelect("none")}
        className={cn(
          "rounded-md border px-2 py-1.5 text-left text-[11px]",
          value === "none"
            ? "border-primary bg-primary/15 text-foreground"
            : "border-border bg-surface-2 text-text-secondary hover:bg-elevated",
        )}
      >
        None
      </button>
      {presets.map((preset) => (
        <button
          key={preset.id}
          type="button"
          aria-pressed={value === preset.id}
          onClick={() => onSelect(preset.id)}
          className={cn(
            "rounded-md border px-2 py-1.5 text-left text-[11px]",
            value === preset.id
              ? "border-primary bg-primary/15 text-foreground"
              : "border-border bg-surface-2 text-text-secondary hover:bg-elevated",
          )}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}

function TransitionThumb({ type }: { type: TransitionType }) {
  const tone =
    type === "fade-black"
      ? "from-elevated to-background"
      : type === "fade-white"
        ? "from-elevated to-foreground/80"
        : type === "blur"
          ? "from-primary/40 to-elevated blur-[1px]"
          : "from-primary/50 to-elevated";
  return (
    <span
      aria-hidden
      className={cn(
        "mb-1 block h-8 w-full overflow-hidden rounded-sm border border-border/60 bg-gradient-to-r",
        tone,
      )}
    >
      <span
        className={cn(
          "block h-full w-1/2 bg-primary/70",
          type === "slide-left" && "translate-x-1",
          type === "slide-right" && "-translate-x-1",
          type === "slide-up" && "translate-y-1",
          type === "slide-down" && "-translate-y-1",
          type === "zoom-in" && "scale-75 origin-center",
          type === "zoom-out" && "scale-110 origin-center",
          type === "wipe" && "w-2/3",
          type === "circle-reveal" && "rounded-full scale-75 origin-center",
          (type === "none" || type === "cut") && "hidden",
        )}
      />
    </span>
  );
}

function TimingControls({
  durationMs,
  delayMs,
  easing,
  maxDurationMs,
  onDuration,
  onDelay,
  onEasing,
  coalescePrefix,
}: {
  durationMs: number;
  delayMs: number;
  easing: EasingId;
  maxDurationMs: number;
  onDuration: (value: number) => void;
  onDelay: (value: number) => void;
  onEasing: (value: EasingId) => void;
  coalescePrefix: string;
}) {
  return (
    <div className="space-y-2">
      <SliderField
        label="Duration"
        value={durationMs}
        min={0}
        max={Math.max(100, maxDurationMs)}
        step={50}
        suffix="ms"
        onChange={onDuration}
      />
      <SliderField
        label="Delay"
        value={delayMs}
        min={0}
        max={Math.max(0, maxDurationMs)}
        step={50}
        suffix="ms"
        onChange={onDelay}
      />
      <SelectField
        label="Easing"
        value={easing}
        options={EASING_OPTIONS}
        onChange={onEasing}
      />
      <span className="sr-only">{coalescePrefix}</span>
    </div>
  );
}

function AnimationTabPanel({
  clip,
  onPreview,
}: {
  clip: VisualClip;
  onPreview: () => void;
}) {
  const { updateComposition } = useEditor();
  const [subTab, setSubTab] = useState<AnimationSubTab>("entrance");
  const motion = clip.motion;
  const maxMs = Math.min(MAX_ANIMATION_MS, clip.durationMs);

  const patchMotion = (
    updater: (current: typeof motion) => typeof motion,
    coalesceKey?: string,
  ) => {
    updateComposition((next) => updateClipMotion(next, clip.id, updater), coalesceKey);
  };

  return (
    <div className="space-y-3">
      <Tabs value={subTab} onValueChange={(value) => setSubTab(value as AnimationSubTab)}>
        <TabsList className="grid h-auto w-full grid-cols-4 gap-0.5">
          <TabsTrigger value="entrance" className="px-1 text-[10px]">
            Entrance
          </TabsTrigger>
          <TabsTrigger value="emphasis" className="px-1 text-[10px]">
            Emphasis
          </TabsTrigger>
          <TabsTrigger value="exit" className="px-1 text-[10px]">
            Exit
          </TabsTrigger>
          <TabsTrigger value="custom" className="px-1 text-[10px]">
            Custom
          </TabsTrigger>
        </TabsList>

        <TabsContent value="entrance" className="space-y-3">
          <PresetGrid
            presets={ENTRANCE_ANIMATIONS}
            value={motion.entrance.preset}
            onSelect={(preset) => {
              const info = ENTRANCE_ANIMATIONS.find((item) => item.id === preset);
              patchMotion((current) => ({
                ...current,
                entrance: {
                  ...current.entrance,
                  preset: preset as EntranceAnimationId,
                  durationMs: info?.defaultDurationMs ?? current.entrance.durationMs,
                  easing: info?.defaultEasing ?? current.entrance.easing,
                },
              }));
            }}
          />
          {motion.entrance.preset !== "none" ? (
            <TimingControls
              durationMs={motion.entrance.durationMs}
              delayMs={motion.entrance.delayMs}
              easing={motion.entrance.easing}
              maxDurationMs={maxMs}
              coalescePrefix={`entrance-${clip.id}`}
              onDuration={(durationMs) =>
                patchMotion(
                  (current) => ({
                    ...current,
                    entrance: { ...current.entrance, durationMs },
                  }),
                  `entrance-${clip.id}-duration`,
                )
              }
              onDelay={(delayMs) =>
                patchMotion(
                  (current) => ({
                    ...current,
                    entrance: { ...current.entrance, delayMs },
                  }),
                  `entrance-${clip.id}-delay`,
                )
              }
              onEasing={(easing) =>
                patchMotion((current) => ({
                  ...current,
                  entrance: { ...current.entrance, easing },
                }))
              }
            />
          ) : null}
        </TabsContent>

        <TabsContent value="emphasis" className="space-y-3">
          <PresetGrid
            presets={EMPHASIS_ANIMATIONS}
            value={motion.emphasis.preset}
            onSelect={(preset) => {
              const info = EMPHASIS_ANIMATIONS.find((item) => item.id === preset);
              patchMotion((current) => ({
                ...current,
                emphasis: {
                  ...current.emphasis,
                  preset: preset as EmphasisAnimationId,
                  durationMs: info?.defaultDurationMs ?? current.emphasis.durationMs,
                  easing: info?.defaultEasing ?? current.emphasis.easing,
                },
              }));
            }}
          />
          {motion.emphasis.preset !== "none" ? (
            <>
              <TimingControls
                durationMs={motion.emphasis.durationMs}
                delayMs={motion.emphasis.delayMs}
                easing={motion.emphasis.easing}
                maxDurationMs={maxMs}
                coalescePrefix={`emphasis-${clip.id}`}
                onDuration={(durationMs) =>
                  patchMotion(
                    (current) => ({
                      ...current,
                      emphasis: { ...current.emphasis, durationMs },
                    }),
                    `emphasis-${clip.id}-duration`,
                  )
                }
                onDelay={(delayMs) =>
                  patchMotion(
                    (current) => ({
                      ...current,
                      emphasis: { ...current.emphasis, delayMs },
                    }),
                    `emphasis-${clip.id}-delay`,
                  )
                }
                onEasing={(easing) =>
                  patchMotion((current) => ({
                    ...current,
                    emphasis: { ...current.emphasis, easing },
                  }))
                }
              />
              <SliderField
                label="Intensity"
                value={motion.emphasis.intensity}
                min={10}
                max={200}
                step={5}
                suffix="%"
                onChange={(intensity) =>
                  patchMotion(
                    (current) => ({
                      ...current,
                      emphasis: { ...current.emphasis, intensity },
                    }),
                    `emphasis-${clip.id}-intensity`,
                  )
                }
              />
            </>
          ) : null}
        </TabsContent>

        <TabsContent value="exit" className="space-y-3">
          <PresetGrid
            presets={EXIT_ANIMATIONS}
            value={motion.exit.preset}
            onSelect={(preset) => {
              const info = EXIT_ANIMATIONS.find((item) => item.id === preset);
              patchMotion((current) => ({
                ...current,
                exit: {
                  ...current.exit,
                  preset: preset as ExitAnimationId,
                  durationMs: info?.defaultDurationMs ?? current.exit.durationMs,
                  easing: info?.defaultEasing ?? current.exit.easing,
                },
              }));
            }}
          />
          {motion.exit.preset !== "none" ? (
            <TimingControls
              durationMs={motion.exit.durationMs}
              delayMs={motion.exit.delayMs}
              easing={motion.exit.easing}
              maxDurationMs={maxMs}
              coalescePrefix={`exit-${clip.id}`}
              onDuration={(durationMs) =>
                patchMotion(
                  (current) => ({
                    ...current,
                    exit: { ...current.exit, durationMs },
                  }),
                  `exit-${clip.id}-duration`,
                )
              }
              onDelay={(delayMs) =>
                patchMotion(
                  (current) => ({
                    ...current,
                    exit: { ...current.exit, delayMs },
                  }),
                  `exit-${clip.id}-delay`,
                )
              }
              onEasing={(easing) =>
                patchMotion((current) => ({
                  ...current,
                  exit: { ...current.exit, easing },
                }))
              }
            />
          ) : null}
        </TabsContent>

        <TabsContent value="custom" className="space-y-3">
          <label className="flex items-center justify-between gap-2 text-xs text-text-secondary">
            <span>Enable custom animation</span>
            <input
              type="checkbox"
              checked={motion.custom.enabled}
              onChange={(event) =>
                patchMotion((current) => ({
                  ...current,
                  custom: { ...current.custom, enabled: event.target.checked },
                }))
              }
              className="h-4 w-4 accent-primary"
              aria-label="Enable custom animation"
            />
          </label>
          {motion.custom.enabled ? (
            <>
              <TimingControls
                durationMs={motion.custom.durationMs}
                delayMs={motion.custom.delayMs}
                easing={motion.custom.easing}
                maxDurationMs={maxMs}
                coalescePrefix={`custom-${clip.id}`}
                onDuration={(durationMs) =>
                  patchMotion(
                    (current) => ({
                      ...current,
                      custom: { ...current.custom, durationMs },
                    }),
                    `custom-${clip.id}-duration`,
                  )
                }
                onDelay={(delayMs) =>
                  patchMotion(
                    (current) => ({
                      ...current,
                      custom: { ...current.custom, delayMs },
                    }),
                    `custom-${clip.id}-delay`,
                  )
                }
                onEasing={(easing) =>
                  patchMotion((current) => ({
                    ...current,
                    custom: { ...current.custom, easing },
                  }))
                }
              />
              {(["from", "to"] as const).map((side) => (
                <div key={side} className="space-y-2 rounded-md border border-border p-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                    {side === "from" ? "From" : "To"}
                  </p>
                  {(
                    [
                      ["x", "Position X", -200, 200, "%"],
                      ["y", "Position Y", -200, 200, "%"],
                      ["scale", "Scale", 1, 400, "%"],
                      ["rotation", "Rotation", -720, 720, "°"],
                      ["opacity", "Opacity", 0, 100, "%"],
                    ] as const
                  ).map(([key, label, min, max, suffix]) => (
                    <SliderField
                      key={`${side}-${key}`}
                      label={label}
                      value={motion.custom[side][key]}
                      min={min}
                      max={max}
                      step={key === "scale" || key === "opacity" ? 1 : 0.5}
                      suffix={suffix}
                      onChange={(value) =>
                        patchMotion(
                          (current) => ({
                            ...current,
                            custom: {
                              ...current.custom,
                              [side]: { ...current.custom[side], [key]: value } as AnimationValues,
                            },
                          }),
                          `custom-${clip.id}-${side}-${key}`,
                        )
                      }
                    />
                  ))}
                </div>
              ))}
            </>
          ) : null}
        </TabsContent>
      </Tabs>

      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={onPreview}>
          <Play className="h-3.5 w-3.5" aria-hidden /> Preview animation
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            patchMotion(() => ({
              ...createDefaultMotion(),
              custom: {
                ...createDefaultMotion().custom,
                from: { ...IDENTITY_VALUES },
                to: { ...IDENTITY_VALUES },
              },
            }))
          }
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Reset animation
        </Button>
      </div>
    </div>
  );
}

function TransitionsTabPanel({
  clip,
  message,
  onMessage,
}: {
  clip: VisualClip;
  message: string | null;
  onMessage: (value: string | null) => void;
}) {
  const { state, dispatch, updateComposition } = useEditor();
  const [category, setCategory] = useState<TransitionCategoryId>("basic");
  const previous = previousVisualClip(state.composition, clip.id);
  const maxDuration = maxTransitionDurationMs(previous, clip);
  const active = clip.transition;
  const info = transitionInfo(active.type);
  const canApply = Boolean(previous) || isInstantTransition(active.type);

  const applyType = (type: TransitionType) => {
    const result = applyTransitionType(state.composition, clip.id, type);
    if (result.applied) {
      updateComposition(() => result.composition);
    }
    onMessage(result.message);
  };

  const patchTransition = (
    patch: Parameters<typeof updateTransition>[2],
    coalesceKey?: string,
  ) => {
    updateComposition((next) => {
      const result = updateTransition(next, clip.id, patch);
      onMessage(result.message);
      return result.composition;
    }, coalesceKey);
  };

  const library = TRANSITION_LIBRARY.filter((item) => item.category === category);

  return (
    <div className="space-y-3">
      {!previous ? (
        <p className="rounded-md border border-dashed border-border p-2 text-[11px] text-text-muted">
          Place another image or video clip so it ends where this clip starts, then apply a
          transition between them.
        </p>
      ) : (
        <ReadonlyField
          label="Between"
          value={`${previous.label} → ${clip.label}`}
        />
      )}

      <div className="flex flex-wrap gap-1">
        {TRANSITION_CATEGORIES.map((item) => (
          <Button
            key={item.id}
            size="sm"
            variant={category === item.id ? "default" : "outline"}
            onClick={() => setCategory(item.id)}
          >
            {item.label}
          </Button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {library.map((item) => {
          const selected = active.type === item.type;
          return (
            <button
              key={item.type}
              type="button"
              draggable
              aria-pressed={selected}
              title="Click to apply, or drag onto a clip boundary on the timeline"
              onDragStart={(event) => {
                event.dataTransfer.setData(TRANSITION_DRAG_MIME, item.type);
                event.dataTransfer.effectAllowed = "copy";
              }}
              onClick={() => applyType(item.type)}
              className={cn(
                "rounded-md border p-1.5 text-left",
                selected
                  ? "border-primary bg-primary/15"
                  : "border-border bg-surface-2 hover:bg-elevated",
                !canApply && !isInstantTransition(item.type) && "opacity-60",
              )}
            >
              <TransitionThumb type={item.type} />
              <span className="block text-[11px] text-foreground">{item.label}</span>
            </button>
          );
        })}
      </div>

      {!isInstantTransition(active.type) ? (
        <div className="space-y-2 rounded-md border border-border p-2">
          <ReadonlyField label="Transition type" value={info.label} />
          <SliderField
            label="Duration"
            value={Math.min(active.durationMs, maxDuration)}
            min={MIN_TRANSITION_MS}
            max={Math.max(MIN_TRANSITION_MS, maxDuration)}
            step={50}
            suffix="ms"
            onChange={(durationMs) =>
              patchTransition({ durationMs }, `trans-${clip.id}-duration`)
            }
          />
          {info.directions.length > 0 ? (
            <SelectField
              label="Direction"
              value={active.direction}
              options={info.directions.map((direction) => ({
                value: direction,
                label: direction.replace(/^\w/, (ch) => ch.toUpperCase()),
              }))}
              onChange={(direction: TransitionDirection) => patchTransition({ direction })}
            />
          ) : null}
          <SelectField
            label="Easing"
            value={active.easing}
            options={EASING_OPTIONS}
            onChange={(easing: EasingId) => patchTransition({ easing })}
          />
          <div className="flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                dispatch({
                  type: "PLAY",
                  playheadMs: Math.max(0, clip.startMs - 400),
                })
              }
            >
              <Play className="h-3.5 w-3.5" aria-hidden /> Preview
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                updateComposition((next) => removeTransition(next, clip.id));
                onMessage(null);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove transition
            </Button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p className="rounded-md border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">
          {message}
        </p>
      ) : null}

      {listTransitionBoundaries(state.composition).filter(
        (boundary) => !isInstantTransition(boundary.transition.type),
      ).length > 0 ? (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            On timeline
          </p>
          {listTransitionBoundaries(state.composition)
            .filter((boundary) => !isInstantTransition(boundary.transition.type))
            .map((boundary) => (
              <button
                key={boundary.toClip.id}
                type="button"
                onClick={() =>
                  dispatch({
                    type: "SELECT_CLIP",
                    trackId: boundary.toClip.trackId,
                    clipId: boundary.toClip.id,
                  })
                }
                className={cn(
                  "w-full rounded border px-2 py-1.5 text-left text-[11px]",
                  boundary.toClip.id === clip.id
                    ? "border-primary bg-primary/15"
                    : "border-border bg-surface-2 hover:bg-elevated",
                )}
              >
                {transitionInfo(boundary.transition.type).label} · {boundary.fromClip.label} →{" "}
                {boundary.toClip.label}
              </button>
            ))}
        </div>
      ) : null}
    </div>
  );
}

function KeyframesTabPanel({ clip }: { clip: VisualClip }) {
  const { state, dispatch, updateComposition } = useEditor();
  const [property, setProperty] = useState<KeyframeProperty>("opacity");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const localPlayhead = Math.max(
    0,
    Math.min(clip.durationMs, state.playheadMs - clip.startMs),
  );
  const track = sortedKeyframes(clip.motion.keyframes, property);
  const selected = clip.motion.keyframes.find((item) => item.id === selectedId) ?? null;
  const meta = KEYFRAME_PROPERTIES.find((item) => item.id === property)!;

  const addAtPlayhead = () => {
    updateComposition((next) => {
      const result = addKeyframeAt(next, clip.id, property, localPlayhead);
      setMessage(result.message);
      if (result.keyframeId) setSelectedId(result.keyframeId);
      return result.composition;
    });
  };

  const patchSelected = (patch: Partial<Pick<Keyframe, "timeMs" | "value" | "easing">>) => {
    if (!selected) return;
    updateComposition((next) => {
      const result = updateKeyframe(next, clip.id, selected.id, patch);
      setMessage(result.message);
      return result.composition;
    }, patch.timeMs !== undefined || patch.value !== undefined
      ? `kf-${selected.id}`
      : undefined);
  };

  return (
    <div className="space-y-3">
      <SelectField
        label="Property"
        value={property}
        options={KEYFRAME_PROPERTIES.map((item) => ({
          value: item.id,
          label: item.label,
        }))}
        onChange={(next) => {
          setProperty(next);
          setSelectedId(null);
        }}
      />
      <ReadonlyField label="Playhead in clip" value={`${Math.round(localPlayhead)} ms`} />
      <div className="flex flex-wrap gap-1">
        <Button size="sm" variant="outline" onClick={addAtPlayhead}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add keyframe
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            dispatch({ type: "PLAY", playheadMs: clip.startMs })
          }
        >
          <Play className="h-3.5 w-3.5" aria-hidden /> Preview animation
        </Button>
      </div>

      <div className="space-y-1">
        {track.length === 0 ? (
          <p className="text-[11px] text-text-muted">
            No {meta.label.toLowerCase()} keyframes yet. Add one at the playhead.
          </p>
        ) : (
          track.map((keyframe) => (
            <button
              key={keyframe.id}
              type="button"
              aria-pressed={selectedId === keyframe.id}
              onClick={() => {
                setSelectedId(keyframe.id);
                dispatch({
                  type: "SET_PLAYHEAD",
                  playheadMs: clip.startMs + keyframe.timeMs,
                  pause: true,
                });
              }}
              className={cn(
                "flex w-full items-center justify-between rounded border px-2 py-1.5 text-left text-[11px]",
                selectedId === keyframe.id
                  ? "border-primary bg-primary/15"
                  : "border-border bg-surface-2 hover:bg-elevated",
              )}
            >
              <span>
                {Math.round(keyframe.timeMs)} ms · {keyframe.value}
                {meta.unit}
              </span>
              <span className="text-text-muted">{keyframe.easing}</span>
            </button>
          ))
        )}
      </div>

      {selected ? (
        <div className="space-y-2 rounded-md border border-border p-2">
          <SliderField
            label="Time"
            value={selected.timeMs}
            min={0}
            max={clip.durationMs}
            step={1}
            suffix="ms"
            onChange={(timeMs) => patchSelected({ timeMs })}
          />
          <SliderField
            label={meta.label}
            value={selected.value}
            min={meta.min}
            max={meta.max}
            step={meta.step}
            suffix={meta.unit}
            onChange={(value) => patchSelected({ value })}
          />
          <SelectField
            label="Easing"
            value={selected.easing}
            options={EASING_OPTIONS}
            onChange={(easing: EasingId) => patchSelected({ easing })}
          />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              updateComposition((next) => deleteKeyframe(next, clip.id, selected.id));
              setSelectedId(null);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete keyframe
          </Button>
        </div>
      ) : null}

      {message ? (
        <p className="rounded-md border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">
          {message}
        </p>
      ) : null}
    </div>
  );
}

export function MotionInspector() {
  const { state, dispatch, selectedClip } = useEditor();
  const [tab, setTab] = useState<MotionTab>("animation");
  const [transitionMessage, setTransitionMessage] = useState<string | null>(null);

  const clip = useMemo(() => {
    if (!selectedClip) return null;
    return findVisualClip(state.composition, selectedClip.id);
  }, [selectedClip, state.composition]);

  if (!clip) {
    return (
      <div className="space-y-3">
        {noSelection("Select an image or video clip to edit its animation and transition.")}
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            const visual =
              state.composition.tracks
                .flatMap((track) =>
                  track.clips
                    .filter(
                      (item): item is ImageClip | VideoClip =>
                        item.type === "image" || (item.type === "video" && item.visible),
                    )
                    .map((item) => ({ trackId: track.id, clip: item })),
                )
                .sort((a, b) => a.clip.startMs - b.clip.startMs)[0] ?? null;
            if (!visual) return;
            dispatch({
              type: "SELECT_CLIP",
              trackId: visual.trackId,
              clipId: visual.clip.id,
            });
          }}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden /> Select first visual clip
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ReadonlyField
        label="Animating"
        value={`${clip.label} (${clip.type === "video" ? "video" : "image"})`}
      />
      {hasMotion(clip.motion) || !isInstantTransition(clip.transition.type) ? (
        <p className="text-[10px] text-text-muted">
          Preview and export share the same motion model for this clip.
        </p>
      ) : null}

      <Tabs
        value={tab}
        onValueChange={(value) => {
          setTab(value as MotionTab);
          setTransitionMessage(null);
        }}
      >
        <TabsList className="grid h-auto w-full grid-cols-3">
          <TabsTrigger value="animation" className="text-[11px]">
            Animation
          </TabsTrigger>
          <TabsTrigger value="transitions" className="text-[11px]">
            Transitions
          </TabsTrigger>
          <TabsTrigger value="keyframes" className="text-[11px]">
            Keyframes
          </TabsTrigger>
        </TabsList>

        <TabsContent value="animation">
          <AnimationTabPanel
            clip={clip}
            onPreview={() => dispatch({ type: "PLAY", playheadMs: clip.startMs })}
          />
        </TabsContent>
        <TabsContent value="transitions">
          <TransitionsTabPanel
            clip={clip}
            message={transitionMessage}
            onMessage={setTransitionMessage}
          />
        </TabsContent>
        <TabsContent value="keyframes">
          <KeyframesTabPanel clip={clip} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
