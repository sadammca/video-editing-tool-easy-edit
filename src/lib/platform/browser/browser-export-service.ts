import type { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile } from "@ffmpeg/util";

import {
  BROWSER_FONT_PATH,
  BROWSER_X264_PRESET,
  EXPORT_MIME_TYPES,
  clampPercent,
  logHasAudioStream,
  markVideoClipsWithoutAudio,
  parseFfmpegLogTimeMs,
  prepareBrowserFfmpegArgs,
} from "@/lib/export/browser-render-args";
import { buildRenderPlan, type RenderPlan } from "@/lib/export/render-plan";
import { createId } from "@/lib/utilities/id";
import {
  UnsupportedOperationError,
  type ExportCapabilities,
  type ExportProgress,
  type ExportRequest,
  type ExportService,
  type JobHandle,
  type MediaReference,
  type MediaService,
} from "@/types";

import { browserRuntime } from "./browser-runtime";
import {
  loadFfmpegCore,
  preferredCoreVariant,
  type CoreVariant,
} from "./ffmpeg-core-loader";

// Served from public/ffmpeg by scripts/copy-ffmpeg-core.mjs. @ffmpeg/ffmpeg is
// loaded unbundled because its worker URL cannot be resolved by the bundler.
const FFMPEG_LIB_PATH = "/ffmpeg/lib/index.js";
const FONT_ASSET_PATH = "/ffmpeg/fonts/Inter-Regular.ttf";
const LOG_TAIL_LINES = 30;
/** Compiling the wasm normally takes well under a second; this only guards a wedged worker. */
const RENDERER_START_TIMEOUT_MS = 30_000;

interface BrowserExportJob {
  progress: ExportProgress;
  ffmpeg: FFmpeg | null;
  url: string | null;
  cancelled: boolean;
}

function assetUrl(path: string): string {
  return new URL(path, window.location.origin).toString();
}

function fileNameOf(path: string): string {
  return path.split(/[\\/]/).pop() || path;
}

/**
 * Browser renderer: runs the shared FFmpeg render plan inside this tab with
 * the single-threaded ffmpeg.wasm core served from /ffmpeg. Output is real
 * encoded media offered as a download and saved best-effort to the workspace.
 */
export class BrowserExportService implements ExportService {
  readonly compositionOnly = true;
  private readonly jobs = new Map<string, BrowserExportJob>();

  constructor(private readonly media: MediaService) {}

  isAvailable(): boolean {
    return typeof WebAssembly !== "undefined";
  }

  async getCapabilities(): Promise<ExportCapabilities> {
    if (!this.isAvailable()) {
      return {
        available: false,
        ffmpegInstalled: false,
        ffprobeInstalled: false,
        supportedFormats: [],
        reason:
          "This browser does not support WebAssembly, so the in-browser renderer cannot run.",
      };
    }
    return {
      available: true,
      ffmpegInstalled: true,
      ffprobeInstalled: false,
      // WebM (libvpx-vp9) is NOT offered: the VP9 encoder in @ffmpeg/core 0.12.10 crashes
      // with "memory access out of bounds" on the first frame for every option set tried
      // (verified in Phase 10; VP8 and H.264 work).
      supportedFormats: ["mp4", "mov"],
      reason:
        "Renders in this browser tab with ffmpeg.wasm. Keep the tab open. MP4 and MOV only; WebM is not available in the browser renderer.",
    };
  }

  async start(request: ExportRequest): Promise<JobHandle> {
    if (!this.isAvailable()) {
      throw new UnsupportedOperationError(
        "exports.start",
        "browser",
        "This browser does not support WebAssembly, so the in-browser renderer cannot run.",
      );
    }
    if (!request.composition || !request.mediaItems) {
      throw new UnsupportedOperationError(
        "exports.start",
        "browser",
        "The browser renderer only exports full project compositions. Batch processing requires the desktop app.",
      );
    }

    const outputName = `out.${request.format}`;
    const plan = buildRenderPlan({
      composition: request.composition,
      mediaItems: request.mediaItems,
      workspaceRoot: request.workspaceRoot,
      outputPath: outputName,
      fontFile: BROWSER_FONT_PATH,
      x264Preset: BROWSER_X264_PRESET,
    });

    const jobId = createId("export");
    this.jobs.set(jobId, {
      progress: { jobId, stage: "Loading renderer", percent: 0 },
      ffmpeg: null,
      url: null,
      cancelled: false,
    });
    void this.run(jobId, request, plan, outputName, request.mediaItems);
    return { jobId };
  }

