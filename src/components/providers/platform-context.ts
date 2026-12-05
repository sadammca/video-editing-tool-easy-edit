"use client";

import { createContext, useContext } from "react";

import type { PlatformService } from "@/types";

export interface PlatformContextValue {
  service: PlatformService | null;
  ready: boolean;
  error: string | null;
  retry: () => void;
}

export const PlatformContext = createContext<PlatformContextValue | null>(null);

export function usePlatform(): PlatformContextValue {
  const context = useContext(PlatformContext);
  if (!context) {
    throw new Error("usePlatform must be used within a <PlatformProvider>.");
  }
  return context;
}
