import { chromium } from "@playwright/test";

const browser = await chromium.launch();

// 1) Make a 10 s 1080p H.264 clip with audio using ffmpeg.wasm inside the app origin.
const maker = await browser.newPage();
maker.on("framenavigated", (f) => console.log("maker nav", f.url()));
maker.on("crash", () => console.log("maker crashed"));
maker.on("console", (m) => console.log("maker console", m.text().slice(0, 200)));
await maker.goto("http://localhost:3000/ffmpeg/lib/const.js");
const clip = await maker.evaluate(async () => {
  const lib = await import(location.origin + "/ffmpeg/lib/index.js");
  const f = new lib.FFmpeg();
  await f.load({
    coreURL: location.origin + "/ffmpeg/ffmpeg-core.js",
    wasmURL: location.origin + "/ffmpeg/ffmpeg-core.wasm",
  });
  await f.exec([
    "-f", "lavfi", "-i", "testsrc2=s=1920x1080:r=30:d=10",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=10",
    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "clip.mp4",
  ]);
  const data = await f.readFile("clip.mp4");
  f.terminate();
  let bin = "";
  for (let i = 0; i < data.length; i += 0x8000) bin += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(bin);
});
await maker.close();
const buffer = Buffer.from(clip, "base64");
console.log("clip bytes", buffer.length);

async function run(label, { isolated }) {
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const logs = [];
  page.on("pageerror", (e) => logs.push(`[pageerror] ${e.message.slice(0, 200)}`));
  page.on("console", (m) => m.type() === "error" && logs.push(`[console] ${m.text().slice(0, 200)}`));
  if (!isolated) {
    await page.addInitScript(() => {
      // Simulates a browser without SharedArrayBuffer so the app picks the single-threaded core.
      Object.defineProperty(window, "SharedArrayBuffer", { value: undefined, configurable: true });
    });
  }
  await page.goto("http://localhost:3000/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill(`Probe ${label}`);
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL(/\/editor\?project=/);
  await page.getByLabel("Import media files").setInputFiles({ name: "clip.mp4", mimeType: "video/mp4", buffer });
  await page.getByText(/Imported \d+ file/).waitFor();
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).first().click();
  await page.getByRole("button", { name: "Export" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Start export" }).waitFor();
  const coi = await page.evaluate(() => `${crossOriginIsolated}/sab=${typeof SharedArrayBuffer}`);
  await page.waitForTimeout(1500); // let prefetch finish so we time rendering only
  const downloadP = page.waitForEvent("download", { timeout: 240000 }).catch(() => null);
  const t0 = Date.now();
  await dialog.getByRole("button", { name: "Start export" }).click();
  let renderStart = null;
  let last = "";
  for (let i = 0; i < 2400; i += 1) {
    const text = (await dialog.locator('[role="status"]').last().innerText().catch(() => "")).replace(/\s+/g, " ");
    if (text !== last) {
      last = text;
      if (renderStart === null && /Rendering/.test(text)) renderStart = Date.now();
    }
    if (/^Done|^Failed/.test(text)) break;
    if (Date.now() - t0 > 230000) break;
    await page.waitForTimeout(100);
  }
  const download = await downloadP;
  const alert = await dialog.getByRole("alert").innerText().catch(() => "");
  console.log(
    `${label}: isolated=${coi} total=${((Date.now() - t0) / 1000).toFixed(1)}s render=${
      renderStart ? ((Date.now() - renderStart) / 1000).toFixed(1) : "n/a"
    }s final="${last.slice(0, 80)}" download=${download ? download.suggestedFilename() : "NONE"} ${alert ? "ALERT:" + alert.slice(0, 300) : ""}`,
  );
  if (logs.length) console.log(logs.slice(0, 5).join("\n"));
  await context.close();
}

await run("single-thread", { isolated: false });
await run("multi-thread", { isolated: true });
await browser.close();
