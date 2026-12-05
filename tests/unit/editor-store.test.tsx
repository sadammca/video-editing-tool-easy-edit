import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";

import {
  EditorProvider,
  editorConstants,
  useEditor,
} from "@/features/video-editor/editor-store";
import { addImageClip } from "@/lib/composition/timeline";

import { createTestProject } from "./helpers/project";

const project = createTestProject();

function wrapper({ children }: { children: ReactNode }) {
  return <EditorProvider project={project}>{children}</EditorProvider>;
}

describe("editor store", () => {
  it("starts on the media tool with the default composition tracks", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });
    expect(result.current.state.tool).toBe("media");
    expect(result.current.state.composition.tracks).toHaveLength(7);
    expect(result.current.state.durationMs).toBe(0);
  });

  it("selects tools, tracks and clips", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });

    act(() => result.current.dispatch({ type: "SELECT_TOOL", tool: "text" }));
    expect(result.current.state.tool).toBe("text");

    act(() =>
      result.current.dispatch({
        type: "SELECT_CLIP",
        trackId: "track-images",
        clipId: "clip-image-1",
      }),
    );
    expect(result.current.state.selectedTrackId).toBe("track-images");
    expect(result.current.state.selectedClipId).toBe("clip-image-1");
  });

  it("clamps zoom and playhead to their bounds", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });

    act(() => result.current.dispatch({ type: "SET_ZOOM", zoom: 99 }));
    expect(result.current.state.timelineZoom).toBe(editorConstants.MAX_ZOOM);

    act(() => result.current.dispatch({ type: "SET_ZOOM", zoom: 0 }));
    expect(result.current.state.timelineZoom).toBe(editorConstants.MIN_ZOOM);

    act(() => result.current.dispatch({ type: "SET_PLAYHEAD", playheadMs: -100 }));
    expect(result.current.state.playheadMs).toBe(0);

    act(() => result.current.dispatch({ type: "SET_PLAYHEAD", playheadMs: 999_999 }));
    expect(result.current.state.playheadMs).toBe(result.current.state.durationMs);
  });

  it("records composition changes in history and supports undo/redo", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });

    act(() => {
      const next = addImageClip(result.current.state.composition, {
        mediaId: "media-1",
        label: "photo.png",
        trackId: "track-images",
      });
      result.current.commitComposition(next.composition);
    });

    expect(result.current.state.composition.tracks[0]?.clips).toHaveLength(1);
    expect(result.current.canUndo).toBe(true);

    act(() => result.current.undo());
    expect(result.current.state.composition.tracks[0]?.clips).toHaveLength(0);
    expect(result.current.canRedo).toBe(true);

    act(() => result.current.redo());
    expect(result.current.state.composition.tracks[0]?.clips).toHaveLength(1);
  });

  it("clamps playback so the playhead never exceeds the timeline", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });

    act(() => {
      const next = addImageClip(result.current.state.composition, {
        mediaId: "media-1",
        label: "photo.png",
        trackId: "track-images",
        durationMs: 1000,
      });
      result.current.commitComposition(next.composition);
    });

    act(() => result.current.dispatch({ type: "SET_PLAYHEAD", playheadMs: 500 }));
    act(() => result.current.dispatch({ type: "TOGGLE_PLAY" }));
    act(() => result.current.dispatch({ type: "TICK", deltaMs: 900 }));

    expect(result.current.state.playheadMs).toBe(1000);
    expect(result.current.state.isPlaying).toBe(false);
  });

  it("supports additive multi-selection, PLAY action, and coalesced slider history", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });

    act(() => {
      const first = addImageClip(result.current.state.composition, {
        mediaId: "media-1",
        label: "one.png",
        trackId: "track-images",
      });
      const second = addImageClip(first.composition, {
        mediaId: "media-2",
        label: "two.png",
        trackId: "track-images",
      });
      result.current.commitComposition(second.composition);
    });

    const clips = result.current.state.composition.tracks[0]!.clips;
    act(() => {
      result.current.dispatch({ type: "SELECT_CLIP", trackId: "track-images", clipId: clips[0]!.id });
      result.current.dispatch({
        type: "SELECT_CLIP",
        trackId: "track-images",
        clipId: clips[1]!.id,
        additive: true,
      });
    });
    expect(result.current.state.selectedClipIds).toHaveLength(2);

    act(() => result.current.dispatch({ type: "PLAY", playheadMs: 1200 }));
    expect(result.current.state.isPlaying).toBe(true);
    expect(result.current.state.playheadMs).toBe(1200);

    // Coalesced updates within the same burst collapse into one undo step
    const beforeCoalesceUndoLen = result.current.state.past.length;
    act(() => {
      result.current.updateComposition(
        (comp) => ({ ...comp, background: { ...comp.background, blur: 10 } }),
        "bg-blur",
      );
      result.current.updateComposition(
        (comp) => ({ ...comp, background: { ...comp.background, blur: 40 } }),
        "bg-blur",
      );
    });
    expect(result.current.state.past.length).toBe(beforeCoalesceUndoLen + 1);
    expect(result.current.state.composition.background.blur).toBe(40);
  });

  it("stops segment preview at the selected out-point", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });
    act(() => {
      const added = addImageClip(result.current.state.composition, {
        mediaId: "media-1",
        label: "one.png",
        trackId: "track-images",
        durationMs: 5000,
      });
      result.current.commitComposition(added.composition);
    });

    act(() => result.current.dispatch({ type: "PLAY_SEGMENT", startMs: 1000, endMs: 2500 }));
    expect(result.current.state.isPlaying).toBe(true);
    expect(result.current.state.playheadMs).toBe(1000);

    act(() => result.current.dispatch({ type: "TICK", deltaMs: 2000 }));
    expect(result.current.state.playheadMs).toBe(2500);
    expect(result.current.state.isPlaying).toBe(false);
  });
});
