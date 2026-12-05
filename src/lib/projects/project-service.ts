import { APP_CONFIG } from "@/config/app";
import { createDefaultComposition } from "@/lib/composition/defaults";
import { createId } from "@/lib/utilities/id";
import { assertSafeRelativePath } from "@/lib/utilities/path";
import {
  computeDimensions,
  validateProjectDraft,
} from "@/lib/utilities/project-validation";
import {
  buildProjectDirectories,
  ensureProjectDirectoryStructure,
  projectDirectory,
} from "@/lib/workspace/workspace-layout";
import type {
  CompositionAspectRatio,
  CompositionFormat,
} from "@/types/composition";
import {
  PROJECT_SCHEMA_VERSION,
  type FileService,
  type ProjectConfig,
  type ProjectExtendedSettings,
  type ProjectSummary,
  type WorkspaceLayoutPaths,
} from "@/types";
import type { AspectRatioId, FrameRate, ProjectDraft, ResolutionId } from "@/features/projects/types";
import { RESOLUTION_OPTIONS } from "@/features/projects/options";

import { createProjectBackup } from "./project-backup-service";
import {
  appendProjectActivity,
  buildProjectSummary,
  removeRecentProject,
  trackRecentProject,
} from "./project-history-service";
import { migrateProjectConfig, needsProjectMigration } from "./project-migration";
import { inspectRecoverySnapshot, type RecoveryInspection } from "./project-recovery-service";
import { saveProjectSafe } from "./project-save-service";
import { generatePlaceholderThumbnail, writeProjectThumbnail } from "./project-thumbnail";
import { validateProjectConfig } from "./project-validator";

export interface OpenProjectOutcome {
  project: ProjectConfig;
  migrated: boolean;
  recovery: RecoveryInspection;
}

export interface ProjectSettingsUpdate {
  name?: string;
  aspectRatio?: AspectRatioId;
  resolution?: ResolutionId;
  fps?: FrameRate;
  scaleExistingElements?: boolean;
  defaultBackgroundColor?: string;
  defaultExportFormat?: CompositionFormat;
  defaultExportLocation?: string | null;
  autosaveIntervalMs?: number;
}

function shortEdgeFor(resolution: ResolutionId): number {
  return RESOLUTION_OPTIONS.find((item) => item.id === resolution)?.shortEdge ?? 1080;
}

function normalizeProjectNameKey(value: string): string {
  return value.trim().toLowerCase();
}

export class ProjectRepository {
  constructor(
    private readonly fs: FileService,
    private readonly layout: WorkspaceLayoutPaths,
  ) {}

