import { expect, test } from "@playwright/test";

test("dashboard renders the local-first shell", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome to Easy Editing" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recent projects" })).toBeVisible();
});

test("creates a project and opens it in the single editor", async ({ page }) => {
  await page.goto("/projects");
  await expect(page.getByRole("heading", { name: "My Projects" })).toBeVisible();

  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await expect(page.getByRole("heading", { name: "Create project" })).toBeVisible();
  await page.getByLabel("Project name").fill("E2E Demo");
  await page.getByRole("button", { name: "Create project" }).click();

  await expect(page).toHaveURL(/\/editor\?project=/);
  await expect(page.getByText("E2E Demo")).toBeVisible();
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
});

test("editor exposes all Phase 05 tools and completes full Image-to-Video workflow", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Image To Video E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  const tools = page.getByRole("navigation", { name: "Editor tools" });
  for (const label of [
    "Media Library",
    "Image Editing",
    "Trim & Duration",
    "Logo & Branding",
    "Watermark",
    "Text & Overlays",
    "Audio Editing",
    "Background",
    "Animation & Transitions",
    "Export",
  ]) {
    await expect(tools.getByRole("button", { name: label })).toBeVisible();
  }

  // Import multiple images + audio
  const input = page.getByLabel("Import media files");
  await input.setInputFiles([
    "tests/fixtures/sample.png",
    "tests/fixtures/sample-2.png",
    "tests/fixtures/sample.wav",
  ]);
  await expect(page.getByText("Imported 3 files.")).toBeVisible();

  // Select all media and add to timeline
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();

  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline.getByRole("button", { name: "sample.png", exact: true })).toBeVisible();
  await expect(timeline.getByRole("button", { name: "sample-2.png", exact: true })).toBeVisible();
  await expect(timeline.getByRole("button", { name: "sample.wav", exact: true })).toBeVisible();

  // Configure Text & Shape overlay
  await tools.getByRole("button", { name: "Text & Overlays" }).click();
  await page.getByRole("button", { name: "Add text" }).click();
  await page.getByLabel("Text content").fill("Phase 05 Title");
  await expect(page.getByLabel("Composition preview").getByText("Phase 05 Title")).toBeVisible();

  // Configure Background
  await tools.getByRole("button", { name: "Background" }).click();
  await expect(page.getByRole("button", { name: "Reset background" })).toBeVisible();

  // Configure Logo & Branding
  await tools.getByRole("button", { name: "Logo & Branding" }).click();
  await page.getByRole("button", { name: "Add logo" }).click();
  await expect(page.getByLabel("Apply logo to all image scenes")).toBeVisible();

  // Configure Watermark (Phase 06): add text watermark + save preset + verify preview & persistence
  await tools.getByRole("button", { name: "Watermark" }).click();
  await page
    .getByRole("complementary", { name: "Properties inspector" })
    .getByRole("button", { name: "Text", exact: true })
    .click();
  await page.getByRole("textbox", { name: "Watermark text", exact: true }).fill("© Phase 06 Brand");
  await expect(page.getByLabel("Composition preview").getByText("© Phase 06 Brand")).toBeVisible();
  await page.getByLabel("New preset name").fill("E2E Watermark");
  await page.getByRole("button", { name: "Save watermark preset" }).click();
  await expect(page.getByText(/Saved preset "E2E Watermark"/)).toBeVisible();

  // Configure Animation & Transitions on the first visual clip (image/video).
  await tools.getByRole("button", { name: "Animation & Transitions" }).click();
  await page.getByRole("button", { name: "Select first visual clip" }).click();
  await expect(page.getByRole("button", { name: "Preview animation" })).toBeVisible();

  // Preview playback
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();

  // Save & verify persistence across reload
  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();
  await expect(timeline.getByRole("button", { name: "sample.png", exact: true }).first()).toBeVisible();
  await expect(timeline.getByRole("button", { name: "sample-2.png", exact: true }).first()).toBeVisible();
  await expect(page.getByLabel("Composition preview").getByText("© Phase 06 Brand")).toBeVisible();

  // Open Export dialog -> validates cleanly and offers the in-browser ffmpeg.wasm renderer
  await page.getByRole("button", { name: "Export" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("No blocking problems found.")).toBeVisible();
  await expect(page.getByText(/Renders in this browser tab with ffmpeg\.wasm/)).toBeVisible();
  await expect(page.getByText("Native renderer unavailable")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Start export" })).toBeEnabled();
});

