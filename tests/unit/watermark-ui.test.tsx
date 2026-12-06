import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { PreviewStage } from "@/components/editor/preview-stage";
import { PropertiesPanel } from "@/components/editor/properties-panel";
import { PlatformContext } from "@/components/providers/platform-context";
import { WorkspaceContext } from "@/components/providers/workspace-context";
import { BatchWatermarkDialog } from "@/components/watermark/batch-watermark-dialog";
import { ProjectsProvider } from "@/features/projects/projects-provider";
import { EditorProvider, useEditor } from "@/features/video-editor/editor-store";
import { addImageClip } from "@/lib/composition/timeline";
import type { PlatformService } from "@/types";
import type { ExportFormat } from "@/types/export";

import { MemoryFileService } from "./helpers/memory-file-service";
import { createMediaReference, createTestProject } from "./helpers/project";

function makePlatform(
  files = new MemoryFileService(),
  exportsOverride?: PlatformService["exports"],
): PlatformService {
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
    files,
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
      createPreviewUrl: vi.fn(async () => "blob:mock-watermark"),
      releasePreviewUrl: vi.fn(),
      checkAvailability: vi.fn(async () => "available" as const),
      revealInFolder: vi.fn(async () => false),
    },
    exports: exportsOverride ?? {
      isAvailable: () => false,
      start: vi.fn(async () => ({ jobId: "job-1" })),
    },
    getAppInfo: vi.fn(async () => ({ name: "Easy Editing", version: "0.1.0" })),
  };
}

function WatermarkHarness({ platform }: { platform: PlatformService }) {
  const base = createTestProject({
    mediaItems: [
      createMediaReference("img-1", "image"),
      createMediaReference("logo-1", "image", { name: "brand.png" }),
    ],
  });
  const comp = addImageClip(base.composition, {
    mediaId: "img-1",
    label: "Background Scene",
    trackId: "track-images",
    durationMs: 5000,
  }).composition;
  const project = { ...base, composition: comp };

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
            <InnerWatermarkHarness project={project} />
          </EditorProvider>
        </ProjectsProvider>
      </WorkspaceContext.Provider>
    </PlatformContext.Provider>
  );
}

function InnerWatermarkHarness({
  project,
}: {
  project: ReturnType<typeof createTestProject>;
}) {
  const { dispatch } = useEditor();
  return (
    <div>
      <button
        type="button"
        onClick={() => dispatch({ type: "SELECT_TOOL", tool: "watermark" })}
      >
        Open Watermark Tool
      </button>
      <PreviewStage project={project} aspectRatio={16 / 9} />
      <PropertiesPanel project={project} resolution={{ width: 1920, height: 1080 }} />
    </div>
  );
}

describe("Watermark inspector, preview, presets, and batch UI", () => {
  it("adds text and image watermarks, renders them in PreviewStage, and saves presets", async () => {
    const user = userEvent.setup();
    const platform = makePlatform();
    render(<WatermarkHarness platform={platform} />);

    await user.click(screen.getByRole("button", { name: "Open Watermark Tool" }));

    // Add text watermark
    await user.click(screen.getByRole("button", { name: "Text" }));
    const textInput = screen.getByLabelText("Watermark text");
    fireEvent.change(textInput, { target: { value: "Copyright 2026" } });

    expect(
      within(screen.getByLabelText("Composition preview")).getByText("Copyright 2026"),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Resize watermark Text Watermark")).toBeInTheDocument();

    // Save preset
    await user.type(screen.getByLabelText("New preset name"), "My Brand Text");
    await user.click(screen.getByRole("button", { name: "Save watermark preset" }));
    await waitFor(() => {
      expect(screen.getByText(/Saved preset "My Brand Text"/)).toBeInTheDocument();
    });

    // Add logo watermark alongside text watermark (multiple layers)
    await user.click(screen.getByRole("button", { name: "Logo" }));
    expect(screen.getByText("Watermark layers (2)")).toBeInTheDocument();
  });

  it("renders BatchWatermarkDialog with video selection and progress", async () => {
    const user = userEvent.setup();
    const platform = makePlatform(new MemoryFileService(), {
      isAvailable: () => true,
      getCapabilities: vi.fn(async () => ({
        available: true,
        ffmpegInstalled: true,
        ffprobeInstalled: true,
        supportedFormats: ["mp4", "mov", "webm"] satisfies ExportFormat[],
      })),
      start: vi.fn(async () => ({ jobId: "batch-job-1" })),
      getProgress: vi.fn(async () => ({
        jobId: "batch-job-1",
        stage: "Completed",
        percent: 100,
        completed: true,
        outputPath: "browser://opfs/VideoStudio/Exports/Batch/sample-watermarked.mp4",
      })),
    });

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
          <BatchWatermarkDialog open onOpenChange={() => undefined} />
        </WorkspaceContext.Provider>
      </PlatformContext.Provider>,
    );

    const fileInput = screen.getByLabelText("Select local videos for batch watermarking");
    const videoFile = new File([new Uint8Array([1, 2, 3])], "sample.mp4", {
      type: "video/mp4",
    });
    await user.upload(fileInput, videoFile);
    expect(screen.getByText("sample.mp4")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Start batch" }));
    await waitFor(() => {
      expect(screen.getByText(/Finished: 1 completed, 0 failed, 0 cancelled/)).toBeInTheDocument();
    });
  });
});
