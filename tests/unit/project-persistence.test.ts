import { describe, expect, it } from "vitest";

import { APP_CONFIG } from "@/config/app";
import { addImageClip, addVideoClip } from "@/lib/composition/timeline";
import {
  batchRelinkProjectMedia,
  clearRecentProjects,
  createProjectBackup,
  detectMissingProjectMedia,
  dismissRecoverySnapshot,
  inspectRecoverySnapshot,
  listExportHistory,
  listProjectBackups,
  listRecentProjects,
  listWorkspaceRecoveries,
  ProjectService,
  recordExportHistory,
  restoreProjectBackup,
  restoreRecoverySnapshot,
  saveProjectSafe,
  saveRecoverySnapshot,
  validateProjectBackup,
  validateProjectConfig,
  validateRelinkReplacementType,
} from "@/lib/projects";
import {
  buildProjectDirectories,
  buildWorkspaceLayout,
} from "@/lib/workspace/workspace-layout";
import type { MediaAvailability, MediaReference, MediaService, MediaSource } from "@/types";
import { PROJECT_SCHEMA_VERSION, type ProjectConfig } from "@/types";

import { MemoryFileService } from "./helpers/memory-file-service";
import { createMediaReference } from "./helpers/project";

const ROOT = "browser://opfs/VideoStudio";
const layout = buildWorkspaceLayout(ROOT);

class FaultyWriteFileService extends MemoryFileService {
  failTargetPattern: RegExp | null = null;
  corruptWritePattern: RegExp | null = null;

  override async writeTextFile(path: string, contents: string): Promise<void> {
    if (this.failTargetPattern && this.failTargetPattern.test(path)) {
      throw new Error("ENOSPC: no space left on device");
    }
    if (this.corruptWritePattern && this.corruptWritePattern.test(path)) {
      await super.writeTextFile(path, "{truncated");
      return;
    }
    await super.writeTextFile(path, contents);
  }
}

function createFakeMediaService(fs: MemoryFileService): MediaService {
  const registeredFiles = new Map<string, File>();
  return {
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
    registerFiles: async (files: File[]) =>
      files.map((file, idx) => {
        const token = `tok_${idx}_${file.name}`;
        registeredFiles.set(token, file);
        return {
          token,
          name: file.name,
          mimeType: file.type || "image/png",
          sizeBytes: file.size || 64,
          lastModifiedMs: file.lastModified || 0,
        };
      }),
    readHeader: async (source: MediaSource, length: number) => {
      const file = registeredFiles.get(source.token);
      if (file) {
        return new Uint8Array(await file.slice(0, length).arrayBuffer());
      }
      return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    },
    probe: async () => ({
      metadata: {
        width: 1920,
        height: 1080,
        aspectRatio: 16 / 9,
        durationMs: 3000,
        frameRate: 30,
        videoCodec: null,
        audioCodec: null,
        sampleRate: null,
        channels: null,
      },
      warnings: [],
    }),
    generateThumbnail: async () => new Uint8Array([0xff, 0xd8, 0xff]),
    copyToWorkspace: async (_source, targetPath) => {
      await fs.writeBinaryFile(targetPath, new Uint8Array([1, 2, 3, 4]));
    },
    createPreviewUrl: async () => "blob:mock",
    releasePreviewUrl: () => undefined,
    checkAvailability: async (ref: MediaReference): Promise<MediaAvailability> =>
      (await fs.exists(ref.sourcePath)) ? "available" : "missing",
    revealInFolder: async () => false,
  };
}