test("rectangles and circles can be dragged, resized and recoloured, including no fill", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Shapes E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  await page.getByLabel("Import media files").setInputFiles(["tests/fixtures/sample.png"]);
  await expect(page.getByText("Imported 1 file.")).toBeVisible();
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();

  const tools = page.getByRole("navigation", { name: "Editor tools" });
  await tools.getByRole("button", { name: "Text & Overlays" }).click();
  const preview = page.getByLabel("Composition preview");

  const centerOf = async (locator: ReturnType<typeof page.locator>) => {
    const box = (await locator.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width };
  };

  // Rectangle: drag to a new position.
  await page.getByLabel("Add shape").selectOption("rectangle");
  const rect = preview.locator("[data-shape-id]").first();
  await expect(rect).toBeVisible();
  const rectBefore = await centerOf(rect);
  await page.mouse.move(rectBefore.x, rectBefore.y);
  await page.mouse.down();
  await page.mouse.move(rectBefore.x + 60, rectBefore.y + 30, { steps: 6 });
  await page.mouse.move(rectBefore.x + 120, rectBefore.y + 50, { steps: 6 });
  await page.mouse.up();
  const rectAfter = await centerOf(rect);
  expect(rectAfter.x - rectBefore.x).toBeGreaterThan(100);
  expect(rectAfter.y - rectBefore.y).toBeGreaterThan(40);

  // Resize with a corner handle.
  const handle = page
    .getByLabel("Composition preview")
    .getByRole("button", { name: /^Resize / })
    .last();
  const handleBox = (await handle.boundingBox())!;
  await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox.x + 90, handleBox.y + 60, { steps: 6 });
  await page.mouse.up();
  expect((await centerOf(rect)).width).toBeGreaterThan(rectBefore.width + 20);

  // Rotate with the top knob; inspector Rotation should leave 0°.
  const rotate = page.getByLabel("Composition preview").getByRole("button", { name: /^Rotate / });
  const rotateBox = (await rotate.boundingBox())!;
  await page.mouse.move(rotateBox.x + rotateBox.width / 2, rotateBox.y + rotateBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(rotateBox.x + 70, rotateBox.y + 40, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByRole("slider", { name: "Rotation" })).not.toHaveAttribute(
    "aria-valuenow",
    "0",
  );

  // Colours: swatch fill, then no fill keeps a visible border on the SVG geometry.
  const rectGeom = rect.locator("svg rect").first();
  await page.getByRole("button", { name: "Fill color: Red" }).click();
  await expect(rectGeom).toHaveAttribute("fill", "#ef4444");
  await page.getByRole("button", { name: "Fill color: No fill" }).click();
  await expect(rectGeom).toHaveAttribute("fill", "none");
  await expect(rectGeom).not.toHaveAttribute("stroke", "none");
  await page.getByRole("button", { name: "Border color: Blue" }).click();
  await expect(rectGeom).toHaveAttribute("stroke", "#3b82f6");

  // Inner text sits inside the selected shape on the preview.
  await page.getByLabel("Shape inner text").fill("Deal");
  await expect(rect.getByText("Deal")).toBeVisible();

  // Circle: round, draggable.
  await page.getByLabel("Add shape").selectOption("circle");
  const circle = preview.locator("[data-shape-id]").nth(1);
  await expect(circle).toBeVisible();
  await expect(circle).toHaveAttribute("data-shape-kind", "circle");
  await expect(circle.locator("circle")).toHaveCount(1);
  const circleBefore = await centerOf(circle);
  await page.mouse.move(circleBefore.x, circleBefore.y);
  await page.mouse.down();
  await page.mouse.move(circleBefore.x - 80, circleBefore.y - 40, { steps: 8 });
  await page.mouse.up();
  const circleAfter = await centerOf(circle);
  expect(circleBefore.x - circleAfter.x).toBeGreaterThan(60);
  expect(circleBefore.y - circleAfter.y).toBeGreaterThan(25);

  // Typed colour code applies to the selected circle (and bad codes do not).
  const hex = page.getByLabel("Fill color hex code");
  const circleGeom = circle.locator("svg circle").first();
  await hex.fill("#E13737");
  await expect(circleGeom).toHaveAttribute("fill", "#e13737");
  await hex.fill("#12");
  await expect(hex).toHaveAttribute("aria-invalid", "true");
  await expect(circleGeom).toHaveAttribute("fill", "#e13737");
  await hex.fill("0af");
  await expect(circleGeom).toHaveAttribute("fill", "#00aaff");

  // Layers list shows every shape; select one, then delete another.
  const layers = page.getByRole("list", { name: "Text and shape layers" });
  await expect(layers.getByRole("listitem")).toHaveCount(2);
  await layers.getByRole("button", { name: "Select Rectangle 1" }).click();
  await expect(layers.getByRole("button", { name: "Select Rectangle 1" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await layers.getByRole("button", { name: "Duplicate Rectangle 1" }).click();
  await expect(layers.getByRole("listitem")).toHaveCount(3);
  await layers.getByRole("button", { name: "Delete Circle 1" }).click();
  await expect(layers.getByRole("listitem")).toHaveCount(2);
  await expect(preview.locator("[data-shape-id]")).toHaveCount(2);
});

test("text overlays can be dragged on the preview canvas", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Text Drag E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  await page.getByLabel("Import media files").setInputFiles(["tests/fixtures/sample.png"]);
  await expect(page.getByText("Imported 1 file.")).toBeVisible();
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();

  await page.getByRole("navigation", { name: "Editor tools" }).getByRole("button", { name: "Text & Overlays" }).click();
  await page.getByRole("button", { name: "Add text" }).click();

  const preview = page.getByLabel("Composition preview");
  const text = preview.locator("[data-text-id]").first();
  await expect(text).toBeVisible();

  const before = (await text.boundingBox())!;
  const start = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 80, start.y + 50, { steps: 8 });
  await page.mouse.up();

  const after = (await text.boundingBox())!;
  expect(after.x - before.x).toBeGreaterThan(50);
  expect(after.y - before.y).toBeGreaterThan(30);
  await expect(page.getByRole("slider", { name: "Position X" })).not.toHaveAttribute(
    "aria-valuenow",
    "0",
  );
});