  async getProgress(jobId: string): Promise<ExportProgress | null> {
    const job = this.jobs.get(jobId);
    return job ? { ...job.progress } : null;
  }

  async cancel(jobId: string): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job || job.progress.completed || job.progress.failed) {
      return;
    }
    job.cancelled = true;
    job.ffmpeg?.terminate();
    job.ffmpeg = null;
    if (job.url) {
      URL.revokeObjectURL(job.url);
      job.url = null;
    }
    job.progress = {
      jobId,
      stage: "Cancelled",
      percent: null,
      failed: true,
      error: "Export cancelled",
    };
  }

  async openOutputLocation(_path: string): Promise<boolean> {
    return false;
  }

  private update(jobId: string, patch: Partial<ExportProgress>): BrowserExportJob | null {
    const job = this.jobs.get(jobId);
    if (!job || job.cancelled) {
      return null;
    }
    job.progress = { ...job.progress, ...patch, jobId };
    return job;
  }

  /**
   * Start downloading the renderer core ahead of an export (called when the export dialog
   * opens) so "Start export" does not wait on a 32 MB download. Resolves once the core is
   * cached in memory; failures are ignored here and surface when an export actually runs.
   */
  async prepare(): Promise<void> {
    if (!this.isAvailable()) return;
    await loadFfmpegCore(preferredCoreVariant()).catch(() => undefined);
  }

  /**
   * Starts the multi-threaded core when the page is cross-origin isolated and falls back to
   * the single-threaded core if it cannot start, so export never depends on SharedArrayBuffer.
   */
  private async loadFfmpeg(jobId: string): Promise<{ ffmpeg: FFmpeg; variant: CoreVariant }> {
    const preferred = preferredCoreVariant();
    try {
      return { ffmpeg: await this.startCore(jobId, preferred), variant: preferred };
    } catch (cause) {
      if (preferred === "st" || this.jobs.get(jobId)?.cancelled) throw cause;
      return { ffmpeg: await this.startCore(jobId, "st"), variant: "st" };
    }
  }

  private async startCore(jobId: string, variant: CoreVariant): Promise<FFmpeg> {
    // Real byte progress; held below 100 until the wasm has also been compiled and started.
    const core = await loadFfmpegCore(variant, (percent) =>
      this.update(jobId, {
        stage: "Loading renderer",
        percent: Math.min(99, Math.round(percent)),
        etaSeconds: null,
      }),
    );
    const lib = (await import(
      /* webpackIgnore: true */ /* turbopackIgnore: true */ assetUrl(FFMPEG_LIB_PATH)
    )) as typeof import("@ffmpeg/ffmpeg");
    const ffmpeg = new lib.FFmpeg();
    const abort = new AbortController();
    const timer = window.setTimeout(() => abort.abort(), RENDERER_START_TIMEOUT_MS);
    try {
      await ffmpeg.load(
        { coreURL: core.coreURL, wasmURL: core.wasmURL, workerURL: core.workerURL },
        { signal: abort.signal },
      );
    } catch (cause) {
      ffmpeg.terminate();
      if (abort.signal.aborted) {
        throw new Error(
          "The renderer did not start within 30 seconds. Web workers appear to be blocked or stuck in this browser tab. Reload the page, or open the editor in a regular browser window, and try again.",
        );
      }
      throw cause;
    } finally {
      window.clearTimeout(timer);
    }
    return ffmpeg;
  }

  private async readInput(
    path: string,
    reference: MediaReference | undefined,
  ): Promise<Uint8Array> {
    try {
      return await browserRuntime.readBinaryFile(path);
    } catch (primary) {
      if (!reference) throw primary;
      const url = await this.media.createPreviewUrl(reference);
      if (!url) throw primary;
      try {
        return await fetchFile(url);
      } finally {
        this.media.releasePreviewUrl(url);
      }
    }
  }

  /** Media ids of video inputs that contain no audio stream (probed via `ffmpeg -i`). */
  private async probeSilentVideos(
    ffmpeg: FFmpeg,
    plan: RenderPlan,
    virtualNames: readonly string[],
  ): Promise<Set<string>> {
    const silent = new Set<string>();
    for (let i = 0; i < plan.inputs.length; i += 1) {
      const input = plan.inputs[i]!;
      if (input.kind !== "video") continue;
      const lines: string[] = [];
      const collect = ({ message }: { message: string }) => lines.push(message);
      ffmpeg.on("log", collect);
      try {
        // Exits non-zero ("at least one output file must be specified") after listing streams.
        await ffmpeg.exec(["-hide_banner", "-i", virtualNames[i]!]);
      } finally {
        ffmpeg.off("log", collect);
      }
      if (!logHasAudioStream(lines)) {
        silent.add(input.mediaId);
      }
    }
    return silent;
  }

  private async run(
    jobId: string,
    request: ExportRequest,
    plan: RenderPlan,
    outputName: string,
    mediaItems: MediaReference[],
  ): Promise<void> {
    const written: string[] = [];
    const logTail: string[] = [];
    let ffmpeg: FFmpeg | null = null;
    let coreVariant: CoreVariant = "st";
    let percent = 0;
    // The estimate is based on encoding speed only; download and media prep time would inflate it.
    let renderStartedAt: number | null = null;

    const setPercent = (value: number, stage = "Rendering") => {
      const next = clampPercent(value);
      if (next > percent) {
        percent = next;
      }
      const shown = Math.min(99, percent);
      const etaSeconds =
        renderStartedAt !== null && shown >= 3
          ? Math.max(0, Math.round(((Date.now() - renderStartedAt) / 1000) * ((100 - shown) / shown)))
          : null;
      this.update(jobId, { stage, percent: shown, etaSeconds });
    };

    try {
      const loaded = await this.loadFfmpeg(jobId);
      ffmpeg = loaded.ffmpeg;
      coreVariant = loaded.variant;
      const job = this.jobs.get(jobId);
      if (!job || job.cancelled) {
        ffmpeg.terminate();
        return;
      }
      job.ffmpeg = ffmpeg;

      this.update(jobId, { stage: "Preparing media", percent: 0, etaSeconds: null });
      const fontBytes = new Uint8Array(
        await (await fetch(assetUrl(FONT_ASSET_PATH))).arrayBuffer(),
      );
      await ffmpeg.createDir("/fonts");
      await ffmpeg.writeFile(BROWSER_FONT_PATH, fontBytes);
      written.push(BROWSER_FONT_PATH);

      const prepared = prepareBrowserFfmpegArgs(plan.ffmpegArgs, plan.inputs);
      const { virtualNames } = prepared;
      let args = prepared.args;
      const byId = new Map(mediaItems.map((item) => [item.id, item]));
      for (let i = 0; i < plan.inputs.length; i += 1) {
        const input = plan.inputs[i]!;
        const reference = byId.get(input.mediaId);
        let bytes: Uint8Array;
        try {
          bytes = await this.readInput(input.path, reference);
        } catch (cause) {
          throw new Error(
            `Could not read "${reference?.name ?? fileNameOf(input.path)}" from browser storage: ${
              cause instanceof Error ? cause.message : String(cause)
            }`,
          );
        }
        if (this.jobs.get(jobId)?.cancelled) return;
        await ffmpeg.writeFile(virtualNames[i]!, bytes);
        written.push(virtualNames[i]!);
      }

      // Browser metadata cannot say whether a video has audio, and the plan references
      // `[N:a]` for video clips. Probe the files and rebuild the plan for silent videos.
      const silent = await this.probeSilentVideos(ffmpeg, plan, virtualNames);
      if (this.jobs.get(jobId)?.cancelled) return;
      if (silent.size > 0 && request.composition) {
        const rebuilt = buildRenderPlan({
          composition: markVideoClipsWithoutAudio(request.composition, silent),
          mediaItems,
          workspaceRoot: request.workspaceRoot,
          outputPath: outputName,
          fontFile: BROWSER_FONT_PATH,
          x264Preset: BROWSER_X264_PRESET,
        });
        const sameInputs =
          rebuilt.inputs.length === plan.inputs.length &&
          rebuilt.inputs.every((input, index) => input.path === plan.inputs[index]!.path);
        if (!sameInputs) {
          throw new Error("Internal error: render inputs changed after probing for silent video.");
        }
        args = prepareBrowserFfmpegArgs(rebuilt.ffmpegArgs, rebuilt.inputs).args;
      }

      ffmpeg.on("progress", ({ progress }) => {
        setPercent(progress * 100);
      });
      ffmpeg.on("log", ({ message }) => {
        logTail.push(message);
        if (logTail.length > LOG_TAIL_LINES) logTail.shift();
        const timeMs = parseFfmpegLogTimeMs(message);
        if (timeMs !== null && plan.durationMs > 0) {
          setPercent((timeMs / plan.durationMs) * 100);
        }
      });

      if (coreVariant === "mt") {
        // x264 uses all threads, but ffmpeg's threaded filter graph deadlocks in the wasm
        // multi-threaded core (the render hangs at 0%), so the filter graph stays single-threaded.
        args = ["-filter_complex_threads", "1", "-filter_threads", "1", ...args];
      }
      this.update(jobId, { stage: "Rendering", percent: 0, etaSeconds: null });
      renderStartedAt = Date.now();
      written.push(outputName);
      const exitCode = await ffmpeg.exec(args);
      if (this.jobs.get(jobId)?.cancelled) return;
      if (exitCode !== 0) {
        throw new Error(
          `FFmpeg exited with code ${exitCode}.\n${logTail.join("\n")}`.trim(),
        );
      }

      this.update(jobId, { stage: "Finalizing", percent: 99, etaSeconds: null });
      const bytes = await ffmpeg.readFile(outputName);
      if (typeof bytes === "string" || bytes.byteLength === 0) {
        throw new Error("FFmpeg did not produce an output file.");
      }
      const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], {
        type: EXPORT_MIME_TYPES[request.format],
      });
      const downloadUrl = URL.createObjectURL(blob);
      const outputFilename = request.destination
        ? fileNameOf(request.destination)
        : `export.${request.format}`;

      let savedPath: string | null = null;
      let message: string | undefined;
      if (request.destination && browserRuntime.isWorkspacePath(request.destination)) {
        try {
          await browserRuntime.writeBinaryFile(request.destination, bytes);
          savedPath = request.destination;
        } catch (cause) {
          message = `Downloaded only; a copy could not be saved to browser storage (${
            cause instanceof Error ? cause.message : String(cause)
          }).`;
        }
      } else {
        message = "Downloaded only; the chosen location is not browser storage.";
      }

      const finished = this.update(jobId, {
        stage: "Done",
        percent: 100,
        completed: true,
        outputPath: savedPath,
        outputFilename,
        downloadUrl,
        message,
      });
      if (finished) {
        finished.url = downloadUrl;
      } else {
        URL.revokeObjectURL(downloadUrl);
      }
    } catch (cause) {
      if (this.jobs.get(jobId)?.cancelled) return;
      const detail = cause instanceof Error ? cause.message : String(cause);
      this.update(jobId, {
        stage: "Failed",
        percent: null,
        failed: true,
        error: detail.includes("FFmpeg exited")
          ? detail
          : logTail.length > 0
            ? `${detail}\n${logTail.join("\n")}`
            : detail,
      });
    } finally {
      const job = this.jobs.get(jobId);
      if (ffmpeg && !job?.cancelled) {
        for (const path of written) {
          await ffmpeg.deleteFile(path).catch(() => undefined);
        }
        await ffmpeg.deleteDir("/fonts").catch(() => undefined);
        // Release the ~2 GB WebAssembly heap once the job is finished.
        ffmpeg.terminate();
      }
      if (job) job.ffmpeg = null;
    }
  }
}
