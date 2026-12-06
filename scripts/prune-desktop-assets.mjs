// The desktop (Tauri) build renders with the native FFmpeg binary, so the
// browser-only ffmpeg.wasm assets (~32 MB each, single- and multi-threaded) must not
// ship inside the app bundle.
import { rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "out");

for (const name of ["ffmpeg", "ffmpeg-mt"]) {
  const target = join(out, name);
  try {
    await stat(target);
    await rm(target, { recursive: true, force: true });
    console.warn(`[prune-desktop-assets] Removed browser-only out/${name} from the desktop bundle.`);
  } catch {
    // Nothing to prune.
  }
}
