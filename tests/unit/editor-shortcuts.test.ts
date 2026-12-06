import { describe, expect, it } from "vitest";

import {
  isDialogOpen,
  isEditingTarget,
} from "@/features/video-editor/use-editor-shortcuts";

describe("editor shortcut guards", () => {
  it("treats form fields and editing roles as editing targets", () => {
    const input = document.createElement("input");
    expect(isEditingTarget(input)).toBe(true);

    const textarea = document.createElement("textarea");
    expect(isEditingTarget(textarea)).toBe(true);

    const select = document.createElement("select");
    expect(isEditingTarget(select)).toBe(true);

    const editable = document.createElement("div");
    editable.contentEditable = "true";
    expect(isEditingTarget(editable)).toBe(true);

    const slider = document.createElement("button");
    slider.setAttribute("role", "slider");
    expect(isEditingTarget(slider)).toBe(true);

    const plain = document.createElement("button");
    expect(isEditingTarget(plain)).toBe(false);
    expect(isEditingTarget(null)).toBe(false);
  });

  it("does not treat the timeline ruler as an editing target", () => {
    const ruler = document.createElement("div");
    ruler.setAttribute("role", "slider");
    ruler.setAttribute("data-playhead-ruler", "");
    const child = document.createElement("span");
    ruler.appendChild(child);
    expect(isEditingTarget(ruler)).toBe(false);
    expect(isEditingTarget(child)).toBe(false);
  });

  it("detects open dialogs in a document fragment", () => {
    const root = document.createElement("div");
    expect(isDialogOpen(root)).toBe(false);

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    root.appendChild(dialog);
    expect(isDialogOpen(root)).toBe(true);
  });
});
