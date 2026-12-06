import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { MediaLibraryPanel } from "@/components/media/media-library-panel";
import { PlatformContext } from "@/components/providers/platform-context";
import { WorkspaceContext } from "@/components/providers/workspace-context";
import { ProjectsProvider } from "@/features/projects/projects-provider";
import { EditorProvider } from "@/features/video-editor/editor-store";
import type { PlatformService } from "@/types";

import { createMediaReference, createTestProject } from "./helpers/project";

function makePlatformMock(): PlatformService {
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
    },
    getAppInfo: vi.fn(async () => ({ name: "Easy Editing", version: "0.1.0" })),
  };
}

function renderLibrary() {
  const project = createTestProject({
    mediaItems: [
      createMediaReference("vid-1", "video", { name: "clip.mp4" }),
      createMediaReference("img-1", "image", { name: "photo.png" }),
      createMediaReference("aud-1", "audio", { name: "track.mp3" }),
    ],
  });
  const platform = makePlatformMock();

  return render(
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
            <MediaLibraryPanel project={project} className="flex flex-col" />
          </EditorProvider>
        </ProjectsProvider>
      </WorkspaceContext.Provider>
    </PlatformContext.Provider>,
  );
}

describe("MediaLibraryPanel category tabs", () => {
  it("filters the library by All, Videos, Images and Audio", async () => {
    const user = userEvent.setup();
    renderLibrary();

    const tabs = screen.getByRole("tablist", { name: "Media categories" });
    expect(within(tabs).getByRole("tab", { name: /All/i })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTitle("clip.mp4 — Available")).toBeInTheDocument();
    expect(screen.getByTitle("photo.png — Available")).toBeInTheDocument();
    expect(screen.getByTitle("track.mp3 — Available")).toBeInTheDocument();

    await user.click(within(tabs).getByRole("tab", { name: /Videos/i }));
    expect(screen.getByTitle("clip.mp4 — Available")).toBeInTheDocument();
    expect(screen.queryByTitle("photo.png — Available")).not.toBeInTheDocument();
    expect(screen.queryByTitle("track.mp3 — Available")).not.toBeInTheDocument();

    await user.click(within(tabs).getByRole("tab", { name: /Images/i }));
    expect(screen.getByTitle("photo.png — Available")).toBeInTheDocument();
    expect(screen.queryByTitle("clip.mp4 — Available")).not.toBeInTheDocument();
    expect(screen.queryByTitle("track.mp3 — Available")).not.toBeInTheDocument();

    await user.click(within(tabs).getByRole("tab", { name: /Audio/i }));
    expect(screen.getByTitle("track.mp3 — Available")).toBeInTheDocument();
    expect(screen.queryByTitle("clip.mp4 — Available")).not.toBeInTheDocument();
    expect(screen.queryByTitle("photo.png — Available")).not.toBeInTheDocument();

    await user.click(within(tabs).getByRole("tab", { name: /All/i }));
    expect(screen.getByTitle("clip.mp4 — Available")).toBeInTheDocument();
    expect(screen.getByTitle("photo.png — Available")).toBeInTheDocument();
    expect(screen.getByTitle("track.mp3 — Available")).toBeInTheDocument();
  });

  it("scopes the Import file picker accept list to the active category tab", async () => {
    const user = userEvent.setup();
    renderLibrary();

    const tabs = screen.getByRole("tablist", { name: "Media categories" });
    const importInput = () => screen.getByLabelText(/Import .* files/i);

    expect(importInput()).toHaveAttribute(
      "accept",
      expect.stringContaining(".mp4"),
    );
    expect(importInput()).toHaveAttribute(
      "accept",
      expect.stringContaining(".png"),
    );
    expect(importInput()).toHaveAttribute(
      "accept",
      expect.stringContaining(".mp3"),
    );

    await user.click(within(tabs).getByRole("tab", { name: /Videos/i }));
    expect(importInput()).toHaveAttribute("accept", expect.stringContaining(".mp4"));
    expect(importInput().getAttribute("accept")).not.toContain(".png");
    expect(importInput().getAttribute("accept")).not.toContain(".mp3");
    expect(importInput()).toHaveAccessibleName("Import video files");

    await user.click(within(tabs).getByRole("tab", { name: /Images/i }));
    expect(importInput()).toHaveAttribute("accept", expect.stringContaining(".png"));
    expect(importInput().getAttribute("accept")).not.toContain(".mp4");
    expect(importInput().getAttribute("accept")).not.toContain(".mp3");
    expect(importInput()).toHaveAccessibleName("Import image files");

    await user.click(within(tabs).getByRole("tab", { name: /Audio/i }));
    expect(importInput()).toHaveAttribute("accept", expect.stringContaining(".mp3"));
    expect(importInput().getAttribute("accept")).not.toContain(".mp4");
    expect(importInput().getAttribute("accept")).not.toContain(".png");
    expect(importInput()).toHaveAccessibleName("Import audio files");

    await user.click(within(tabs).getByRole("tab", { name: /All/i }));
    expect(importInput()).toHaveAccessibleName("Import media files");
    expect(importInput().getAttribute("accept")).toContain(".mp4");
    expect(importInput().getAttribute("accept")).toContain(".png");
    expect(importInput().getAttribute("accept")).toContain(".mp3");
  });
});
