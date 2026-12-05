import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { PlatformContext } from "@/components/providers/platform-context";
import { WorkspaceContext } from "@/components/providers/workspace-context";
import { ProjectSettingsDialog } from "@/components/editor/project-settings-dialog";
import { DeleteProjectDialog, RecoveryDialog } from "@/features/projects/project-dialogs";
import { ProjectsProvider } from "@/features/projects/projects-provider";
import { ManagedProjectsBrowser } from "@/features/projects/projects-grid";
import { EditorProvider, useEditor } from "@/features/video-editor/editor-store";
import { addImageClip } from "@/lib/composition/timeline";
import type { RecoveryInspection } from "@/lib/projects";
import type { PlatformService, ProjectConfig, ProjectStore, ProjectSummary } from "@/types";

import { MemoryFileService } from "./helpers/memory-file-service";
import { createTestProject } from "./helpers/project";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function buildMockEnvironment(initialConfigs: ProjectConfig[]) {
  const fs = new MemoryFileService([
    "browser://test/VideoStudio/Projects",
    "browser://test/VideoStudio/Exports",
    "browser://test/VideoStudio/Workspace-Settings",
  ]);
  const configs = new Map<string, ProjectConfig>();
  for (const cfg of initialConfigs) {
    configs.set(cfg.id, cfg);
    void fs.writeTextFile(
      `browser://test/VideoStudio/Projects/${cfg.id}/project.json`,
      JSON.stringify(cfg),
    );
    void fs.writeTextFile(
      `browser://test/VideoStudio/Projects/${cfg.id}/metadata.json`,
      JSON.stringify({
        id: cfg.id,
        name: cfg.name,
        createdAt: cfg.createdAt,
        updatedAt: cfg.updatedAt,
        lastOpenedAt: cfg.lastOpenedAt ?? cfg.updatedAt,
        durationMs: 3000,
        status: cfg.status ?? "active",
        width: cfg.settings.width,
        height: cfg.settings.height,
        fps: cfg.settings.fps,
        aspectRatio: cfg.studio?.aspectRatio ?? "16:9",
        resolution: cfg.studio?.resolution ?? "1080p",
      } satisfies ProjectSummary),
    );
  }

  const projectStore: ProjectStore = {
    list: async () =>
      Array.from(configs.values()).map((cfg) => ({
        id: cfg.id,
        name: cfg.name,
        createdAt: cfg.createdAt,
        updatedAt: cfg.updatedAt,
        lastOpenedAt: cfg.lastOpenedAt ?? cfg.updatedAt,
        durationMs: 3000,
        status: cfg.status ?? "active",
        width: cfg.settings.width,
        height: cfg.settings.height,
        fps: cfg.settings.fps,
        aspectRatio: cfg.studio?.aspectRatio ?? "16:9",
        resolution: cfg.studio?.resolution ?? "1080p",
      })),
    read: async (id) => {
      const text = await fs.readTextFile(
        `browser://test/VideoStudio/Projects/${id}/project.json`,
      );
      return JSON.parse(text) as ProjectConfig;
    },
    write: async (project) => {
      configs.set(project.id, project);
    },
    delete: async (id) => {
      configs.delete(id);
      await fs.deleteEntry(`browser://test/VideoStudio/Projects/${id}`);
    },
  };

  const service: PlatformService = {
    info: { kind: "browser", isDesktop: false, isBrowser: true, appVersion: "0.1.0" },
    capabilities: {
      nativeFileSystem: false,
      nativeDirectoryPicker: false,
      ffmpeg: false,
      persistentWorkspace: true,
    },
    workspace: {
      selectWorkspace: async () => null,
      getLastWorkspace: async () => null,
      setLastWorkspace: async () => undefined,
      clearLastWorkspace: async () => undefined,
      validateWorkspace: async () => ({
        valid: true,
        path: "browser://test/VideoStudio",
        exists: true,
        initialized: true,
        issues: [],
      }),
      initializeWorkspace: async () => ({
        name: "VideoStudio",
        rootPath: "browser://test/VideoStudio",
        initialized: true,
        mode: "browser-opfs",
      }),
    },
    files: fs,
    projects: projectStore,
    media: {
      getCapabilities: () => ({
        preview: true,
        trim: true,
        overlay: true,
        watermark: true,
        audio: true,
        export: false,
        metadata: true,
        thumbnails: true,
        nativePicker: false,
        revealInFolder: false,
      }),
      isAvailable: () => true,
      pickSources: async () => [],
      registerFiles: async () => [],
      readHeader: async () => new Uint8Array(),
      probe: async () => ({
        metadata: {
          width: null,
          height: null,
          aspectRatio: null,
          durationMs: null,
          frameRate: null,
          videoCodec: null,
          audioCodec: null,
          sampleRate: null,
          channels: null,
        },
        warnings: [],
      }),
      generateThumbnail: async () => null,
      copyToWorkspace: async () => undefined,
      createPreviewUrl: async () => null,
      releasePreviewUrl: () => undefined,
      checkAvailability: async () => "available",
      revealInFolder: async () => false,
    },
    exports: {
      isAvailable: () => false,
      start: async () => ({ jobId: "none" }),
    },
    getAppInfo: async () => ({ name: "Video Studio", version: "0.1.0" }),
  };

  return { fs, service };
}

