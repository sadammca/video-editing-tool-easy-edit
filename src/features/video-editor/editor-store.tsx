"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type Dispatch,
} from "react";

import type { StudioProject } from "@/features/projects/types";
import type {
  CompositionClip,
  CompositionTrack,
  ImageClip,
  ProjectComposition,
} from "@/types/composition";
import type { EditorToolId, SaveStatus } from "@/types/editor";

import { timelineDurationMs } from "@/lib/composition/timeline";
import { stepFrameMs } from "@/lib/composition/time";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const HISTORY_LIMIT = 60;

export interface EditorState {
  tool: EditorToolId;
  selectedTrackId: string | null;
  selectedClipId: string | null;
  selectedClipIds: string[];
  selectedMediaId: string | null;
  timelineZoom: number;
  /** Session-only: when true, delete packs following clips on sequential tracks. */
  rippleDeleteEnabled: boolean;
  playheadMs: number;
  durationMs: number;
  playbackSpeed: number;
  isPlaying: boolean;
  previewRange: { startMs: number; endMs: number } | null;
  saveStatus: SaveStatus;
  saveError: string | null;
  composition: ProjectComposition;
  past: ProjectComposition[];
  future: ProjectComposition[];
  lastCoalesceKey: string | null;
  lastCoalesceAtMs: number;
}

export type EditorAction =
  | { type: "SELECT_TOOL"; tool: EditorToolId }
  | { type: "SELECT_TRACK"; trackId: string }
  | { type: "SELECT_CLIP"; trackId: string; clipId: string; additive?: boolean }
  | { type: "CLEAR_CLIP_SELECTION" }
  | { type: "SELECT_MEDIA"; mediaId: string | null }
  | { type: "SET_ZOOM"; zoom: number }
  | { type: "SET_RIPPLE_DELETE"; enabled: boolean }
  /** Seek to `playheadMs`; `pause` also stops playback (used by scrubbing). */
  | { type: "SET_PLAYHEAD"; playheadMs: number; pause?: boolean }
  /** Step the playhead by whole frames at `fps`; always pauses playback. */
  | { type: "NUDGE_PLAYHEAD"; deltaFrames: number; fps: number }
  | { type: "SET_PLAYBACK_SPEED"; speed: number }
  | { type: "PLAY"; playheadMs?: number }
  | { type: "PLAY_SEGMENT"; startMs: number; endMs: number }
  | { type: "TOGGLE_PLAY" }
  | { type: "TICK"; deltaMs: number }
  | { type: "APPLY_COMPOSITION"; composition: ProjectComposition; coalesceKey?: string; timestampMs?: number }
  | { type: "SYNC_EXTERNAL_COMPOSITION"; composition: ProjectComposition }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "MARK_SAVING" }
  | { type: "MARK_SAVED" }
  | { type: "MARK_SAVE_ERROR"; message: string };

const COALESCE_WINDOW_MS = 600;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function createEditorState(composition: ProjectComposition): EditorState {
  return {
    tool: "media",
    selectedTrackId: composition.tracks[0]?.id ?? null,
    selectedClipId: null,
    selectedClipIds: [],
    selectedMediaId: null,
    timelineZoom: 1,
    rippleDeleteEnabled: true,
    playheadMs: 0,
    durationMs: timelineDurationMs(composition),
    playbackSpeed: 1,
    isPlaying: false,
    previewRange: null,
    saveStatus: "saved",
    saveError: null,
    composition,
    past: [],
    future: [],
    lastCoalesceKey: null,
    lastCoalesceAtMs: 0,
  };
}

function selectionExists(composition: ProjectComposition, clipId: string | null): boolean {
  if (!clipId) {
    return false;
  }
  return composition.tracks.some((track) => track.clips.some((clip) => clip.id === clipId));
}