  /**
   * Lists project summaries without loading every full `project.json` when `metadata.json` exists.
   */
  async listSummaries(): Promise<ProjectSummary[]> {
    let entries;
    try {
      entries = await this.fs.listDirectory(this.layout.projects);
    } catch {
      return [];
    }

    const summaries: ProjectSummary[] = [];
    for (const entry of entries) {
      if (entry.kind !== "directory") {
        continue;
      }
      const dirs = buildProjectDirectories(this.layout, entry.name);
      try {
        if (await this.fs.exists(dirs.metadataFile)) {
          const parsed = JSON.parse(
            await this.fs.readTextFile(dirs.metadataFile),
          ) as Partial<ProjectSummary>;
          if (typeof parsed.id === "string" && typeof parsed.name === "string") {
            summaries.push({
              id: parsed.id,
              name: parsed.name,
              createdAt: parsed.createdAt ?? new Date().toISOString(),
              updatedAt: parsed.updatedAt ?? new Date().toISOString(),
              lastOpenedAt: parsed.lastOpenedAt ?? parsed.updatedAt,
              durationMs: typeof parsed.durationMs === "number" ? parsed.durationMs : 0,
              mediaCount: parsed.mediaCount ?? 0,
              status: parsed.status ?? "active",
              width: parsed.width ?? 1920,
              height: parsed.height ?? 1080,
              fps: parsed.fps ?? 30,
              aspectRatio: parsed.aspectRatio ?? "16:9",
              resolution: parsed.resolution ?? "1080p",
              thumbnailPath: parsed.thumbnailPath ?? null,
              location: parsed.location ?? dirs.root,
              schemaVersion: parsed.schemaVersion ?? 1,
              appVersion: parsed.appVersion ?? APP_CONFIG.version,
            });
            continue;
          }
        }
        if (await this.fs.exists(dirs.projectFile)) {
          const config = await this.readValidatedConfig(entry.name);
          const summary = buildProjectSummary(config, dirs.root);
          await this.fs
            .writeTextFile(dirs.metadataFile, JSON.stringify(summary, null, 2))
            .catch(() => undefined);
          summaries.push(summary);
        }
      } catch {
        // Skip broken directory entries rather than crashing dashboard listing.
      }
    }
    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async readValidatedConfig(projectId: string): Promise<ProjectConfig> {
    const safeId = assertSafeRelativePath(projectId);
    const dirs = buildProjectDirectories(this.layout, safeId);
    if (!(await this.fs.exists(dirs.projectFile))) {
      throw new Error(`Project "${safeId}" does not exist.`);
    }
    const rawText = await this.fs.readTextFile(dirs.projectFile);
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(`Project "${safeId}" contains corrupted JSON.`);
    }
    const report = validateProjectConfig(parsed);
    if (!report.valid) {
      throw new Error(report.errors.join(" "));
    }
    if (needsProjectMigration(parsed)) {
      const migrated = migrateProjectConfig(parsed, safeId);
      return migrated.config;
    }
    return {
      ...(parsed as ProjectConfig),
      location: (parsed as ProjectConfig).location ?? dirs.root,
    };
  }
}

export class ProjectService {
  readonly repository: ProjectRepository;

  constructor(
    private readonly fs: FileService,
    private readonly layout: WorkspaceLayoutPaths,
  ) {
    this.repository = new ProjectRepository(fs, layout);
  }

  async hasProjectWithName(name: string, excludeProjectId?: string): Promise<boolean> {
    const targetKey = normalizeProjectNameKey(name);
    if (!targetKey) return false;
    const summaries = await this.repository.listSummaries();
    return summaries.some(
      (item) =>
        item.id !== excludeProjectId && normalizeProjectNameKey(item.name) === targetKey,
    );
  }

  async createProject(
    draft: ProjectDraft,
    options?: {
      projectId?: string;
      allowDuplicateName?: boolean;
      thumbnailBytes?: Uint8Array | null;
    },
  ): Promise<ProjectConfig> {
    const validation = validateProjectDraft(draft);
    if (!validation.valid) {
      throw new Error(validation.errors.name ?? "Invalid project configuration.");
    }

    const cleanName = draft.name.trim();
    if (!options?.allowDuplicateName && (await this.hasProjectWithName(cleanName))) {
      throw new Error(`A project named "${cleanName}" already exists in this workspace.`);
    }

    const projectId = assertSafeRelativePath(options?.projectId ?? createId("prj"));
    const dirs = buildProjectDirectories(this.layout, projectId);
    if (await this.fs.exists(dirs.projectFile)) {
      throw new Error(`Project directory "${projectId}" already exists.`);
    }

    await ensureProjectDirectoryStructure(this.fs, this.layout, projectId);

    const { width, height } = computeDimensions(
      draft.aspectRatio,
      shortEdgeFor(draft.resolution),
    );
    const now = new Date().toISOString();
    const thumbnailPath = options?.thumbnailBytes
      ? await writeProjectThumbnail(this.fs, this.layout, projectId, options.thumbnailBytes)
      : await generatePlaceholderThumbnail(
          this.fs,
          this.layout,
          projectId,
          cleanName,
          width,
          height,
        );

    const composition = createDefaultComposition({
      projectId,
      projectName: cleanName,
      width,
      height,
      frameRate: draft.fps,
      aspectRatio: draft.aspectRatio as CompositionAspectRatio,
    });

    const config: ProjectConfig = {
      schemaVersion: PROJECT_SCHEMA_VERSION,
      appVersion: APP_CONFIG.version,
      id: projectId,
      name: cleanName,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
      status: "active",
      location: dirs.root,
      thumbnailPath,
      settings: { width, height, fps: draft.fps },
      media: [],
      mediaItems: [],
      composition,
      studio: {
        aspectRatio: draft.aspectRatio,
        resolution: draft.resolution,
        fps: draft.fps,
      },
      projectSettings: {
        defaultBackgroundColor: composition.background.color,
        defaultExportFormat: composition.exportSettings.format,
        defaultExportLocation: `${this.layout.exports}`,
        autosaveIntervalMs: 1200,
      },
      tracks: [],
      overlays: [],
      watermark: null,
      audio: [],
      branding: null,
      exportDefaults: {},
    };

    await saveProjectSafe(this.fs, this.layout, config, {
      reason: "saved",
      note: `Created project "${cleanName}".`,
    });
    await appendProjectActivity(
      this.fs,
      this.layout,
      projectId,
      "created",
      `Created "${cleanName}" (${width}x${height} @ ${draft.fps}fps).`,
    ).catch(() => undefined);
    await trackRecentProject(this.fs, this.layout, {
      projectId,
      name: cleanName,
      lastOpenedAt: now,
      location: dirs.root,
    }).catch(() => undefined);

    return config;
  }

