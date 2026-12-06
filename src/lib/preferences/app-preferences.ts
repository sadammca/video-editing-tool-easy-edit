import type { FrameRate, ResolutionId } from "@/features/projects/types";

export const APP_PREFERENCES_STORAGE_KEY = "video-studio.app-preferences.v1";

export interface AppPreferences {
  defaultResolution: ResolutionId;
  defaultFrameRate: FrameRate;
  reduceMotion: boolean;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  defaultResolution: "1080p",
  defaultFrameRate: 30,
  reduceMotion: false,
};

export function loadAppPreferences(): AppPreferences {
  if (typeof window === "undefined") {
    return { ...DEFAULT_APP_PREFERENCES };
  }
  try {
    const raw = window.localStorage.getItem(APP_PREFERENCES_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_APP_PREFERENCES };
    }
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      defaultResolution:
        parsed.defaultResolution === "720p" ||
        parsed.defaultResolution === "1080p" ||
        parsed.defaultResolution === "1440p" ||
        parsed.defaultResolution === "4k"
          ? parsed.defaultResolution
          : DEFAULT_APP_PREFERENCES.defaultResolution,
      defaultFrameRate: ([24, 25, 30, 50, 60] as const).includes(
        parsed.defaultFrameRate as FrameRate,
      )
        ? (parsed.defaultFrameRate as FrameRate)
        : DEFAULT_APP_PREFERENCES.defaultFrameRate,
      reduceMotion: Boolean(parsed.reduceMotion),
    };
  } catch {
    return { ...DEFAULT_APP_PREFERENCES };
  }
}

export function saveAppPreferences(prefs: AppPreferences): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(APP_PREFERENCES_STORAGE_KEY, JSON.stringify(prefs));
}

export function applyReduceMotion(enabled: boolean): void {
  if (typeof document === "undefined") {
    return;
  }
  document.documentElement.dataset.reduceMotion = enabled ? "true" : "false";
}
