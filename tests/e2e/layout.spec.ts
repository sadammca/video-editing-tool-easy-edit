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

    await page.getByLabel("Export").click({ timeout: 5_000 });
    const dialog = page.getByRole("dialog").filter({ hasText: /Format|MP4/i }).first();
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    const dialogBox = await dialog.boundingBox();
    expect(dialogBox).toBeTruthy();
    if (dialogBox && viewport) {
      expect(dialogBox.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(dialogBox.height).toBeLessThanOrEqual(viewport.height + 1);
    }

    await page.screenshot({
      path: `test-results/layout-${testInfo.project.name}.png`,
      fullPage: false,
    });
  });
});
