import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { WaveformProgress } from "@/components/ui/waveform-progress";
import {
  loadFfmpegCore,
  resetFfmpegCoreLoader,
} from "@/lib/platform/browser/ffmpeg-core-loader";

describe("WaveformProgress", () => {
  it("exposes the real percentage and fills bars proportionally", () => {
    render(<WaveformProgress percent={50} bars={10} label="Loading renderer" />);
    const bar = screen.getByRole("progressbar", { name: "Loading renderer" });
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
    const filled = Array.from(bar.children).filter((child) =>
      child.className.includes("bg-primary"),
    );
    // 5 filled bars + the pulsing frontier bar.
    expect(filled.length).toBe(6);
  });

  it("clamps out-of-range values and omits aria-valuenow when indeterminate", () => {
    const { rerender } = render(<WaveformProgress percent={250} bars={4} label="Render" />);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    rerender(<WaveformProgress percent={null} bars={4} label="Render" />);
    expect(screen.getByRole("progressbar").hasAttribute("aria-valuenow")).toBe(false);
  });
});

describe("loadFfmpegCore", () => {
  afterEach(() => {
    resetFfmpegCoreLoader();
    vi.unstubAllGlobals();
  });

  function stubFetch(totalBytes: number) {
    const fetchMock = vi.fn(async (url: string) => {
      const size = url.endsWith(".wasm") ? totalBytes : 10;
      const half = new Uint8Array(Math.floor(size / 2));
      const rest = new Uint8Array(size - half.byteLength);
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(half);
          controller.enqueue(rest);
          controller.close();
        },
      });
      return new Response(stream, { headers: { "content-length": String(size) } });
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("caches", undefined);
    Object.defineProperty(URL, "createObjectURL", {
      value: () => "blob:test",
      configurable: true,
      writable: true,
    });
    return fetchMock;
  }

  it("reports monotonic byte progress ending at 100 and downloads once", async () => {
    const fetchMock = stubFetch(1000);
    const seen: number[] = [];
    const urls = await loadFfmpegCore("st", (percent) => seen.push(percent));
    await loadFfmpegCore("st");

    expect(urls).toEqual({
      variant: "st",
      coreURL: "blob:test",
      wasmURL: "blob:test",
      workerURL: undefined,
    });
    expect(seen[seen.length - 1]).toBe(100);
    expect(seen).toContain(50);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not memoise a failed download", async () => {
    vi.stubGlobal("caches", undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 500 })));
    await expect(loadFfmpegCore("st")).rejects.toThrow(/HTTP 500/);

    const fetchMock = stubFetch(100);
    await loadFfmpegCore("st");
    expect(fetchMock).toHaveBeenCalled();
  });
});