test("settings and help pages render", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { name: "Settings", level: 2 })).toBeVisible();
  await expect(page.getByText("Application appearance")).toBeVisible();
  await expect(page.getByText("Project defaults")).toBeVisible();

  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "Help & Support", level: 2 })).toBeVisible();
  await expect(page.getByText("Basic editing workflow").first()).toBeVisible();
  await expect(page.getByText("Frequently asked questions").first()).toBeVisible();
});

test("imports, persists and de-duplicates local media", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Media E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  const input = page.getByLabel("Import media files");
  await input.setInputFiles("tests/fixtures/sample.png");
  await expect(page.getByText("Imported 1 file.")).toBeVisible();
  const card = page.getByRole("button", { name: /sample\.png/ });
  await expect(card).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /sample\.png/ })).toBeVisible();

  await page.getByLabel("Import media files").setInputFiles("tests/fixtures/sample.png");
  await expect(page.getByText(/duplicate skipped/)).toBeVisible();

  await page.getByRole("button", { name: /sample\.png/ }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("button", { name: /sample\.png/ })).toHaveCount(0);
});

test("detects missing workspace media and relinks it", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Relink E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);
  const projectId = new URL(page.url()).searchParams.get("project");
  expect(projectId).toBeTruthy();

  await page.getByLabel("Import media files").setInputFiles("tests/fixtures/sample.png");
  await expect(page.getByText("Imported 1 file.")).toBeVisible();

  await page.evaluate(async (id) => {
    const originRoot = await navigator.storage.getDirectory();
    const workspace = await originRoot.getDirectoryHandle("VideoStudio");
    const project = await workspace.getDirectoryHandle("Projects");
    const directory = await project.getDirectoryHandle(id as string);
    const file = await directory.getFileHandle("project.json");
    const config = JSON.parse(await (await file.getFile()).text());
    const relative = config.mediaItems[0].relativePath as string;
    const segments = relative.split("/");
    const fileName = segments.pop() as string;
    let parent = workspace;
    for (const segment of segments) {
      parent = await parent.getDirectoryHandle(segment);
    }
    await parent.removeEntry(fileName);
  }, projectId);

  await page.reload();
  const mediaLibrary = page.getByRole("region", { name: "Media library" });
  await expect(mediaLibrary.getByText("Missing", { exact: true }).first()).toBeVisible();

  await mediaLibrary.getByRole("button", { name: /sample\.png/ }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    mediaLibrary.getByRole("button", { name: "Relink" }).click(),
  ]);
  await chooser.setFiles("tests/fixtures/sample.png");
  await expect(page.getByText(/Relinked sample\.png/)).toBeVisible();
  await expect(mediaLibrary.getByText("Missing", { exact: true })).toHaveCount(0);
});