function withComposition(state: EditorState, composition: ProjectComposition): EditorState {
  const durationMs = timelineDurationMs(composition);
  const existingIds = state.selectedClipIds.filter((id) => selectionExists(composition, id));
  const primaryId = selectionExists(composition, state.selectedClipId)
    ? state.selectedClipId
    : (existingIds[existingIds.length - 1] ?? null);
  const selectedTrack = composition.tracks.find((track) =>
    track.clips.some((clip) => clip.id === primaryId),
  );
  return {
    ...state,
    composition,
    durationMs,
    playheadMs: clamp(state.playheadMs, 0, durationMs),
    selectedClipId: primaryId,
    selectedClipIds: primaryId ? (existingIds.includes(primaryId) ? existingIds : [primaryId]) : [],
    selectedTrackId: selectedTrack?.id ?? state.selectedTrackId,
    saveStatus: "unsaved",
    saveError: null,
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "SELECT_TOOL":
      return { ...state, tool: action.tool };
    case "SELECT_TRACK":
      return { ...state, selectedTrackId: action.trackId };
    case "SELECT_CLIP": {
      if (action.additive) {
        const exists = state.selectedClipIds.includes(action.clipId);
        const nextIds = exists
          ? state.selectedClipIds.filter((id) => id !== action.clipId)
          : [...state.selectedClipIds, action.clipId];
        return {
          ...state,
          selectedTrackId: action.trackId,
          selectedClipId: nextIds[nextIds.length - 1] ?? null,
          selectedClipIds: nextIds,
        };
      }
      return {
        ...state,
        selectedTrackId: action.trackId,
        selectedClipId: action.clipId,
        selectedClipIds: [action.clipId],
      };
    }
    case "CLEAR_CLIP_SELECTION":
      return { ...state, selectedClipId: null, selectedClipIds: [] };
    case "SELECT_MEDIA":
      return { ...state, selectedMediaId: action.mediaId };
    case "SET_ZOOM":
      return { ...state, timelineZoom: clamp(action.zoom, MIN_ZOOM, MAX_ZOOM) };
    case "SET_RIPPLE_DELETE":
      return { ...state, rippleDeleteEnabled: action.enabled };
    case "SET_PLAYHEAD":
      return {
        ...state,
        playheadMs: clamp(action.playheadMs, 0, state.durationMs),
        isPlaying: action.pause ? false : state.isPlaying,
        previewRange: null,
      };
    case "NUDGE_PLAYHEAD":
      return {
        ...state,
        playheadMs: clamp(
          stepFrameMs(state.playheadMs, action.deltaFrames, action.fps),
          0,
          state.durationMs,
        ),
        isPlaying: false,
        previewRange: null,
      };
    case "SET_PLAYBACK_SPEED":
      return { ...state, playbackSpeed: clamp(action.speed, 0.25, 4) };
    case "PLAY": {
      if (state.durationMs <= 0) {
        return state;
      }
      const nextPlayhead =
        action.playheadMs !== undefined
          ? clamp(action.playheadMs, 0, state.durationMs)
          : state.playheadMs >= state.durationMs
            ? 0
            : state.playheadMs;
      return {
        ...state,
        isPlaying: true,
        playheadMs: nextPlayhead,
        previewRange: null,
      };
    }
    case "PLAY_SEGMENT": {
      if (state.durationMs <= 0) {
        return state;
      }
      const startMs = clamp(action.startMs, 0, state.durationMs);
      const endMs = clamp(action.endMs, startMs, state.durationMs);
      if (endMs <= startMs) {
        return state;
      }
      return {
        ...state,
        isPlaying: true,
        playheadMs: startMs,
        previewRange: { startMs, endMs },
      };
    }
    case "TOGGLE_PLAY":
      if (state.durationMs <= 0) {
        return state;
      }
      return {
        ...state,
        isPlaying: !state.isPlaying,
        previewRange: null,
        playheadMs: state.isPlaying
          ? state.playheadMs
          : state.playheadMs >= state.durationMs
            ? 0
            : state.playheadMs,
      };
    case "TICK": {
      if (!state.isPlaying) {
        return state;
      }
      const limit = state.previewRange ? state.previewRange.endMs : state.durationMs;
      const next = state.playheadMs + action.deltaMs;
      if (next >= limit) {
        return {
          ...state,
          playheadMs: limit,
          isPlaying: false,
          previewRange: null,
        };
      }
      return { ...state, playheadMs: next };
    }
    case "APPLY_COMPOSITION": {
      if (action.composition === state.composition) {
        return state;
      }
      const now = action.timestampMs ?? Date.now();
      const shouldCoalesce =
        Boolean(action.coalesceKey) &&
        action.coalesceKey === state.lastCoalesceKey &&
        now - state.lastCoalesceAtMs <= COALESCE_WINDOW_MS &&
        state.past.length > 0;
      const past = shouldCoalesce
        ? state.past
        : [...state.past, state.composition].slice(-HISTORY_LIMIT);
      return {
        ...withComposition(state, action.composition),
        past,
        future: [],
        lastCoalesceKey: action.coalesceKey ?? null,
        lastCoalesceAtMs: now,
      };
    }
    case "UNDO": {
      const previous = state.past[state.past.length - 1];
      if (!previous) {
        return state;
      }
      return {
        ...withComposition(state, previous),
        past: state.past.slice(0, -1),
        future: [state.composition, ...state.future].slice(0, HISTORY_LIMIT),
        saveStatus: "unsaved",
        lastCoalesceKey: null,
        lastCoalesceAtMs: 0,
      };
    }
    case "REDO": {
      const next = state.future[0];
      if (!next) {
        return state;
      }
      return {
        ...withComposition(state, next),
        past: [...state.past, state.composition].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        saveStatus: "unsaved",
        lastCoalesceKey: null,
        lastCoalesceAtMs: 0,
      };
    }
    case "SYNC_EXTERNAL_COMPOSITION":
      return {
        ...withComposition(state, action.composition),
        saveStatus: "saved",
        saveError: null,
      };
    case "MARK_SAVING":
      return { ...state, saveStatus: "saving", saveError: null };
    case "MARK_SAVED":
      return { ...state, saveStatus: "saved", saveError: null };
    case "MARK_SAVE_ERROR":
      return { ...state, saveStatus: "error", saveError: action.message };
    default:
      return state;
  }
}

