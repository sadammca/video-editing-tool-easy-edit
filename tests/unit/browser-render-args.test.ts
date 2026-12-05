import { describe, expect, it } from "vitest";

import {
  BROWSER_FONT_PATH,
  browserRenderLoadWarning,
  logHasAudioStream,
  markVideoClipsWithoutAudio,
  parseFfmpegLogTimeMs,
  prepareBrowserFfmpegArgs,
} from "@/lib/export/browser-render-args";
import { buildRenderPlan } from "@/lib/export/render-plan";
import { addAudioClip, addImageClip, addTextClip, addVideoClip } from "@/lib/composition/timeline";

import { createMediaReference, createTestComposition } from "./helpers/project";

const media = [
  createMediaReference("img-1", "image"),
  createMediaReference("aud-1", "audio"),
];

function compositionWithTextImageAudio(format: "mp4" | "webm" = "mp4") {
  let comp = createTestComposition();
  comp = addImageClip(comp, {
    mediaId: "img-1",
    label: "One",
    trackId: "track-images",
    durationMs: 3000,
  }).composition;
  comp = addImageClip(comp, {
    mediaId: "img-1",
    label: "One again",
    trackId: "track-images",
    durationMs: 3000,
  }).composition;
  comp = addTextClip(comp, {
    trackId: "track-text",
    text: "Hello: browser",
    startMs: 0,
    durationMs: 2000,
  }).composition;
  comp = addAudioClip(comp, {
    mediaId: "aud-1",
    label: "Track",
    trackId: "track-audio",
    sourceDurationMs: 6000,
  }).composition;
  return { ...comp, exportSettings: { ...comp.exportSettings, format } };
}

describe("browser render args", () => {
  it("leaves the desktop plan unchanged when no browser options are passed", () => {
    const plan = buildRenderPlan({
      composition: compositionWithTextImageAudio(),
      mediaItems: media,
      outputPath: "/workspace/Exports/out.mp4",
      workspaceRoot: "/workspace",
    });
    expect(plan.filterComplex).not.toContain("fontfile=");
    expect(plan.ffmpegArgs).not.toContain("-preset");
    expect(plan.ffmpegArgs.slice(0, 4)).toEqual(["-y", "-progress", "pipe:1", "-nostats"]);
  });

  it("adds fontfile to drawtext and -preset for libx264 when requested", () => {
    const plan = buildRenderPlan({
      composition: compositionWithTextImageAudio(),
      mediaItems: media,
      outputPath: "out.mp4",
      workspaceRoot: "/workspace",
      fontFile: BROWSER_FONT_PATH,
      x264Preset: "veryfast",
    });
    const drawtexts = plan.filterComplex.match(/drawtext=/g) ?? [];
    const fontfiles = plan.filterComplex.match(/fontfile='\/fonts\/font\.ttf'/g) ?? [];
    expect(drawtexts.length).toBeGreaterThan(0);
    expect(fontfiles).toHaveLength(drawtexts.length);
    const presetIndex = plan.ffmpegArgs.indexOf("-preset");
    expect(plan.ffmpegArgs[presetIndex + 1]).toBe("veryfast");
    expect(plan.ffmpegArgs[plan.ffmpegArgs.length - 1]).toBe("out.mp4");
  });

  it("does not add -preset for VP9 WebM output", () => {
    const plan = buildRenderPlan({
      composition: compositionWithTextImageAudio("webm"),
      mediaItems: media,
      outputPath: "out.webm",
      workspaceRoot: "/workspace",
      x264Preset: "veryfast",
    });
    expect(plan.videoCodec).toBe("libvpx-vp9");
    expect(plan.ffmpegArgs).not.toContain("-preset");
  });

  it("rewrites input paths to virtual names and strips native progress flags", () => {
    const plan = buildRenderPlan({
      composition: compositionWithTextImageAudio(),
      mediaItems: media,
      outputPath: "out.mp4",
      workspaceRoot: "browser://opfs/VideoStudio",
      fontFile: BROWSER_FONT_PATH,
      x264Preset: "veryfast",
    });
    expect(plan.inputs.length).toBe(3);

    const { args, virtualNames } = prepareBrowserFfmpegArgs(plan.ffmpegArgs, plan.inputs);
    expect(virtualNames).toEqual(["in_0.bin", "in_1.bin", "in_2.bin"]);
    expect(
      prepareBrowserFfmpegArgs(
        ["-i", "browser://opfs/VideoStudio/Imports/clip.MP4", "out.mp4"],
        [{ mediaId: "v", path: "browser://opfs/VideoStudio/Imports/clip.MP4", kind: "video" }],
      ).args,
    ).toEqual(["-i", "in_0.mp4", "out.mp4"]);
    expect(args).not.toContain("-progress");
    expect(args).not.toContain("pipe:1");
    expect(args).not.toContain("-nostats");
    for (const input of plan.inputs) {
      expect(args).not.toContain(input.path);
    }
    const inputArgs = args.flatMap((token, i) => (token === "-i" ? [args[i + 1]] : []));
    expect(inputArgs).toEqual(virtualNames);
    expect(args).toContain("-preset");
    expect(args[args.length - 1]).toBe("out.mp4");
  });

  it("rejects arg lists whose -i tokens do not match the plan inputs", () => {
    expect(() =>
      prepareBrowserFfmpegArgs(["-i", "/other.png", "out.mp4"], [
        { mediaId: "img-1", path: "/workspace/a.png", kind: "image" },
      ]),
    ).toThrow(/does not match/);
  });

  it("parses time= from FFmpeg stats lines", () => {
    expect(
      parseFfmpegLogTimeMs("frame=  120 fps= 12 q=28.0 size=512kB time=00:00:04.00 bitrate=1048kbits/s"),
    ).toBe(4000);
    expect(parseFfmpegLogTimeMs("time=01:02:03.50")).toBe(3_723_500);
    expect(parseFfmpegLogTimeMs("time=-577014:32:22.77")).toBeNull();
    expect(parseFfmpegLogTimeMs("Input #0, png_pipe")).toBeNull();
  });

  it("warns (without blocking) about heavy browser renders", () => {
    expect(browserRenderLoadWarning(1920, 1080, 40_000)).toBeNull();
    expect(browserRenderLoadWarning(3840, 2160, 10_000)).toMatch(/heavy render/);
    expect(browserRenderLoadWarning(1280, 720, 6 * 60_000)).toMatch(/heavy render/);
  });
});

