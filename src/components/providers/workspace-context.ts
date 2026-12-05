"use client";

import { createContext, useContext } from "react";

import type { WorkspaceState } from "@/types/state";

export interface WorkspaceContextValue extends WorkspaceState {
  selectWorkspace: () => Promise<void>;
  changeWorkspace: () => Promise<void>;
  refresh: () => Promise<void>;
}

export const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error("useWorkspace must be used within a <WorkspaceProvider>.");
  }
  return context;
}
