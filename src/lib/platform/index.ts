import type { PlatformService } from "@/types";

import { BrowserPlatformService } from "./browser/browser-adapter";
import { DesktopPlatformService } from "./desktop/desktop-adapter";
import { detectPlatformKind, isTauriRuntime } from "./detect";

export { detectPlatformKind, isTauriRuntime };

/**
 * Create the platform service for the current runtime.
 * Must be called from a client context (inside an effect), never during SSR
 * module initialization.
 */
export function createPlatformService(): PlatformService {
  return detectPlatformKind() === "desktop"
    ? new DesktopPlatformService()
    : new BrowserPlatformService();
}

export { BrowserPlatformService } from "./browser/browser-adapter";
export { DesktopPlatformService } from "./desktop/desktop-adapter";
