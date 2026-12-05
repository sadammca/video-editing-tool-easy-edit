/**
 * Thin, lazily-loaded wrapper around the Tauri IPC bridge.
 *
 * The `@tauri-apps/api` module is imported dynamically so the browser bundle
 * and server rendering never evaluate Tauri globals eagerly.
 */

type InvokeFn = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;

export class TauriCommandError extends Error {
  readonly command: string;
  readonly nativeCause?: unknown;

  constructor(command: string, message: string, nativeCause?: unknown) {
    super(`[tauri:${command}] ${message}`);
    this.name = "TauriCommandError";
    this.command = command;
    this.nativeCause = nativeCause;
  }
}

async function getInvoke(): Promise<InvokeFn> {
  const mod = await import("@tauri-apps/api/core");
  return mod.invoke as InvokeFn;
}

function toMessage(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }
  if (error instanceof Error) {
    return error.message;
  }
  if (error && typeof error === "object" && "message" in error) {
    const maybe = (error as { message?: unknown }).message;
    if (typeof maybe === "string") {
      return maybe;
    }
  }
  return "Unknown native command failure";
}

/** Invoke a registered Tauri command, normalizing thrown errors. */
export async function invokeCommand<T>(
  command: string,
  args?: Record<string, unknown>,
): Promise<T> {
  if (typeof window === "undefined") {
    throw new TauriCommandError(command, "Tauri commands can only run in the desktop webview.");
  }
  try {
    const invoke = await getInvoke();
    return await invoke<T>(command, args);
  } catch (error) {
    throw new TauriCommandError(command, toMessage(error), error);
  }
}
