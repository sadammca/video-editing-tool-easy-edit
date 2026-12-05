// The desktop (Tauri) build renders with the native FFmpeg binary, so the
// browser-only ffmpeg.wasm assets (~32 MB) must not ship inside the app bundle.
import { rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const target = join(dirname(fileURLToPath(import.meta.url)), "..", "out", "ffmpeg");

try {
  await stat(target);
  await rm(target, { recursive: true, force: true });
  console.warn("[prune-desktop-assets] Removed browser-only out/ffmpeg from the desktop bundle.");
} catch {
  // Nothing to prune.
}