describe("Phase 08 project persistence & lifecycle", () => {
  it("creates standardized project folders, validates duplicates & names, and lists lightweight summaries", async () => {
    const fs = new MemoryFileService([layout.projects, layout.exports, layout.settings]);
    const service = new ProjectService(fs, layout);

    await expect(
      service.createProject({
        name: "bad/name",
        aspectRatio: "16:9",
        resolution: "1080p",
        fps: 30,
      }),
    ).rejects.toThrow();

    const created = await service.createProject({
      name: "Promo Launch",
      aspectRatio: "9:16",
      resolution: "1080p",
      fps: 60,
    });

    expect(created.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(created.settings).toEqual({ width: 1080, height: 1920, fps: 60 });
    expect(created.status).toBe("active");

    const dirs = buildProjectDirectories(layout, created.id);
    expect(await fs.exists(dirs.projectFile)).toBe(true);
    expect(await fs.exists(dirs.metadataFile)).toBe(true);
    expect(await fs.exists(dirs.thumbnailFile)).toBe(true);
    expect(await fs.exists(dirs.backupsDir)).toBe(true);
    expect(await fs.exists(dirs.recoveryDir)).toBe(true);
    expect(await fs.exists(dirs.cacheDir)).toBe(true);
    expect(await fs.exists(dirs.exportsDir)).toBe(true);
    expect(await fs.exists(dirs.logsDir)).toBe(true);

    await expect(
      service.createProject({
        name: "promo launch",
        aspectRatio: "16:9",
        resolution: "1080p",
        fps: 30,
      }),
    ).rejects.toThrow(/already exists/i);

    const summaries = await service.repository.listSummaries();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.width).toBe(1080);
    expect(summaries[0]?.fps).toBe(60);
  });

  it("writes atomically, serializes concurrent saves, and preserves valid project on disk-full or interrupted writes", async () => {
    const fs = new FaultyWriteFileService([layout.projects, layout.settings]);
    const service = new ProjectService(fs, layout);
    const project = await service.createProject({
      name: "Atomic Safety",
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });
    const dirs = buildProjectDirectories(layout, project.id);

    // Concurrent overlapping writes execute serially without leaving temp files behind.
    const [r1, r2] = await Promise.all([
      saveProjectSafe(fs, layout, { ...project, name: "Atomic Pass 1" }),
      saveProjectSafe(fs, layout, { ...project, name: "Atomic Pass 2" }),
    ]);
    expect(r1.checksum).toBeTruthy();
    expect(r2.checksum).toBeTruthy();
    const afterConcurrent = JSON.parse(await fs.readTextFile(dirs.projectFile)) as ProjectConfig;
    expect(afterConcurrent.name).toBe("Atomic Pass 2");
    const rootEntries = await fs.listDirectory(dirs.root);
    expect(rootEntries.some((entry) => entry.name.includes(".tmp"))).toBe(false);

    // Disk full while replacing target project.json preserves the prior valid copy.
    fs.failTargetPattern = /\/project\.json$/;
    await expect(
      saveProjectSafe(fs, layout, { ...afterConcurrent, name: "Should Not Corrupt" }),
    ).rejects.toThrow(/ENOSPC/);
    fs.failTargetPattern = null;

    const preservedAfterDiskFull = JSON.parse(
      await fs.readTextFile(dirs.projectFile),
    ) as ProjectConfig;
    expect(preservedAfterDiskFull.name).toBe("Atomic Pass 2");

    // Partial/corrupted temp write fails verification before touching project.json.
    fs.corruptWritePattern = /\/project\.json\.tmp\./;
    await expect(
      saveProjectSafe(fs, layout, { ...afterConcurrent, name: "Partial Write" }),
    ).rejects.toThrow(/verification failed/i);
    fs.corruptWritePattern = null;

    const preservedAfterInterrupted = JSON.parse(
      await fs.readTextFile(dirs.projectFile),
    ) as ProjectConfig;
    expect(preservedAfterInterrupted.name).toBe("Atomic Pass 2");
  });

  it("validates schemas, rejects unsupported versions, and migrates v1 projects with pre-migration backups", async () => {
    const fs = new MemoryFileService([layout.projects, layout.settings]);
    const service = new ProjectService(fs, layout);

    expect(validateProjectConfig({ schemaVersion: 99, id: "p1", name: "Future" }).unsupportedVersion).toBe(true);
    expect(
      validateProjectConfig({
        schemaVersion: 2,
        id: "../escape",
        name: "Bad",
      }).valid,
    ).toBe(false);

    const legacyId = "prj_legacy_v1";
    const legacyDir = buildProjectDirectories(layout, legacyId);
    const legacyConfig: ProjectConfig = {
      schemaVersion: 1,
      id: legacyId,
      name: "Legacy Reel",
      createdAt: "2025-01-01T00:00:00.000Z",
      updatedAt: "2025-01-02T00:00:00.000Z",
      settings: { width: 1280, height: 720, fps: 24 },
      media: [],
      mediaItems: [],
      tracks: [],
      overlays: [],
      watermark: null,
      audio: [],
      exportDefaults: {},
    };
    await fs.ensureDirectory(legacyDir.root);
    await fs.writeTextFile(legacyDir.projectFile, JSON.stringify(legacyConfig));

    const outcome = await service.openProject(legacyId);
    expect(outcome.migrated).toBe(true);
    expect(outcome.project.schemaVersion).toBe(PROJECT_SCHEMA_VERSION);
    expect(outcome.project.appVersion).toBe(APP_CONFIG.version);

    const backups = await listProjectBackups(fs, layout, legacyId);
    expect(backups.some((b) => b.reason === "pre-migration")).toBe(true);
  });

  it("supports rename, duplicate without media binary copy, archive/restore, recent tracking, and safe delete", async () => {
    const fs = new MemoryFileService([
      layout.projects,
      layout.importsImages,
      layout.exports,
      layout.settings,
    ]);
    const service = new ProjectService(fs, layout);

    const originalMediaPath = `${layout.importsImages}/hero.png`;
    await fs.writeBinaryFile(originalMediaPath, new Uint8Array([1, 2, 3]));
    const exportedOutputPath = `${layout.exports}/final.mp4`;
    await fs.writeBinaryFile(exportedOutputPath, new Uint8Array([9, 9, 9]));

    const project = await service.createProject({
      name: "Original Cut",
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });
    const media = createMediaReference("m1", "image", {
      projectId: project.id,
      sourcePath: originalMediaPath,
    });
    await saveProjectSafe(fs, layout, { ...project, mediaItems: [media] });

    const renamed = await service.renameProject(project.id, "Renamed Cut");
    expect(renamed.id).toBe(project.id);
    expect(renamed.name).toBe("Renamed Cut");
    expect(renamed.composition?.projectName).toBe("Renamed Cut");

    const duplicated = await service.duplicateProject(project.id, "Cut v2");
    expect(duplicated.id).not.toBe(project.id);
    expect(duplicated.mediaItems?.[0]?.sourcePath).toBe(originalMediaPath);

    const archived = await service.setProjectStatus(duplicated.id, "archived");
    expect(archived.status).toBe("archived");
    const restored = await service.setProjectStatus(duplicated.id, "active");
    expect(restored.status).toBe("active");

    expect((await listRecentProjects(fs, layout)).length).toBeGreaterThanOrEqual(1);
    await clearRecentProjects(fs, layout);
    expect(await listRecentProjects(fs, layout)).toEqual([]);

    await service.deleteProjectSafely(project.id);
    expect(await fs.exists(buildProjectDirectories(layout, project.id).root)).toBe(false);
    expect(await fs.exists(originalMediaPath)).toBe(true);
    expect(await fs.exists(exportedOutputPath)).toBe(true);
  });

  it("manages backup deduplication, retention, corruption checks, and pre-restore snapshots", async () => {
    const fs = new MemoryFileService([layout.projects, layout.settings]);
    const service = new ProjectService(fs, layout);
    const project = await service.createProject({
      name: "Backup Test",
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });

    const first = await createProjectBackup(fs, layout, project, {
      description: "Checkpoint 1",
      reason: "manual",
      retentionCount: 3,
    });
    expect(first.created).toBe(true);

    // Identical payload deduplicates when force=false.
    const dup = await createProjectBackup(fs, layout, project, {
      description: "Identical",
      reason: "periodic",
      retentionCount: 3,
    });
    expect(dup.created).toBe(false);

    // Modify composition -> new backup -> verify retention cap of 3.
    let updated = project;
    for (let i = 1; i <= 3; i += 1) {
      updated = {
        ...updated,
        name: `Edit ${i}`,
        updatedAt: new Date(Date.now() + i * 1000).toISOString(),
      };
      await saveProjectSafe(fs, layout, updated);
      await createProjectBackup(fs, layout, updated, {
        description: `Edit ${i}`,
        reason: "periodic",
        retentionCount: 3,
      });
    }
    const backups = await listProjectBackups(fs, layout, project.id);
    expect(backups).toHaveLength(3);

    // Corrupting the newest backup is caught by checksum validation.
    const newest = backups[0]!;
    const dirs = buildProjectDirectories(layout, project.id);
    await fs.writeTextFile(`${dirs.backupsDir}/${newest.relativePath}`, "{broken");
    const badCheck = await validateProjectBackup(fs, layout, project.id, newest.id);
    expect(badCheck.valid).toBe(false);

    // Restoring an older valid backup snapshots current project first.
    const validOld = backups[backups.length - 1]!;
    const restoredConfig = await restoreProjectBackup(fs, layout, project.id, validOld.id);
    expect(restoredConfig.name).toBe("Edit 1");
    const afterRestoreBackups = await listProjectBackups(fs, layout, project.id);
    expect(afterRestoreBackups.some((item) => item.reason === "pre-restore")).toBe(true);
  });

  it("supports crash recovery detection, restoration, and explicit dismissal", async () => {
    const fs = new MemoryFileService([layout.projects, layout.settings]);
    const service = new ProjectService(fs, layout);
    const project = await service.createProject({
      name: "Recovery Test",
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });

    const edited: ProjectConfig = {
      ...project,
      composition: project.composition
        ? addImageClip(project.composition, {
            mediaId: "m_rec",
            label: "slide.png",
            trackId: "track-images",
          }).composition
        : undefined,
    };

    const snap = await saveRecoverySnapshot(fs, layout, edited, "editing");
    expect(snap).not.toBeNull();
    const list = await listWorkspaceRecoveries(fs, layout);
    expect(list).toHaveLength(1);

    const inspected = await inspectRecoverySnapshot(fs, layout, project.id, project);
    expect(inspected.available).toBe(true);
    expect(inspected.valid).toBe(true);
    expect(inspected.summaryDiff.recoveryClipCount).toBe(1);

    const restored = await restoreRecoverySnapshot(fs, layout, project.id);
    expect(restored.composition?.tracks[0]?.clips).toHaveLength(1);
    expect(
      (await inspectRecoverySnapshot(fs, layout, project.id, restored)).available,
    ).toBe(false);

    await saveRecoverySnapshot(fs, layout, edited, "editing");
    await dismissRecoverySnapshot(fs, layout, project.id);
    expect(
      (await inspectRecoverySnapshot(fs, layout, project.id, restored)).available,
    ).toBe(false);
  });

  it("detects missing media, rejects wrong replacement kinds, and batch-relinks keeping stable IDs", async () => {
    const fs = new MemoryFileService([
      layout.projects,
      layout.importsImages,
      layout.importsVideos,
      layout.settings,
    ]);
    const mediaService = createFakeMediaService(fs);
    const service = new ProjectService(fs, layout);
    const project = await service.createProject({
      name: "Relink Test",
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });

    const missingVideo = createMediaReference("vid_1", "video", {
      projectId: project.id,
      name: "clip.mp4",
      sourcePath: `${layout.importsVideos}/missing.mp4`,
    });
    const missingAudio = createMediaReference("aud_1", "audio", {
      projectId: project.id,
      name: "voice.wav",
      sourcePath: `${layout.importsImages}/missing.wav`,
    });

    let comp = project.composition!;
    comp = addVideoClip(comp, {
      mediaId: "vid_1",
      label: "clip.mp4",
      trackId: "track-videos",
      sourceDurationMs: 3000,
    }).composition;

    const detected = await detectMissingProjectMedia({
      mediaItems: [missingVideo, missingAudio],
      composition: comp,
      mediaService,
    });
    expect(detected).toHaveLength(2);
    expect(detected[0]?.usageCount).toBe(1);

    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const badImageFile = new File([pngBytes], "wrong.png", { type: "image/png" });
    const [badSource] = await mediaService.registerFiles([badImageFile]);

    expect(validateRelinkReplacementType(missingVideo, badSource!).valid).toBe(false);

    const mp4Bytes = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    const validVideoFile = new File([mp4Bytes], "clip-new.mp4", { type: "video/mp4" });
    const [goodVideoSource] = await mediaService.registerFiles([validVideoFile]);

    const batch = await batchRelinkProjectMedia({
      mediaItems: [missingVideo, missingAudio],
      replacements: [
        { existingMediaId: "vid_1", source: goodVideoSource! },
        { existingMediaId: "aud_1", source: badSource! },
      ],
      mediaService,
      fileService: fs,
      workspaceRoot: ROOT,
      projectId: project.id,
    });
    expect(batch.relinkedIds).toEqual(["vid_1"]);
    expect(batch.failed).toHaveLength(1);
    expect(batch.updatedMediaItems.find((item) => item.id === "vid_1")?.name).toBe(
      "clip-new.mp4",
    );
  });

  it("updates project settings safely with backup and records export history", async () => {
    const fs = new MemoryFileService([layout.projects, layout.exports, layout.settings]);
    const service = new ProjectService(fs, layout);
    const project = await service.createProject({
      name: "Settings Cut",
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });

    const updated = await service.updateProjectSettings(project.id, {
      aspectRatio: "9:16",
      resolution: "1080p",
      fps: 60,
      defaultBackgroundColor: "#000000",
      defaultExportFormat: "webm",
      autosaveIntervalMs: 3000,
    });

    expect(updated.settings).toEqual({ width: 1080, height: 1920, fps: 60 });
    expect(updated.projectSettings?.defaultExportFormat).toBe("webm");
    expect(updated.projectSettings?.autosaveIntervalMs).toBe(3000);
    const backups = await listProjectBackups(fs, layout, project.id);
    expect(backups.some((b) => b.reason === "major-change")).toBe(true);

    await recordExportHistory(fs, layout, {
      projectId: project.id,
      filename: "settings-cut.webm",
      outputPath: `${layout.exports}/settings-cut.webm`,
      format: "webm",
      width: 1080,
      height: 1920,
      frameRate: 60,
      durationMs: 3000,
      status: "completed",
    });

    const history = await listExportHistory(fs, layout, project.id);
    expect(history).toHaveLength(1);
    expect(history[0]?.filename).toBe("settings-cut.webm");
  });
});