test("section trim can keep or delete a selected range like Clideo", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Section Trim E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  await page.getByLabel("Import media files").setInputFiles("tests/fixtures/sample.webm");
  await expect(page.getByText("Imported 1 file.")).toBeVisible();
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();

  await page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "sample.webm", exact: true }).click();

  const sectionDock = page.getByRole("region", { name: "Preview section trim" });
  await expect(sectionDock).toBeVisible();
  await sectionDock.getByRole("button", { name: "Show section trim" }).click();
  await expect(sectionDock.getByRole("group", { name: "Section selection bar" })).toBeVisible();
  await expect(sectionDock.getByRole("button", { name: "Keep only this part" })).toBeVisible();
  await expect(sectionDock.getByRole("button", { name: "Delete this part" })).toBeVisible();

  const sectionStart = sectionDock.getByLabel("Section start timecode");
  const sectionEnd = sectionDock.getByLabel("Section end timecode");
  await sectionStart.fill("00:00.500");
  await sectionEnd.fill("00:02.000");
  await expect(sectionStart).toHaveValue("00:00.500");
  await expect(sectionEnd).toHaveValue("00:02.000");
  await sectionDock.getByRole("button", { name: "Keep only this part" }).click();

  await page.getByRole("navigation", { name: "Editor tools" }).getByRole("button", { name: "Trim & Duration" }).click();
  await expect(page.getByLabel("Exact start timecode")).toHaveValue("00:00.500");
  await expect(page.getByLabel("Exact end timecode")).toHaveValue("00:02.000");
  await expect(page.getByText(/Selected duration/).locator("..")).toContainText("00:01.500");
});