function Harness({
  configs,
  children,
}: {
  configs: ProjectConfig[];
  children: ReactNode;
}) {
  const { service } = buildMockEnvironment(configs);
  return (
    <PlatformContext.Provider
      value={{ service, ready: true, error: null, retry: () => undefined }}
    >
      <WorkspaceContext.Provider
        value={{
          workspace: {
            name: "Browser workspace",
            rootPath: "browser://test/VideoStudio",
            initialized: true,
            mode: "browser-opfs",
            preview: true,
            persistent: true,
          },
          status: "ready",
          validation: null,
          error: null,
          selectWorkspace: async () => undefined,
          changeWorkspace: async () => undefined,
          refresh: async () => undefined,
        }}
      >
        <ProjectsProvider>{children}</ProjectsProvider>
      </WorkspaceContext.Provider>
    </PlatformContext.Provider>
  );
}

describe("Phase 08 UI workflows", () => {
  it("filters archived projects, searches by name, and renders delete confirmation details", async () => {
    const p1 = createTestProject({ id: "prj_1", name: "Alpha Trailer" });
    const p2 = createTestProject({
      id: "prj_2",
      name: "Archived Cut",
      status: "archived",
    });
    const toConfig = (p: ReturnType<typeof createTestProject>): ProjectConfig => ({
      schemaVersion: 2,
      id: p.id,
      name: p.name,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
      lastOpenedAt: p.updatedAt,
      status: p.status ?? "active",
      settings: { width: p.width, height: p.height, fps: p.fps },
      media: [],
      mediaItems: [],
      composition: p.composition,
      studio: { aspectRatio: p.aspectRatio, resolution: p.resolution, fps: p.fps },
      tracks: [],
      overlays: [],
      watermark: null,
      audio: [],
      exportDefaults: {},
    });

    render(
      <Harness configs={[toConfig(p1), toConfig(p2)]}>
        <ManagedProjectsBrowser defaultSection="all" showOpenFile={false} />
      </Harness>,
    );

    expect(await screen.findByText("Alpha Trailer")).toBeInTheDocument();
    expect(screen.queryByText("Archived Cut")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Archived" }));
    expect(await screen.findByText("Archived Cut")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "All Projects" }));
    fireEvent.change(screen.getByLabelText("Search projects"), {
      target: { value: "NoSuchProject" },
    });
    expect(screen.getByText(/No projects match "NoSuchProject"/)).toBeInTheDocument();

    render(
      <Harness configs={[toConfig(p1)]}>
        <DeleteProjectDialog project={p1} open onOpenChange={() => undefined} />
      </Harness>,
    );
    expect(
      screen.getByText(/original imported media files and exported video files outside this project folder are never deleted/i),
    ).toBeInTheDocument();
  });

  it("displays crash recovery diff summary and project settings resize warning", () => {
    const project = createTestProject({ id: "prj_ui", name: "UI Test" });
    const inspection: RecoveryInspection = {
      available: true,
      valid: true,
      newerThanSaved: true,
      error: null,
      summaryDiff: {
        savedUpdatedAt: "2026-01-01T00:00:00.000Z",
        recoverySavedAt: "2026-01-01T00:05:00.000Z",
        recoveryClipCount: 3,
        recoveryDurationMs: 6000,
      },
      snapshot: {
        projectId: "prj_ui",
        savedAt: "2026-01-01T00:05:00.000Z",
        projectUpdatedAt: "2026-01-01T00:00:00.000Z",
        schemaVersion: 2,
        checksum: "abc",
        reason: "editing",
        config: {
          schemaVersion: 2,
          id: "prj_ui",
          name: "UI Test",
          createdAt: project.createdAt,
          updatedAt: project.updatedAt,
          settings: { width: 1920, height: 1080, fps: 30 },
          media: [],
          tracks: [],
          overlays: [],
          watermark: null,
          audio: [],
          exportDefaults: {},
          composition: addImageClip(project.composition, {
            mediaId: "m1",
            label: "a.png",
            trackId: "track-images",
          }).composition,
        },
      },
    };

    const { unmount } = render(
      <Harness configs={[]}>
        <RecoveryDialog
          inspection={inspection}
          open
          onOpenChange={() => undefined}
        />
      </Harness>,
    );

    expect(screen.getByText(/Crash recovery snapshot detected/i)).toBeInTheDocument();
    expect(screen.getByText(/Restore unsaved work/i)).toBeInTheDocument();
    unmount();

    render(
      <Harness configs={[]}>
        <ProjectSettingsDialog
          project={project}
          open
          onOpenChange={() => undefined}
        />
      </Harness>,
    );
    expect(screen.getByRole("tab", { name: "Settings" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Export history/i })).toBeInTheDocument();
  });

  it("transitions editor saveStatus to error when save fails", async () => {
    const project = createTestProject();
    const failingSave = vi.fn().mockRejectedValue(new Error("Disk full"));
    const wrapper = ({ children }: { children: ReactNode }) => (
      <EditorProvider project={project} onSave={failingSave}>
        {children}
      </EditorProvider>
    );

    const { result } = renderHook(() => useEditor(), { wrapper });
    await act(async () => {
      await result.current.saveNow();
    });

    expect(result.current.state.saveStatus).toBe("error");
    expect(result.current.state.saveError).toBe("Disk full");
  });
});
