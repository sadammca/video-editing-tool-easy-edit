"use client";
/* eslint-disable react-hooks/set-state-in-effect -- platform bootstrap must read
 * browser/Tauri globals after mount to avoid SSR and hydration mismatches. */

import { useCallback, useEffect, useMemo, useState } from "react";

import { createPlatformService } from "@/lib/platform";
import { applyReduceMotion, loadAppPreferences } from "@/lib/preferences/app-preferences";
import type { PlatformService } from "@/types";

import { PlatformContext, type PlatformContextValue } from "./platform-context";

interface PlatformProviderProps {
  children: React.ReactNode;
}

/**
 * Resolves the platform service after mount so no browser globals are touched
 * during server rendering or static generation.
 */
export function PlatformProvider({ children }: PlatformProviderProps) {
  const [service, setService] = useState<PlatformService | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    applyReduceMotion(loadAppPreferences().reduceMotion);
  }, []);

  useEffect(() => {
    let active = true;
    try {
      const next = createPlatformService();
      if (active) {
        setService(next);
        setError(null);
      }
    } catch (cause) {
      if (active) {
        setError(cause instanceof Error ? cause.message : "Unable to initialize platform.");
      }
    }
    return () => {
      active = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setService(null);
    setError(null);
    setAttempt((value) => value + 1);
  }, []);

  const value = useMemo<PlatformContextValue>(
    () => ({ service, ready: service !== null, error, retry }),
    [service, error, retry],
  );

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
}
