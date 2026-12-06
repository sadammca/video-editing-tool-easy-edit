// Copies ffmpeg.wasm into public/ffmpeg so the browser renderer is served from
// this origin (no CDN) and is never bundled. The single-threaded core needs no
// COOP/COEP headers. @ffmpeg/ffmpeg spawns a module worker, so the ESM build of
// the core is used; it shares an identical .wasm with the UMD build.
//
// Must run before `next build` (see package.json build scripts). Relying on
// postinstall alone breaks on Vercel when the install cache is restored and
// lifecycle scripts are skipped — public/ffmpeg is gitignored, so the wasm is
// missing and export fails with HTTP 404.
import { copyFile, mkdir, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const coreDist = join(root, "node_modules", "@ffmpeg", "core", "dist");
const ffmpegEsm = join(root, "node_modules", "@ffmpeg", "ffmpeg", "dist", "esm");
const targetDir = join(root, "public", "ffmpeg");
const libDir = join(targetDir, "lib");
// Multi-threaded core (about 3x faster). Only used when the page is cross-origin isolated
// (COOP/COEP headers, see next.config.ts); otherwise the single-threaded core above is used.
const coreMtDist = join(root, "node_modules", "@ffmpeg", "core-mt", "dist", "esm");
const targetMtDir = join(root, "public", "ffmpeg-mt");

async function exists(path) {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

if (!(await exists(coreDist)) || !(await exists(ffmpegEsm))) {
  console.error(
    "[copy-ffmpeg-core] @ffmpeg/core or @ffmpeg/ffmpeg is not installed under node_modules.",
  );
  console.error(
    "[copy-ffmpeg-core] Run `pnpm install`, then rebuild. Browser export needs public/ffmpeg/ffmpeg-core.wasm.",
  );
  process.exit(1);
}

await mkdir(libDir, { recursive: true });
await copyFile(join(coreDist, "esm", "ffmpeg-core.js"), join(targetDir, "ffmpeg-core.js"));
await copyFile(join(coreDist, "esm", "ffmpeg-core.wasm"), join(targetDir, "ffmpeg-core.wasm"));

if (await exists(coreMtDist)) {
  await mkdir(targetMtDir, { recursive: true });
  for (const name of ["ffmpeg-core.js", "ffmpeg-core.wasm", "ffmpeg-core.worker.js"]) {
    await copyFile(join(coreMtDist, name), join(targetMtDir, name));
  }
} else {
  console.warn(
    "[copy-ffmpeg-core] @ffmpeg/core-mt is not installed; browser export stays single-threaded.",
  );
}

const libFiles = (await readdir(ffmpegEsm)).filter((name) => name.endsWith(".js"));
for (const name of libFiles) {
  await copyFile(join(ffmpegEsm, name), join(libDir, name));
}

const wasmStat = await stat(join(targetDir, "ffmpeg-core.wasm"));
if (wasmStat.size < 1_000_000) {
  console.error(
    `[copy-ffmpeg-core] public/ffmpeg/ffmpeg-core.wasm looks truncated (${wasmStat.size} bytes).`,
  );
  process.exit(1);
}

console.warn(
  `[copy-ffmpeg-core] Copied ffmpeg-core.{js,wasm} (${wasmStat.size} bytes) and ${libFiles.length} @ffmpeg/ffmpeg modules to public/ffmpeg.`,
);