test("visual trim bar and Delete key remove overlays with undo", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Trim Bar E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  await page.getByLabel("Import media files").setInputFiles("tests/fixtures/sample.webm");
  await expect(page.getByText("Imported 1 file.")).toBeVisible();
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();

  const tools = page.getByRole("navigation", { name: "Editor tools" });
  await tools.getByRole("button", { name: "Trim & Duration" }).click();
  await page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "sample.webm", exact: true }).click();

  const trimBar = page.getByRole("group", { name: "Visual trim bar" });
  await expect(trimBar).toBeVisible();
  const endHandle = page.getByRole("slider", { name: "Trim end" });
  const before = Number(await endHandle.getAttribute("aria-valuenow"));
  await endHandle.focus();
  for (let i = 0; i < 20; i += 1) {
    await endHandle.press("ArrowLeft");
  }
  const afterKeyboard = Number(await endHandle.getAttribute("aria-valuenow"));
  expect(afterKeyboard).toBeLessThan(before);

  const box = (await endHandle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - 100, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  const afterDrag = Number(await endHandle.getAttribute("aria-valuenow"));
  expect(afterDrag).toBeLessThan(afterKeyboard);

  await tools.getByRole("button", { name: "Text & Overlays" }).click();
  await page.getByRole("button", { name: "Add text" }).click();
  await expect(page.getByLabel("Composition preview").getByText("Your title")).toBeVisible();
  // Leave the text field so Delete removes the clip instead of editing characters.
  await page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "Title", exact: true }).click();
  await page.keyboard.press("Delete");
  await expect(page.getByLabel("Composition preview").getByText("Your title")).toHaveCount(0);
  await page.getByRole("banner").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByLabel("Composition preview").getByText("Your title")).toBeVisible();
  await page.getByRole("region", { name: "Timeline" }).getByRole("button", { name: "Title", exact: true }).click();
  await page.keyboard.press("Backspace");
  await expect(page.getByLabel("Composition preview").getByText("Your title")).toHaveCount(0);
});

test("imports video, trims start/end, splits, and persists trim across reload", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Trimming E2E");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  await page.getByLabel("Import media files").setInputFiles("tests/fixtures/sample.webm");
  await expect(page.getByText("Imported 1 file.")).toBeVisible();

  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: /sample\.webm/ }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();

  const timeline = page.getByRole("region", { name: "Timeline" });
  await expect(timeline.getByRole("button", { name: "sample.webm", exact: true })).toBeVisible();

  await page.getByRole("navigation", { name: "Editor tools" }).getByRole("button", { name: "Trim & Duration" }).click();
  const startInput = page.getByLabel("Exact start timecode");
  await startInput.fill("00:00.500");
  await startInput.blur();
  await expect(page.getByText(/Selected duration/).locator("..")).toContainText("00:02.500");

  await page.getByRole("button", { name: "Save project" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await page.reload();

  await expect(timeline.getByRole("button", { name: "sample.webm", exact: true })).toBeVisible();
  await timeline.getByRole("button", { name: "sample.webm", exact: true }).click();
  await page.getByRole("navigation", { name: "Editor tools" }).getByRole("button", { name: "Trim & Duration" }).click();
  await expect(page.getByLabel("Exact start timecode")).toHaveValue("00:00.500");
});