  async openProject(projectId: string): Promise<OpenProjectOutcome> {
    const safeId = assertSafeRelativePath(projectId);
    const dirs = buildProjectDirectories(this.layout, safeId);
    const recovery = await inspectRecoverySnapshot(this.fs, this.layout, safeId, null);

    if (!(await this.fs.exists(dirs.projectFile))) {
      throw new Error(`Project "${safeId}" was not found.`);
    }

    const rawText = await this.fs.readTextFile(dirs.projectFile);
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      if (recovery.available && recovery.valid) {
        throw new Error(`Project "${safeId}" is corrupted, but a valid crash recovery snapshot is available.`);
      }
      throw new Error(`Project "${safeId}" contains corrupted JSON.`);
    }

    const report = validateProjectConfig(parsed);
    if (!report.valid) {
      throw new Error(report.errors.join(" "));
    }

    let config: ProjectConfig;
    let migrated = false;

    if (needsProjectMigration(parsed)) {
      const legacy = parsed as ProjectConfig;
      await createProjectBackup(this.fs, this.layout, legacy, {
        description: `Pre-migration backup from schema v${legacy.schemaVersion ?? 1}`,
        reason: "pre-migration",
        force: true,
      });
      const result = migrateProjectConfig(parsed, safeId);
      config = result.config;
      migrated = result.migrated;
      await saveProjectSafe(this.fs, this.layout, config, {
        reason: "migrated",
        note: result.notes.join(" "),
      });
    } else {
      config = parsed as ProjectConfig;
    }

    const openedAt = new Date().toISOString();
    const updatedConfig: ProjectConfig = {
      ...config,
      lastOpenedAt: openedAt,
      location: config.location ?? dirs.root,
    };

    const recoveryInspection = await inspectRecoverySnapshot(
      this.fs,
      this.layout,
      safeId,
      updatedConfig,
    );

    await saveProjectSafe(this.fs, this.layout, updatedConfig, {
      reason: "saved",
      note: "Updated lastOpenedAt timestamp.",
    }).catch(() => undefined);

    await trackRecentProject(this.fs, this.layout, {
      projectId: updatedConfig.id,
      name: updatedConfig.name,
      lastOpenedAt: openedAt,
      location: dirs.root,
    }).catch(() => undefined);

