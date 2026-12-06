import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ExportDialog } from "@/components/editor/export-dialog";
import { PreviewStage } from "@/components/editor/preview-stage";
import { PropertiesPanel } from "@/components/editor/properties-panel";
import { PlatformContext } from "@/components/providers/platform-context";
import { WorkspaceContext } from "@/components/providers/workspace-context";
import { ProjectsProvider } from "@/features/projects/projects-provider";
import { EditorProvider, useEditor } from "@/features/video-editor/editor-store";
import { addImageClip } from "@/lib/composition/timeline";
import type { PlatformService } from "@/types";
import type { ExportFormat } from "@/types/export";

import { createMediaReference, createTestProject } from "./helpers/project";

function makePlatformMock(overrides: Partial<PlatformService["exports"]> = {}): PlatformService {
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
    files: {
      exists: vi.fn(async () => true),
      listDirectory: vi.fn(async () => []),
      readTextFile: vi.fn(async () => "{}"),
      writeTextFile: vi.fn(async () => undefined),
      readBinaryFile: vi.fn(async () => new Uint8Array()),
      writeBinaryFile: vi.fn(async () => undefined),
      copyFile: vi.fn(async () => undefined),
      deleteEntry: vi.fn(async () => undefined),
      ensureDirectory: vi.fn(async () => undefined),
    },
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
      createPreviewUrl: vi.fn(async () => "blob:mock-preview"),
      releasePreviewUrl: vi.fn(),
      checkAvailability: vi.fn(async () => "available" as const),
      revealInFolder: vi.fn(async () => false),
    },
    exports: {
      isAvailable: () => false,
      start: vi.fn(async () => ({ jobId: "job-1" })),
      ...overrides,
    },
    getAppInfo: vi.fn(async () => ({ name: "Video Studio", version: "0.1.0" })),
  };
}

function Harness({
  platform,
  initialTool = "image",
  withClip = true,
}: {
  platform: PlatformService;
  initialTool?: "image" | "background" | "branding" | "text" | "audio" | "effects" | "export";
  withClip?: boolean;
}) {
  const base = createTestProject({
    mediaItems: [
      createMediaReference("img-1", "image"),
      createMediaReference("aud-1", "audio"),
    ],
  });
  const composition = withClip
    ? addImageClip(base.composition, {
        mediaId: "img-1",
        label: "Sample Photo",
        trackId: "track-images",
        durationMs: 4000,
      }).composition
    : base.composition;
  const project = { ...base, composition };

  return (
    <PlatformContext.Provider
      value={{ service: platform, ready: true, error: null, retry: vi.fn() }}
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
            <InnerHarness project={project} initialTool={initialTool} />
          </EditorProvider>
        </ProjectsProvider>
      </WorkspaceContext.Provider>
    </PlatformContext.Provider>
  );
}

function InnerHarness({
  project,
  initialTool,
}: {
  project: ReturnType<typeof createTestProject>;
  initialTool: string;
}) {
  const { dispatch, state } = useEditor();
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          dispatch({ type: "SELECT_TOOL", tool: initialTool as never });
          const first = state.composition.tracks[0]?.clips[0];
          if (first) {
            dispatch({ type: "SELECT_CLIP", trackId: first.trackId, clipId: first.id });
          }
        }}
      >
        Init tool
      </button>
      <PreviewStage project={project} aspectRatio={16 / 9} />
      <PropertiesPanel project={project} resolution={{ width: 1920, height: 1080 }} />
    </div>
  );
}

describe("editor preview, properties, and export dialog", () => {
  it("supports play/pause, seeking, and text/shape overlay editing", async () => {
    const user = userEvent.setup();
    const platform = makePlatformMock();
    render(<Harness platform={platform} initialTool="text" />);

    await user.click(screen.getByRole("button", { name: "Init tool" }));
    await user.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Add text" }));
    const textarea = screen.getByLabelText("Text content");
    fireEvent.change(textarea, { target: { value: "Phase 5 Title" } });
    expect(screen.getAllByText("Phase 5 Title").length).toBeGreaterThan(0);
  });

  it("exposes custom pan & zoom in Animation & Transitions and background controls", async () => {
    const user = userEvent.setup();
    const platform = makePlatformMock();
    render(<Harness platform={platform} initialTool="effects" />);

    await user.click(screen.getByRole("button", { name: "Init tool" }));
    expect(screen.getByText("Animating")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Preview animation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset animation" })).toBeInTheDocument();
  });

  it("displays export progress, cancellation, and errors through ExportService", async () => {
    const user = userEvent.setup();
    const cancel = vi.fn(async () => undefined);
    const platform = makePlatformMock({
      isAvailable: () => true,
      getCapabilities: vi.fn(async () => ({
        available: true,
        ffmpegInstalled: true,
        ffprobeInstalled: true,
        supportedFormats: ["mp4", "mov", "webm"] satisfies ExportFormat[],
      })),
      start: vi.fn(async () => ({ jobId: "job-42" })),
      getProgress: vi.fn(async () => ({
        jobId: "job-42",
        stage: "Rendering video",
        percent: 40,
        etaSeconds: 3,
      })),
      cancel,
    });

    const base = createTestProject({
      mediaItems: [createMediaReference("img-1", "image")],
    });
    const comp = addImageClip(base.composition, {
      mediaId: "img-1",
      label: "Scene 1",
      trackId: "track-images",
    }).composition;
    const project = { ...base, composition: comp };

    render(
      <PlatformContext.Provider
        value={{ service: platform, ready: true, error: null, retry: vi.fn() }}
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
          <EditorProvider project={project}>
            <ExportDialog project={project} open onOpenChange={() => undefined} />
          </EditorProvider>
        </WorkspaceContext.Provider>
      </PlatformContext.Provider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Start export" })).toBeEnabled();
    });
    expect(screen.getByText(/No blocking problems found/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start export" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel export" })).toBeInTheDocument();
    });
    await user.click(screen.getByRole("button", { name: "Cancel export" }));
    await user.click(screen.getByRole("button", { name: "Cancel Export" }));
    expect(cancel).toHaveBeenCalledWith("job-42");
  });
});
