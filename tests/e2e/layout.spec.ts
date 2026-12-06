import { expect, test } from "@playwright/test";

async function openEditor(page: import("@playwright/test").Page) {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill(`Layout ${test.info().project.name}`);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
}

test.describe("editor layout matrix", () => {
  test("keeps preview aspect ratio, unique timecode, and reachable chrome", async ({
    page,
  }, testInfo) => {
    test.setTimeout(60_000);
    await openEditor(page);

    const viewport = page.viewportSize();
    expect(viewport).toBeTruthy();
    const width = viewport!.width;

    await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Editor tools" }).first()).toBeVisible();

    const frame = page.locator("[data-preview-frame]");
    await expect(frame).toBeVisible();
    await expect
      .poll(async () => {
        const box = await frame.boundingBox();
        return box ? box.width * box.height : 0;
      }, { timeout: 10_000 })
      .toBeGreaterThan(0);

    const box = await frame.boundingBox();
    expect(box).toBeTruthy();
    if (box && box.height > 0) {
      expect(box.width / box.height).toBeCloseTo(16 / 9, 1);
    }

    await expect(page.locator("[data-preview-timecode]")).toHaveCount(1);
    await expect(page.locator("[data-timeline-duration]")).toHaveCount(1);

    const overflowX = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowX).toBeLessThanOrEqual(1);

    // Timeline chrome must not collide: title row and actions stay within the region.
    const timeline = page.getByRole("region", { name: "Timeline" });
    const chrome = timeline.locator("[data-timeline-chrome]");
    await expect(chrome).toBeVisible();
    const chromeBox = await chrome.boundingBox();
    const timelineBox = await timeline.boundingBox();
    expect(chromeBox).toBeTruthy();
    expect(timelineBox).toBeTruthy();
    if (chromeBox && timelineBox) {
      expect(chromeBox.x).toBeGreaterThanOrEqual(timelineBox.x - 1);
      expect(chromeBox.x + chromeBox.width).toBeLessThanOrEqual(timelineBox.x + timelineBox.width + 1);
    }
    await expect(page.getByLabel("Split selected clip at playhead")).toBeVisible();
    await expect(page.getByLabel("Add video track")).toBeVisible();
    await expect(page.getByLabel("Add audio track")).toBeVisible();
    await expect(page.getByLabel("Ripple delete")).toBeVisible();
    await expect(page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "Undo" })).toBeVisible();
    if (width >= 1024) {
      await page.getByLabel("Add video track").click();
      await expect(page.getByLabel("Reorder Video 2 track")).toBeVisible();
      await expect(page.locator('[data-track-badge="V2"]')).toBeVisible();
    }
    // Desktop editor chrome (≥768) uses a zoom slider; phones keep ± buttons.
    if (width >= 768) {
      await expect(page.getByRole("slider", { name: "Timeline zoom" })).toBeVisible();
    } else {
      await expect(page.getByLabel("Zoom out timeline")).toBeVisible();
    }

    if (width >= 1024) {
      const zoom = page.getByLabel("Preview zoom");
      await zoom.focus();
      for (let step = 0; step < 20; step += 1) {
        await page.keyboard.press("ArrowRight");
      }
      await expect
        .poll(async () => Number(await frame.getAttribute("data-preview-zoom")), {
          timeout: 5_000,
        })
        .toBeGreaterThan(100);
      const scrollable = await page.locator("[data-preview-viewport]").evaluate((node) => {
        return node.scrollWidth > node.clientWidth + 1 || node.scrollHeight > node.clientHeight + 1;
      });
      expect(scrollable).toBe(true);
      await page.getByRole("button", { name: "Fit" }).click();
      await expect(frame).toHaveAttribute("data-preview-zoom", "100");
    } else {
      // Below lg the tool rail is a horizontal bar; open a sheet via Image tool.
      const tools = page.getByRole("navigation", { name: "Editor tools" }).last();
      await expect(tools.getByRole("button", { name: /^Image$/ })).toBeVisible();
      await tools.getByRole("button", { name: /^Image$/ }).click({ timeout: 5_000 });
      await expect(page.locator('[data-editor-sheet]')).toBeVisible({ timeout: 5_000 });
      await page.locator('[data-editor-sheet]').getByRole("button", { name: "Close panel" }).click({
        force: true,
        timeout: 5_000,
      });
      await expect(page.locator('[data-editor-sheet]')).toHaveCount(0, { timeout: 5_000 });
    }

    // Empty projects keep Export disabled (product rule). Dialog open + MP4 flow is covered
    // in app.spec browser-export tests after a clip is added; here we only assert chrome reachability.
    const exportButton = page.getByRole("button", { name: /Export/ }).first();
    await expect(exportButton).toBeVisible({ timeout: 5_000 });
    const exportBox = await exportButton.boundingBox();
    expect(exportBox).toBeTruthy();
    if (exportBox && viewport) {
      expect(exportBox.x).toBeGreaterThanOrEqual(0);
      expect(exportBox.y).toBeGreaterThanOrEqual(0);
      expect(exportBox.x + exportBox.width).toBeLessThanOrEqual(viewport.width + 1);
    }
    await expect(exportButton).toBeDisabled();

    await page.screenshot({
      path: `test-results/layout-${testInfo.project.name}.png`,
      fullPage: false,
    });
  });
});
