"use client";
/* eslint-disable react-hooks/set-state-in-effect -- workspace state is
 * synchronized from the native platform adapter on mount and on demand. */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { usePlatform } from "@/components/providers/platform-context";
import { isUnsupportedOperationError, type WorkspaceInfo } from "@/types";
import type { WorkspaceState } from "@/types/state";

import { WorkspaceContext, type WorkspaceContextValue } from "./workspace-context";

const initialState: WorkspaceState = {
  status: "loading",
  workspace: null,
  validation: null,
  error: null,
};

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : "Unexpected workspace error.";
}

/**
 * Owns workspace selection and validation state.
 * Lives above the app shell so dashboard, projects, editor and settings share it.
 */
export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { service, ready } = usePlatform();
  const [state, setState] = useState<WorkspaceState>(initialState);
  const busyRef = useRef(false);

  const restore = useCallback(async () => {
    if (!service) {
      return;
    }
    setState((prev) => ({ ...prev, status: "loading", error: null }));
    try {
      const last = await service.workspace.getLastWorkspace();
      if (!last) {
        setState({ status: "needs-selection", workspace: null, validation: null, error: null });
        return;
      }
      const validation = await service.workspace.validateWorkspace(last.rootPath);
      if (validation.valid) {
        const workspace = validation.initialized
          ? last
          : await service.workspace.initializeWorkspace(last.rootPath);
        setState({ status: "ready", workspace, validation, error: null });
      } else {
        setState({
          status: "unavailable",
          workspace: last,
          validation,
          error:
            validation.issues[0] ??
            "The previous workspace is no longer available. Please choose another folder.",
        });
      }
    } catch (cause) {
      if (isUnsupportedOperationError(cause)) {
        setState({
          status: "unavailable",
          workspace: null,
          validation: null,
          error: cause.message,
        });
        return;
      }
      setState({
        status: "error",
        workspace: null,
        validation: null,
        error: errorMessage(cause),
      });
    }
  }, [service]);

  useEffect(() => {
    if (!ready) {
      return;
    }
    void restore();
  }, [ready, restore]);

  const choose = useCallback(async () => {
    if (!service || busyRef.current) {
      return;
    }
    busyRef.current = true;
    setState((prev) => ({ ...prev, status: "selecting", error: null }));
    try {
      const selected = await service.workspace.selectWorkspace();
      if (!selected) {
        setState((prev) => ({ ...prev, status: "needs-selection" }));
        return;
      }
      const validation = await service.workspace.validateWorkspace(selected.rootPath);
      if (!validation.valid) {
        setState({
          status: "error",
          workspace: selected,
          validation,
          error: validation.issues.join(" ") || "The selected folder is not a valid workspace.",
        });
        return;
      }
      const workspace: WorkspaceInfo = validation.initialized
        ? selected
        : await service.workspace.initializeWorkspace(selected.rootPath);
      await service.workspace.setLastWorkspace(workspace.rootPath);
      setState({ status: "ready", workspace, validation, error: null });
    } catch (cause) {
      if (isUnsupportedOperationError(cause)) {
        setState({ status: "unavailable", workspace: null, validation: null, error: cause.message });
      } else {
        setState({
          status: "error",
          workspace: null,
          validation: null,
          error: errorMessage(cause),
        });
      }
    } finally {
      busyRef.current = false;
    }
  }, [service]);

  const refresh = useCallback(async () => {
    await restore();
  }, [restore]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      ...state,
      selectWorkspace: choose,
      changeWorkspace: choose,
      refresh,
    }),
    [state, choose, refresh],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
