import { ProjectRepository, ProjectService, saveProjectSafe } from "@/lib/projects";
import { buildWorkspaceLayout } from "@/lib/workspace/workspace-layout";
import type { ProjectConfig, ProjectStore, ProjectSummary } from "@/types";

import { BrowserFileService } from "./browser-file-service";
import { getActiveBrowserWorkspaceRoot } from "./browser-runtime";

function layoutForActiveWorkspace() {
  return buildWorkspaceLayout(getActiveBrowserWorkspaceRoot());
}

/**
 * Persists project JSON, lightweight `metadata.json`, backups, recovery snapshots,
 * and activity logs inside the active browser workspace using verified safe writes.
 */
export class BrowserProjectStore implements ProjectStore {
  private readonly fs = new BrowserFileService();

  private repository(): ProjectRepository {
    return new ProjectRepository(this.fs, layoutForActiveWorkspace());
  }

  private service(): ProjectService {
    return new ProjectService(this.fs, layoutForActiveWorkspace());
  }

  async list(): Promise<ProjectSummary[]> {
    return this.repository().listSummaries();
  }

  async read(projectId: string): Promise<ProjectConfig> {
    return this.repository().readValidatedConfig(projectId);
  }

  async write(project: ProjectConfig): Promise<void> {
    await saveProjectSafe(this.fs, layoutForActiveWorkspace(), project, {
      reason: "saved",
    });
  }

  async delete(projectId: string): Promise<void> {
    await this.service().deleteProjectSafely(projectId);
  }
}