describe("silent video probing helpers", () => {
  it("detects an audio stream in ffmpeg -i output", () => {
    expect(
      logHasAudioStream([
        "Input #0, matroska,webm, from 'in_0.webm':",
        "  Stream #0:0(eng): Video: vp8, yuv420p(progressive), 320x240",
        "  Stream #0:1(eng): Audio: opus, 48000 Hz, stereo, fltp (default)",
      ]),
    ).toBe(true);
  });

  it("reports no audio when only a video stream is listed", () => {
    expect(
      logHasAudioStream([
        "Input #0, matroska,webm, from 'in_0.webm':",
        "  Stream #0:0: Video: vp8, yuv420p(progressive), 320x240, SAR 1:1 DAR 4:3",
      ]),
    ).toBe(false);
  });

  it("flags only the video clips of the silent media", () => {
    const composition = addVideoClip(createTestComposition(), {
      mediaId: "vid-1",
      label: "silent.webm",
      trackId: "track-videos",
      sourceDurationMs: 3000,
    }).composition;
    const marked = markVideoClipsWithoutAudio(composition, new Set(["vid-1"]));
    const clips = marked.tracks.flatMap((track) => track.clips).filter((clip) => clip.type === "video");
    expect(clips).toHaveLength(1);
    expect(clips[0]).toMatchObject({ hasAudioStream: false });
    expect(markVideoClipsWithoutAudio(composition, new Set())).toBe(composition);
  });

  it("builds a plan without a video audio reference once the clip is flagged silent", () => {
    const base = addVideoClip(createTestComposition(), {
      mediaId: "vid-1",
      label: "silent.webm",
      trackId: "track-videos",
      sourceDurationMs: 3000,
    }).composition;
    const items = [createMediaReference("vid-1", "video")];
    const args = (composition: typeof base) =>
      buildRenderPlan({
        composition,
        mediaItems: items,
        workspaceRoot: "/workspace",
        outputPath: "out.mp4",
      });
    expect(args(base).filterComplex).toContain("[0:a]");
    const silentPlan = args(markVideoClipsWithoutAudio(base, new Set(["vid-1"])));
    expect(silentPlan.filterComplex).not.toContain("[0:a]");
    expect(silentPlan.hasAudio).toBe(false);
  });
});