    return {
      project: updatedConfig,
      migrated,
      recovery: recoveryInspection,
    };
  }

  async renameProject(projectId: string, newName: string): Promise<ProjectConfig> {
    const clean = newName.trim();
    const validation = validateProjectDraft({
      name: clean,
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });
    if (!validation.valid) {
      throw new Error(validation.errors.name ?? "Invalid project name.");
    }
    const existing = await this.repository.readValidatedConfig(projectId);
    const now = new Date().toISOString();
    const next: ProjectConfig = {
      ...existing,
      name: clean,
      updatedAt: now,
      composition: existing.composition
        ? { ...existing.composition, projectName: clean }
        : undefined,
    };
    const result = await saveProjectSafe(this.fs, this.layout, next, {
      reason: "saved",
      note: `Renamed project to "${clean}".`,
    });
    await appendProjectActivity(
      this.fs,
      this.layout,
      existing.id,
      "renamed",
      `Renamed project to "${clean}".`,
    ).catch(() => undefined);
    await trackRecentProject(this.fs, this.layout, {
      projectId: existing.id,
      name: clean,
      lastOpenedAt: next.lastOpenedAt ?? now,
      location: buildProjectDirectories(this.layout, existing.id).root,
    }).catch(() => undefined);
    return result.project;
  }

  async duplicateProject(
    sourceProjectId: string,
    newName?: string,
  ): Promise<ProjectConfig> {
    const source = await this.repository.readValidatedConfig(sourceProjectId);
    const targetName = (newName ?? `${source.name} (Copy)`).trim();
    const validation = validateProjectDraft({
      name: targetName,
      aspectRatio: "16:9",
      resolution: "1080p",
      fps: 30,
    });
    if (!validation.valid) {
      throw new Error(validation.errors.name ?? "Invalid project name.");
    }

    const newId = createId("prj");
    const targetDirs = await ensureProjectDirectoryStructure(this.fs, this.layout, newId);
    const sourceDirs = buildProjectDirectories(this.layout, source.id);
    const now = new Date().toISOString();

    let thumbnailPath: string | null = null;
    if (await this.fs.exists(sourceDirs.thumbnailFile)) {
      await this.fs.copyFile(sourceDirs.thumbnailFile, targetDirs.thumbnailFile);
      thumbnailPath = targetDirs.thumbnailFile;
    } else {
      thumbnailPath = await generatePlaceholderThumbnail(
        this.fs,
        this.layout,
        newId,
        targetName,
        source.settings.width,
        source.settings.height,
      );
    }

    const duplicated: ProjectConfig = {
      ...source,
      schemaVersion: PROJECT_SCHEMA_VERSION,
      appVersion: APP_CONFIG.version,
      id: newId,
      name: targetName,
      createdAt: now,
      updatedAt: now,
      lastOpenedAt: now,
      status: "active",
      location: targetDirs.root,
      thumbnailPath,
      // Keep original source media references intact without copying large binaries.
      mediaItems: (source.mediaItems ?? []).map((item) => ({ ...item })),
      composition: source.composition
        ? { ...source.composition, projectId: newId, projectName: targetName }
        : undefined,
    };

    const saved = await saveProjectSafe(this.fs, this.layout, duplicated, {
      reason: "saved",
      note: `Duplicated from "${source.name}" (${source.id}).`,
    });
    await appendProjectActivity(
      this.fs,
      this.layout,
      newId,
      "duplicated",
      `Duplicated from "${source.name}".`,
    ).catch(() => undefined);

    return saved.project;
  }

  async setProjectStatus(
    projectId: string,
    status: "active" | "archived",
  ): Promise<ProjectConfig> {
    const existing = await this.repository.readValidatedConfig(projectId);
    const next: ProjectConfig = {
      ...existing,
      status,
      updatedAt: new Date().toISOString(),
    };
    const saved = await saveProjectSafe(this.fs, this.layout, next, {
      reason: "saved",
      note: status === "archived" ? "Archived project." : "Restored archived project.",
    });
    await appendProjectActivity(
      this.fs,
      this.layout,
      existing.id,
      status === "archived" ? "archived" : "restored",
      status === "archived" ? "Moved project to archive." : "Restored project from archive.",
    ).catch(() => undefined);
    return saved.project;
  }

  /**
   * Deletes ONLY the project-managed folder under `Projects/<id>`.
   * Never deletes original user media or exported files outside `Projects/<id>`.
   */
  async deleteProjectSafely(projectId: string): Promise<void> {
    const safeId = assertSafeRelativePath(projectId);
    const dir = projectDirectory(this.layout, safeId);
    const expectedPrefix = `${this.layout.projects.replace(/\/+$/, "")}/`;
    if (!dir.startsWith(expectedPrefix) || dir === expectedPrefix) {
      throw new Error(`Refusing to delete outside Projects root: ${dir}`);
    }
    await this.fs.deleteEntry(dir);
    await removeRecentProject(this.fs, this.layout, safeId).catch(() => undefined);
  }

  async updateProjectSettings(
    projectId: string,
    update: ProjectSettingsUpdate,
  ): Promise<ProjectConfig> {
    const existing = await this.repository.readValidatedConfig(projectId);
    await createProjectBackup(this.fs, this.layout, existing, {
      description: "Pre-settings change backup",
      reason: "major-change",
    }).catch(() => undefined);

    const nextAspect =
      update.aspectRatio ??
      ((existing.studio?.aspectRatio as AspectRatioId | undefined) ?? "16:9");
    const nextResolution =
      update.resolution ??
      ((existing.studio?.resolution as ResolutionId | undefined) ?? "1080p");
    const nextFps =
      update.fps ?? ((existing.studio?.fps as FrameRate | undefined) ?? 30);

    const { width, height } = computeDimensions(
      nextAspect,
      shortEdgeFor(nextResolution),
    );
    const prevWidth = existing.settings.width || 1920;
    const prevHeight = existing.settings.height || 1080;
    const scaleX = prevWidth > 0 ? width / prevWidth : 1;
    const scaleY = prevHeight > 0 ? height / prevHeight : 1;

    const cleanName = update.name ? update.name.trim() : existing.name;
    let composition = existing.composition;

    if (composition) {
      const nextBackground = update.defaultBackgroundColor
        ? { ...composition.background, color: update.defaultBackgroundColor }
        : composition.background;

      const nextTracks =
        update.scaleExistingElements && (scaleX !== 1 || scaleY !== 1)
          ? composition.tracks.map((track) => ({
              ...track,
              clips: track.clips.map((clip) => {
                if ("transform" in clip) {
                  return {
                    ...clip,
                    transform: {
                      ...clip.transform,
                      x: Math.round(clip.transform.x * scaleX),
                      y: Math.round(clip.transform.y * scaleY),
                    },
                  };
                }
                return clip;
              }),
            }))
          : composition.tracks;

      composition = {
        ...composition,
        projectName: cleanName,
        settings: {
          ...composition.settings,
          width,
          height,
          frameRate: nextFps,
          aspectRatio: nextAspect as CompositionAspectRatio,
        },
        background: nextBackground,
        tracks: nextTracks,
        exportSettings: {
          ...composition.exportSettings,
          aspectRatio: nextAspect as CompositionAspectRatio,
          resolution: nextResolution,
          frameRate: nextFps,
          format: update.defaultExportFormat ?? composition.exportSettings.format,
        },
      };
    }

    const extended: ProjectExtendedSettings = {
      ...existing.projectSettings,
      defaultBackgroundColor:
        update.defaultBackgroundColor ??
        existing.projectSettings?.defaultBackgroundColor,
      defaultExportFormat:
        update.defaultExportFormat ?? existing.projectSettings?.defaultExportFormat,
      defaultExportLocation:
        update.defaultExportLocation !== undefined
          ? update.defaultExportLocation
          : existing.projectSettings?.defaultExportLocation,
      autosaveIntervalMs:
        update.autosaveIntervalMs ?? existing.projectSettings?.autosaveIntervalMs,
    };

    const next: ProjectConfig = {
      ...existing,
      name: cleanName,
      updatedAt: new Date().toISOString(),
      settings: { width, height, fps: nextFps },
      studio: {
        aspectRatio: nextAspect,
        resolution: nextResolution,
        fps: nextFps,
      },
      projectSettings: extended,
      composition,
    };

    const saved = await saveProjectSafe(this.fs, this.layout, next, {
      reason: "saved",
      note: `Updated project settings (${width}x${height} @ ${nextFps}fps).`,
    });
    await appendProjectActivity(
      this.fs,
      this.layout,
      existing.id,
      "settings-updated",
      `Updated settings to ${width}x${height} @ ${nextFps}fps.`,
    ).catch(() => undefined);

    return saved.project;
  }
}