interface EditorContextValue {
  state: EditorState;
  dispatch: Dispatch<EditorAction>;
  selectedClip: CompositionClip | null;
  selectedTrack: CompositionTrack | null;
  selectedImageClip: ImageClip | null;
  durationMs: number;
  canUndo: boolean;
  canRedo: boolean;
  commitComposition: (next: ProjectComposition, coalesceKey?: string) => void;
  updateComposition: (
    updater: (composition: ProjectComposition) => ProjectComposition,
    coalesceKey?: string,
  ) => void;
  undo: () => void;
  redo: () => void;
  saveNow: () => Promise<void>;
}

const EditorContext = createContext<EditorContextValue | null>(null);

export function EditorProvider({
  project,
  onSave,
  onRecoverySnapshot,
  children,
}: {
  project: StudioProject;
  onSave?: (
    composition: ProjectComposition,
    reason?: "saved" | "autosaved",
  ) => Promise<void>;
  onRecoverySnapshot?: (composition: ProjectComposition) => Promise<void>;
  children: React.ReactNode;
}) {
  const [state, dispatch] = useReducer(
    editorReducer,
    project.composition,
    createEditorState,
  );
  const saveTimer = useRef<number | null>(null);
  const recoveryTimer = useRef<number | null>(null);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef(false);
  const autosaveDelayMs = Math.max(
    400,
    project.projectSettings?.autosaveIntervalMs ?? 900,
  );

  const selectedTrack =
    state.composition.tracks.find((track) =>
      track.clips.some((clip) => clip.id === state.selectedClipId),
    ) ?? state.composition.tracks.find((track) => track.id === state.selectedTrackId) ?? null;
  const selectedClip =
    state.composition.tracks
      .flatMap((track) => track.clips)
      .find((clip) => clip.id === state.selectedClipId) ?? null;
  const selectedImageClip =
    selectedClip?.type === "image" ? (selectedClip as ImageClip) : null;

  const commitComposition = useCallback(
    (next: ProjectComposition, coalesceKey?: string) => {
      dispatch({ type: "APPLY_COMPOSITION", composition: next, coalesceKey });
    },
    [dispatch],
  );

  const updateComposition = useCallback(
    (updater: (composition: ProjectComposition) => ProjectComposition, coalesceKey?: string) => {
      dispatch({ type: "APPLY_COMPOSITION", composition: updater(state.composition), coalesceKey });
    },
    [state.composition],
  );

  const performSave = useCallback(
    async (reason: "saved" | "autosaved") => {
      if (!onSave) {
        return;
      }
      if (savingRef.current) {
        pendingSaveRef.current = true;
        return;
      }
      savingRef.current = true;
      const snapshot = state.composition;
      dispatch({ type: "MARK_SAVING" });
      try {
        await onSave(snapshot, reason);
        dispatch({ type: "MARK_SAVED" });
      } catch (cause) {
        dispatch({
          type: "MARK_SAVE_ERROR",
          message: cause instanceof Error ? cause.message : "The project could not be saved.",
        });
      } finally {
        savingRef.current = false;
        if (pendingSaveRef.current) {
          pendingSaveRef.current = false;
          if (state.composition !== snapshot) {
            saveTimer.current = window.setTimeout(() => void performSave("autosaved"), 100);
          }
        }
      }
    },
    [onSave, state.composition],
  );

  const saveNow = useCallback(() => performSave("saved"), [performSave]);

  useEffect(() => {
    if (state.saveStatus !== "unsaved" || !onRecoverySnapshot) {
      return;
    }
    if (recoveryTimer.current) {
      window.clearTimeout(recoveryTimer.current);
    }
    recoveryTimer.current = window.setTimeout(() => {
      void onRecoverySnapshot(state.composition).catch(() => undefined);
    }, 250);
    return () => {
      if (recoveryTimer.current) {
        window.clearTimeout(recoveryTimer.current);
      }
    };
  }, [state.saveStatus, state.composition, onRecoverySnapshot]);

  useEffect(() => {
    if (state.saveStatus !== "unsaved" || !onSave) {
      return;
    }
    if (saveTimer.current) {
      window.clearTimeout(saveTimer.current);
    }
    saveTimer.current = window.setTimeout(() => {
      void performSave("autosaved");
    }, autosaveDelayMs);
    return () => {
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
      }
    };
  }, [state.saveStatus, state.composition, onSave, performSave, autosaveDelayMs]);

  useEffect(() => {
    if (!state.isPlaying) {
      return;
    }
    let frame = 0;
    let previous = performance.now();
    const tick = (now: number) => {
      const delta = (now - previous) * state.playbackSpeed;
      previous = now;
      dispatch({ type: "TICK", deltaMs: delta });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state.isPlaying, state.playbackSpeed]);

  const undo = useCallback(() => dispatch({ type: "UNDO" }), [dispatch]);
  const redo = useCallback(() => dispatch({ type: "REDO" }), [dispatch]);

  const value = useMemo<EditorContextValue>(
    () => ({
      state,
      dispatch,
      selectedClip,
      selectedTrack,
      selectedImageClip,
      durationMs: state.durationMs,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      commitComposition,
      updateComposition,
      undo,
      redo,
      saveNow,
    }),
    [
      state,
      selectedClip,
      selectedTrack,
      selectedImageClip,
      commitComposition,
      updateComposition,
      undo,
      redo,
      saveNow,
    ],
  );

  return <EditorContext.Provider value={value}>{children}</EditorContext.Provider>;
}

export function useEditor(): EditorContextValue {
  const context = useContext(EditorContext);
  if (!context) {
    throw new Error("useEditor must be used within an <EditorProvider>.");
  }
  return context;
}

export const editorConstants = { MIN_ZOOM, MAX_ZOOM, HISTORY_LIMIT };
