import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Timeline } from "@/components/timeline/timeline";
import { EditorProvider, useEditor } from "@/features/video-editor/editor-store";
import { formatFrameTimecode } from "@/lib/composition/time";
import { addImageClip } from "@/lib/composition/timeline";
import { TIMELINE_LABEL_WIDTH_PX } from "@/lib/timeline/constants";
import {
  autoScrollVelocity,
  clientXToTimelineX,
  followPlayheadScrollLeft,
  msToTimelineX,
  playheadKeyToAction,
  timelineXToMs,
} from "@/lib/timeline/playhead";

import { createTestProject } from "./helpers/project";

describe("playhead math", () => {
  it("converts pointer positions using scroll offset and zoom", () => {
    const viewport = { left: 100, scrollLeft: 400 };
    // 100 (container) + 144 (labels) is time zero at scrollLeft 0; scrolled by 400px.
    const x = clientXToTimelineX(100 + TIMELINE_LABEL_WIDTH_PX + 50, viewport);
    expect(x).toBe(450);
    expect(timelineXToMs(x, 100)).toBe(4500);
    expect(msToTimelineX(4500, 100)).toBe(450);
  });

  it("only auto-scrolls inside the edge zones", () => {
    const viewport = { left: 0, right: 1000 };
    const options = { labelWidthPx: 144, zonePx: 60, maxPxPerSecond: 1000 };
    expect(autoScrollVelocity(500, viewport, options)).toBe(0);
    expect(autoScrollVelocity(990, viewport, options)).toBeGreaterThan(0);
    expect(autoScrollVelocity(150, viewport, options)).toBeLessThan(0);
    // Faster the closer to (or beyond) the edge.
    expect(autoScrollVelocity(1200, viewport, options)).toBe(1000);
    expect(autoScrollVelocity(960, viewport, options)).toBeLessThan(
      autoScrollVelocity(995, viewport, options),
    );
    // The sticky label column is not part of the scrollable area.
    expect(autoScrollVelocity(0, viewport, options)).toBe(-1000);
  });

  it("follows the playhead only when it leaves the visible area", () => {
    const base = { scrollLeft: 0, clientWidth: 1144, maxScrollLeft: 5000 };
    expect(followPlayheadScrollLeft({ ...base, playheadX: 300 })).toBeNull();
    const ahead = followPlayheadScrollLeft({ ...base, playheadX: 1500 });
    expect(ahead).not.toBeNull();
    expect(ahead!).toBeGreaterThan(0);
    expect(followPlayheadScrollLeft({ ...base, scrollLeft: 2000, playheadX: 100 })).toBeLessThan(
      2000,
    );
    expect(followPlayheadScrollLeft({ ...base, playheadX: 100_000 })).toBe(5000);
    // Unmeasured layout (jsdom) never scrolls.
    expect(
      followPlayheadScrollLeft({ ...base, clientWidth: 0, playheadX: 900 }),
    ).toBeNull();
  });

  it("maps keys to playhead actions", () => {
    const fps = 30;
    expect(playheadKeyToAction({ key: "ArrowRight", shiftKey: false }, { fps })).toEqual({
      type: "NUDGE_PLAYHEAD",
      deltaFrames: 1,
      fps,
    });
    expect(playheadKeyToAction({ key: "ArrowLeft", shiftKey: true }, { fps })).toEqual({
      type: "NUDGE_PLAYHEAD",
      deltaFrames: -30,
      fps,
    });
    expect(playheadKeyToAction({ key: "Home", shiftKey: false }, { fps })).toEqual({
      type: "SET_PLAYHEAD",
      playheadMs: 0,
    });
    expect(playheadKeyToAction({ key: " ", shiftKey: false }, { fps })).toEqual({
      type: "TOGGLE_PLAY",
    });
    expect(playheadKeyToAction({ key: "a", shiftKey: false }, { fps })).toBeNull();
  });

  it("formats frame-accurate timecodes", () => {
    expect(formatFrameTimecode(0, 30)).toBe("00:00:00");
    expect(formatFrameTimecode(1000 / 30, 30)).toBe("00:00:01");
    expect(formatFrameTimecode(1000, 30)).toBe("00:01:00");
    expect(formatFrameTimecode(61_500, 30)).toBe("01:01:15");
    expect(formatFrameTimecode(3_600_000, 24)).toBe("01:00:00:00");
  });
});

