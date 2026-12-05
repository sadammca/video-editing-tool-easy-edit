import type { WorkspaceInfo, WorkspaceValidationResult } from "./workspace";

/**
 * Workspace lifecycle state.
 *
 * - loading:        resolving the last workspace / platform bootstrap
 * - needs-selection: first launch or no persisted workspace
 * - selecting:      native directory picker is open
 * - unavailable:    persisted workspace exists but is missing/inaccessible
 * - ready:          workspace validated and initialized
 * - error:          unexpected failure
 */
export type WorkspaceStatus =
  | "loading"
  | "needs-selection"
  | "selecting"
  | "unavailable"
  | "ready"
  | "error";

export interface WorkspaceState {
  status: WorkspaceStatus;
  workspace: WorkspaceInfo | null;
  validation: WorkspaceValidationResult | null;
  error: string | null;
}
