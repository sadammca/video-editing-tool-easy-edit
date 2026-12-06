import { afterEach, describe, expect, it } from "vitest";

import {
  APP_PREFERENCES_STORAGE_KEY,
  DEFAULT_APP_PREFERENCES,
  loadAppPreferences,
  saveAppPreferences,
} from "@/lib/preferences/app-preferences";

describe("app preferences", () => {
  afterEach(() => {
    window.localStorage.removeItem(APP_PREFERENCES_STORAGE_KEY);
  });

  it("returns defaults when storage is empty", () => {
    expect(loadAppPreferences()).toEqual(DEFAULT_APP_PREFERENCES);
  });

  it("round-trips resolution, frame rate and reduce motion", () => {
    saveAppPreferences({
      defaultResolution: "720p",
      defaultFrameRate: 24,
      reduceMotion: true,
    });
    expect(loadAppPreferences()).toEqual({
      defaultResolution: "720p",
      defaultFrameRate: 24,
      reduceMotion: true,
    });
  });

  it("falls back on corrupt JSON", () => {
    window.localStorage.setItem(APP_PREFERENCES_STORAGE_KEY, "{not-json");
    expect(loadAppPreferences()).toEqual(DEFAULT_APP_PREFERENCES);
  });
});
