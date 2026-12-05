/** Runtime platform identity. */
export type PlatformKind = "browser" | "desktop";

export interface PlatformInfo {
  kind: PlatformKind;
  isDesktop: boolean;
  isBrowser: boolean;
  /** Application version, when reported by the native shell. */
  appVersion?: string;
  /** Tauri runtime version, when running on desktop. */
  tauriVersion?: string;
}

/** Version identity reported by the active runtime. */
export interface AppInfo {
  name: string;
  version: string;
  tauriVersion?: string;
}

/**
 * Feature flags describing what the active platform can do.
 * The UI must branch on these instead of assuming native capabilities.
 */
export interface PlatformCapabilities {
  nativeFileSystem: boolean;
  nativeDirectoryPicker: boolean;
  ffmpeg: boolean;
  persistentWorkspace: boolean;
}

/**
 * Thrown when a desktop-only operation is invoked on an unsupported platform.
 * This is intentional: browser builds never silently simulate native behavior.
 */
export class UnsupportedOperationError extends Error {
  readonly operation: string;
  readonly platform: PlatformKind;

  constructor(operation: string, platform: PlatformKind, message?: string) {
    super(
      message ??
        `Operation "${operation}" is not supported on the ${platform} platform.`,
    );
    this.name = "UnsupportedOperationError";
    this.operation = operation;
    this.platform = platform;
  }
}

export function isUnsupportedOperationError(error: unknown): error is UnsupportedOperationError {
  return error instanceof UnsupportedOperationError;
}