describe("playhead store actions", () => {
  const base = createTestProject();
  const composition = addImageClip(base.composition, {
    mediaId: "media-1",
    label: "Sample image",
    trackId: "track-images",
  }).composition;
  const project = { ...base, composition };
  function wrapper({ children }: { children: ReactNode }) {
    return <EditorProvider project={project}>{children}</EditorProvider>;
  }

  it("pauses playback when seeking with pause, but not otherwise", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });
    act(() => result.current.dispatch({ type: "PLAY", playheadMs: 0 }));
    expect(result.current.state.isPlaying).toBe(true);

    act(() => result.current.dispatch({ type: "SET_PLAYHEAD", playheadMs: 500 }));
    expect(result.current.state.isPlaying).toBe(true);

    act(() =>
      result.current.dispatch({ type: "SET_PLAYHEAD", playheadMs: 700, pause: true }),
    );
    expect(result.current.state.isPlaying).toBe(false);
    expect(result.current.state.playheadMs).toBe(700);
  });

  it("steps by whole frames, clamps and pauses", () => {
    const { result } = renderHook(() => useEditor(), { wrapper });
    act(() => result.current.dispatch({ type: "PLAY", playheadMs: 0 }));
    act(() => result.current.dispatch({ type: "NUDGE_PLAYHEAD", deltaFrames: 1, fps: 30 }));
    expect(result.current.state.isPlaying).toBe(false);
    expect(result.current.state.playheadMs).toBe(33);

    act(() => result.current.dispatch({ type: "NUDGE_PLAYHEAD", deltaFrames: -10, fps: 30 }));
    expect(result.current.state.playheadMs).toBe(0);

    act(() =>
      result.current.dispatch({ type: "NUDGE_PLAYHEAD", deltaFrames: 100_000, fps: 30 }),
    );
    expect(result.current.state.playheadMs).toBe(result.current.state.durationMs);
  });
});

