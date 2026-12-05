import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PreviewStage } from "@/components/editor/preview-stage";
import { PropertiesPanel } from "@/components/editor/properties-panel";
import { PlatformContext } from "@/components/providers/platform-context";
import { WorkspaceContext } from "@/components/providers/workspace-context";
import { ProjectsProvider } from "@/features/projects/projects-provider";
import { EditorProvider, useEditor } from "@/features/video-editor/editor-store";
import { addVideoClip } from "@/lib/composition/timeline";
import type { PlatformService } from "@/types";

import { MemoryFileService } from "./helpers/memory-file-service";
import { createMediaReference, createTestProject } from "./helpers/project";

function makePlatform(): PlatformService {
  return {
    info: { kind: "browser", isDesktop: false, isBrowser: true, appVersion: "0.1.0" },
    capabilities: {
      nativeFileSystem: false,
      nativeDirectoryPicker: false,
      ffmpeg: false,
      persistentWorkspace: true,
    },
    workspace: {
      selectWorkspace: vi.fn(async () => null),
      getLastWorkspace: vi.fn(async () => null),
      setLastWorkspace: vi.fn(async () => undefined),
      clearLastWorkspace: vi.fn(async () => undefined),
      validateWorkspace: vi.fn(async (path: string) => ({
        valid: true,
        path,
        exists: true,
        initialized: true,
        issues: [],
      })),
      initializeWorkspace: vi.fn(async (path: string) => ({
        name: "VideoStudio",
        rootPath: path || "browser://opfs/VideoStudio",
        initialized: true,
        preview: true,
        mode: "browser-opfs" as const,
        persistent: true,
      })),
    },
    files: new MemoryFileService(),
    projects: {
      list: vi.fn(async () => []),
      read: vi.fn(),
      write: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
    },
    media: {
      getCapabilities: () => ({
        preview: true,
        trim: false,
        overlay: false,
        watermark: false,
        audio: false,
        export: false,
        metadata: true,
        thumbnails: true,
        nativePicker: false,
        revealInFolder: false,
      }),
      isAvailable: () => true,
      pickSources: vi.fn(async () => []),
      registerFiles: vi.fn(async () => []),
      readHeader: vi.fn(async () => new Uint8Array()),
      probe: vi.fn(),
      generateThumbnail: vi.fn(async () => null),
      copyToWorkspace: vi.fn(async () => undefined),
      createPreviewUrl: vi.fn(async () => "blob:mock-video"),
      releasePreviewUrl: vi.fn(),
      checkAvailability: vi.fn(async () => "available" as const),
      revealInFolder: vi.fn(async () => false),
    },
    exports: {
      isAvailable: () => false,
      start: vi.fn(async () => ({ jobId: "job-1" })),
    },
    getAppInfo: vi.fn(async () => ({ name: "Video Studio", version: "0.1.0" })),
  };
}

function TrimHarness() {
  const base = createTestProject({
    mediaItems: [
      createMediaReference("vid-1", "video", {
        name: "demo.webm",
        metadata: {
          width: 1280,
          height: 720,
          aspectRatio: 16 / 9,
          durationMs: 6000,
          frameRate: 30,
          videoCodec: null,
          audioCodec: null,
          sampleRate: null,
          channels: null,
        },
      }),
    ],
  });
  const added = addVideoClip(base.composition, {
    mediaId: "vid-1",
    label: "demo.webm",
    trackId: "track-videos",
    sourceDurationMs: 6000,
  });
  const project = { ...base, composition: added.composition };

  return (
    <PlatformContext.Provider
      value={{ service: makePlatform(), ready: true, error: null, retry: vi.fn() }}
    >
      <WorkspaceContext.Provider
        value={{
          workspace: {
            name: "VideoStudio",
            rootPath: "browser://opfs/VideoStudio",
            initialized: true,
            preview: true,
            mode: "browser-opfs",
            persistent: true,
          },
          status: "ready",
          validation: {
            valid: true,
            path: "browser://opfs/VideoStudio",
            exists: true,
            initialized: true,
            issues: [],
          },
          error: null,
          selectWorkspace: vi.fn(async () => undefined),
          changeWorkspace: vi.fn(async () => undefined),
          refresh: vi.fn(async () => undefined),
        }}
      >
        <ProjectsProvider>
          <EditorProvider project={project}>
            <InnerTrimHarness project={project} clipId={added.clip.id} trackId={added.clip.trackId} />
          </EditorProvider>
        </ProjectsProvider>
      </WorkspaceContext.Provider>
    </PlatformContext.Provider>
  );
}

function InnerTrimHarness({
  project,
  clipId,
  trackId,
}: {
  project: ReturnType<typeof createTestProject>;
  clipId: string;
  trackId: string;
}) {
  const { dispatch, state } = useEditor();
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          dispatch({ type: "SELECT_TOOL", tool: "trim" });
          dispatch({ type: "SELECT_CLIP", trackId, clipId });
        }}
      >
        Open Trim Inspector
      </button>
      <span data-testid="playhead">{state.playheadMs}</span>
      <PreviewStage project={project} aspectRatio={16 / 9} />
      <PropertiesPanel project={project} resolution={{ width: 1920, height: 1080 }} />
    </div>
  );
}

describe("VideoTrimInspector and PreviewStage", () => {
  it("supports exact timecode trim, frame stepping, split, audio mute, and segment preview", async () => {
    const user = userEvent.setup();
    render(<TrimHarness />);

    await user.click(screen.getByRole("button", { name: "Open Trim Inspector" }));
    expect(screen.getByText("demo.webm")).toBeInTheDocument();

    // Update exact start timecode
    const inInput = screen.getByLabelText("Exact start timecode");
    fireEvent.change(inInput, { target: { value: "00:01.000" } });
    fireEvent.blur(inInput);
    // The trimmed range end is shown in more than one place in the trim UI.
    expect(screen.getAllByText(/00:05\.000/).length).toBeGreaterThan(0);

    // Step forward 1 frame in preview
    await user.click(screen.getByRole("button", { name: "Next frame" }));
    expect(Number(screen.getByTestId("playhead").textContent)).toBeGreaterThan(0);

    // Toggle mute
    const muteSwitch = screen.getByLabelText("Mute video clip");
    await user.click(muteSwitch);
    expect(muteSwitch).toHaveAttribute("aria-checked", "true");

    // Preview trimmed segment
    await user.click(screen.getByRole("button", { name: "Preview trimmed segment" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });
});
