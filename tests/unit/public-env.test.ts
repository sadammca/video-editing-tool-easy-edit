import { afterEach, describe, expect, it, vi } from "vitest";

import { getPublicEnv } from "@/config/env";

describe("getPublicEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("reports the desktop build target when NEXT_PUBLIC_BUILD_TARGET=desktop", () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_TARGET", "desktop");
    expect(getPublicEnv().buildTarget).toBe("desktop");
  });

  it("defaults to the web build target", () => {
    vi.stubEnv("NEXT_PUBLIC_BUILD_TARGET", "");
    expect(getPublicEnv().buildTarget).toBe("web");
  });

  it("reads the app environment from NEXT_PUBLIC_APP_ENV before NODE_ENV", () => {
    vi.stubEnv("NEXT_PUBLIC_APP_ENV", "production");
    expect(getPublicEnv().appEnv).toBe("production");
  });
});