test("manages Phase 08 projects: settings, backups, rename, duplicate, archive, restore, and delete", async ({
  page,
}) => {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill("Phase 08 Managed");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);

  // Create a local backup checkpoint in editor toolbar
  await page.getByRole("button", { name: "Project backups" }).click();
  await page.getByLabel("Backup description").fill("Before settings tweak");
  await page.getByRole("button", { name: "Create backup" }).click();
  await expect(page.getByText(/Backup created/i)).toBeVisible();
  await page.keyboard.press("Escape");

  // Open project settings & export history dialog and update name
  await page.getByRole("button", { name: "Project settings" }).click();
  await expect(page.getByRole("tab", { name: /Export history/i })).toBeVisible();
  await page.getByLabel("Settings project name").fill("Phase 08 Renamed");
  await page.getByRole("button", { name: "Save settings" }).click();
  await expect(page.getByText(/Project settings saved safely/i)).toBeVisible();
  await page.getByRole("tabpanel", { name: "Settings" }).getByRole("button", { name: "Close" }).click();

  // Back to My Projects to test search, rename, duplicate, archive, restore, delete confirmation
  await page.getByRole("link", { name: "Back to projects" }).click();
  await expect(page).toHaveURL(/\/projects/);
  await expect(page.getByText("Phase 08 Renamed")).toBeVisible();

  await page.getByRole("button", { name: "More actions for Phase 08 Renamed" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await page.getByRole("button", { name: "Duplicate project" }).click();
  await expect(page.getByText("Phase 08 Renamed (Copy)")).toBeVisible();

  await page.getByRole("button", { name: "More actions for Phase 08 Renamed (Copy)" }).click();
  await page.getByRole("menuitem", { name: "Archive project" }).click();
  await page.getByRole("tab", { name: "Archived" }).click();
  await expect(page.getByText("Phase 08 Renamed (Copy)")).toBeVisible();

  await page.getByRole("button", { name: "More actions for Phase 08 Renamed (Copy)" }).click();
  await page.getByRole("menuitem", { name: "Restore project" }).click();
  await page.getByRole("tab", { name: "All Projects" }).click();
  await expect(page.getByText("Phase 08 Renamed (Copy)")).toBeVisible();

  await page.getByRole("button", { name: "More actions for Phase 08 Renamed (Copy)" }).click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await expect(page.getByText(/Delete “Phase 08 Renamed \(Copy\)”\?/i)).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Delete project" }).click();
  await expect(page.getByText("Phase 08 Renamed (Copy)")).toHaveCount(0);
});

async function openExportDialogWithFixtures(page: import("@playwright/test").Page, name: string) {
  await page.goto("/projects");
  await page.getByRole("main").getByRole("button", { name: "New project" }).click();
  await page.getByLabel("Project name").fill(name);
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page).toHaveURL(/\/editor\?project=/);
  await page
    .getByLabel("Import media files")
    .setInputFiles(["tests/fixtures/sample.png", "tests/fixtures/sample.wav"]);
  await expect(page.getByText("Imported 2 files.")).toBeVisible();
  await page.getByRole("region", { name: "Media library" }).getByRole("button", { name: "All" }).click();
  await page.getByRole("button", { name: "Add to timeline" }).click();
  const tools = page.getByRole("navigation", { name: "Editor tools" });
  await tools.getByRole("button", { name: "Text & Overlays" }).click();
  await page.getByRole("button", { name: "Add text" }).click();
  await page.getByLabel("Text content").fill("It's 50% off: now");
  await page.getByRole("button", { name: "Export" }).first().click();
  return page.getByRole("dialog");
}

test("browser export marks WebM as unavailable and keeps MP4 exportable", async ({ page }) => {
  const dialog = await openExportDialogWithFixtures(page, "WebM Gate E2E");
  await dialog.getByRole("combobox", { name: "Format" }).click();
  await expect(page.getByRole("option", { name: /WebM · VP9 \(not available here\)/ })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await page.getByRole("option", { name: "MP4 · H.264", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Start export" })).toBeEnabled();
});

test("browser export renders a real MP4 download with apostrophe and percent text", async ({ page }) => {
  const dialog = await openExportDialogWithFixtures(page, "Real Export E2E");
  await dialog.getByRole("combobox", { name: "Resolution" }).click();
  await page.getByRole("option", { name: "720p", exact: true }).click();

  const downloadPromise = page.waitForEvent("download", { timeout: 100_000 });
  await dialog.getByRole("button", { name: "Start export" }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toMatch(/\.mp4$/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk as Buffer);
  }
  const bytes = Buffer.concat(chunks);
  expect(bytes.length).toBeGreaterThan(5_000);
  // ISO base media file: bytes 4..8 are the "ftyp" box type.
  expect(bytes.subarray(4, 8).toString("ascii")).toBe("ftyp");
  await expect(dialog.getByRole("button", { name: /^Download / })).toBeVisible();
});
