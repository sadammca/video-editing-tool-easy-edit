import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { Timeline } from "@/components/timeline/timeline";
import { EditorProvider } from "@/features/video-editor/editor-store";
import { addImageClip } from "@/lib/composition/timeline";

import { createTestProject } from "./helpers/project";

function renderTimeline() {
  const base = createTestProject();
  const outcome = addImageClip(base.composition, {
    mediaId: "media-1",
    label: "Sample image",
    trackId: "track-images",
  });
  const project = { ...base, composition: outcome.composition };
  return render(
    <EditorProvider project={project}>
      <Timeline />
    </EditorProvider>,
  );
}

describe("Timeline", () => {
  it("renders composition tracks and their clips", () => {
    renderTimeline();

    expect(screen.getByRole("region", { name: "Timeline" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Images" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Audio" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Text" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sample image" })).toBeInTheDocument();
  });

  it("marks a clicked clip as selected", async () => {
    const user = userEvent.setup();
    renderTimeline();

    const imageClip = screen.getByRole("button", { name: "Sample image" });
    expect(imageClip).toHaveAttribute("aria-pressed", "false");
    await user.click(imageClip);
    expect(imageClip).toHaveAttribute("aria-pressed", "true");
  });

  it("changes zoom using the timeline controls", async () => {
    const user = userEvent.setup();
    renderTimeline();

    expect(screen.getByText("100%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Zoom in timeline" }));
    expect(screen.getByText("125%")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset timeline zoom" }));
    expect(screen.getByText("100%")).toBeInTheDocument();
  });

  it("toggles track visibility", async () => {
    const user = userEvent.setup();
    renderTimeline();

    const toggle = screen.getByRole("button", { name: "Hide Images track" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    await user.click(toggle);
    expect(screen.getByRole("button", { name: "Show Images track" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