describe("Timeline playhead interaction", () => {
  const base = createTestProject();
  const composition = addImageClip(base.composition, {
    mediaId: "media-1",
    label: "Sample image",
    trackId: "track-images",
  }).composition;
  const project = { ...base, composition };

  beforeEach(() => {
    // jsdom has no layout: give the scroll container a stable origin.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 1000,
      bottom: 300,
      width: 1000,
      height: 300,
      toJSON: () => ({}),
    });
  });

  afterEach(() => {
    document.body.style.userSelect = "";
    document.body.style.cursor = "";
  });

  function renderTimeline() {
    return render(
      <EditorProvider project={project}>
        <Timeline />
      </EditorProvider>,
    );
  }

  // 50 px per second at 100% zoom; time zero is at x = label column width.
  const clientXForMs = (ms: number) => TIMELINE_LABEL_WIDTH_PX + (ms / 1000) * 50;
  const pointer = (clientX: number) => ({
    clientX,
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    buttons: 1,
  });

  it("seeks to the clicked ruler position, snapped to a frame", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });

    fireEvent.pointerDown(ruler, pointer(clientXForMs(1010)));
    fireEvent.pointerUp(ruler, pointer(clientXForMs(1010)));

    // 1010ms at 30fps rounds to frame 30 = 1000ms.
    expect(ruler).toHaveAttribute("aria-valuenow", "1000");
    expect(ruler).toHaveAttribute("aria-valuetext", "00:01:00");
    expect(document.querySelector("[data-timeline-timecode]")).toHaveTextContent("00:01:00");
  });

  it("scrubs continuously while dragging and shows a timestamp bubble", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });

    fireEvent.pointerDown(ruler, pointer(clientXForMs(500)));
    expect(document.body.style.userSelect).toBe("none");
    expect(document.querySelector("[data-timeline-playhead-time]")).toBeNull();

    fireEvent.pointerMove(ruler, pointer(clientXForMs(1500)));
    expect(document.querySelector("[data-timeline-playhead-time]")).toBeInTheDocument();

    fireEvent.pointerUp(ruler, pointer(clientXForMs(2000)));
    expect(ruler).toHaveAttribute("aria-valuenow", "2000");
    expect(document.querySelector("[data-timeline-playhead-time]")).toBeNull();
    expect(document.body.style.userSelect).toBe("");
  });

  it("does not jump when grabbing the handle off-centre", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });

    fireEvent.pointerDown(ruler, pointer(clientXForMs(2000)));
    fireEvent.pointerUp(ruler, pointer(clientXForMs(2000)));
    expect(ruler).toHaveAttribute("aria-valuenow", "2000");

    const grab = ruler.querySelector("[data-playhead-grab]") as HTMLElement;
    // Press 10px to the right of the playhead, then drag another 50px (1s).
    fireEvent.pointerDown(grab, pointer(clientXForMs(2000) + 10));
    expect(ruler).toHaveAttribute("aria-valuenow", "2000");
    fireEvent.pointerMove(grab, pointer(clientXForMs(2000) + 60));
    fireEvent.pointerUp(grab, pointer(clientXForMs(2000) + 60));
    expect(ruler).toHaveAttribute("aria-valuenow", "3000");
  });

  it("can drag the playhead line over the tracks", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });
    const lineGrabs = document.querySelectorAll("[data-playhead-grab]");
    const line = lineGrabs[lineGrabs.length - 1] as HTMLElement;
    expect(ruler.contains(line)).toBe(false);

    fireEvent.pointerDown(line, pointer(clientXForMs(0)));
    fireEvent.pointerMove(line, pointer(clientXForMs(1000)));
    fireEvent.pointerUp(line, pointer(clientXForMs(1000)));
    expect(ruler).toHaveAttribute("aria-valuenow", "1000");
  });

  it("clamps scrubbing to the timeline bounds", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });
    const duration = Number(ruler.getAttribute("aria-valuemax"));
    expect(duration).toBeGreaterThan(0);

    fireEvent.pointerDown(ruler, pointer(clientXForMs(100_000)));
    fireEvent.pointerUp(ruler, pointer(clientXForMs(100_000)));
    expect(ruler).toHaveAttribute("aria-valuenow", String(duration));

    fireEvent.pointerDown(ruler, pointer(0));
    fireEvent.pointerUp(ruler, pointer(0));
    expect(ruler).toHaveAttribute("aria-valuenow", "0");
  });

  it("seeks when clicking empty track space but not when clicking a clip", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });
    const audioRow = screen.getByRole("button", { name: "Audio" }).closest("div.group")!;
    const empty = audioRow.querySelector("div.relative.h-full.flex-1") as HTMLElement;

    fireEvent.pointerDown(empty, pointer(clientXForMs(2000)));
    fireEvent.click(empty, { clientX: clientXForMs(2000) });
    expect(ruler).toHaveAttribute("aria-valuenow", "2000");

    const clip = screen.getByRole("button", { name: "Sample image" });
    fireEvent.pointerDown(clip, pointer(clientXForMs(100)));
    fireEvent.pointerUp(clip, pointer(clientXForMs(100)));
    fireEvent.click(clip, { clientX: clientXForMs(100) });
    expect(ruler).toHaveAttribute("aria-valuenow", "2000");
  });

  it("supports keyboard stepping, Home/End and Space on the ruler", () => {
    renderTimeline();
    const ruler = screen.getByRole("slider", { name: "Timeline playhead" });
    const duration = Number(ruler.getAttribute("aria-valuemax"));

    fireEvent.keyDown(ruler, { key: "ArrowRight" });
    expect(ruler).toHaveAttribute("aria-valuenow", "33");
    fireEvent.keyDown(ruler, { key: "ArrowRight" });
    expect(ruler).toHaveAttribute("aria-valuenow", "67");
    fireEvent.keyDown(ruler, { key: "ArrowLeft" });
    expect(ruler).toHaveAttribute("aria-valuenow", "33");
    fireEvent.keyDown(ruler, { key: "ArrowRight", shiftKey: true });
    expect(ruler).toHaveAttribute("aria-valuenow", "1033");
    fireEvent.keyDown(ruler, { key: "End" });
    expect(ruler).toHaveAttribute("aria-valuenow", String(duration));
    fireEvent.keyDown(ruler, { key: "Home" });
    expect(ruler).toHaveAttribute("aria-valuenow", "0");
  });
});
