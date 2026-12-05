import { describe, expect, it } from "vitest";

import {
  UnsafePathError,
  assertSafeRelativePath,
  extensionOf,
  isSafeRelativePath,
  joinWorkspacePath,
  relativeToWorkspace,
} from "@/lib/utilities/path";

describe("workspace path safety", () => {
  it("accepts simple relative paths", () => {
    expect(isSafeRelativePath("Imports/Images/photo.png")).toBe(true);
    expect(assertSafeRelativePath("./Imports//Images/photo.png")).toBe(
      "Imports/Images/photo.png",
    );
  });

  it("rejects traversal, absolute and empty paths", () => {
    for (const value of ["", "..", "../outside", "Imports/../../outside", "Imports/..", "/etc/passwd", "C:/Windows"]) {
      expect(isSafeRelativePath(value)).toBe(false);
      expect(() => assertSafeRelativePath(value)).toThrow(UnsafePathError);
    }
  });

  it("joins and strips workspace roots", () => {
    const root = "browser://opfs/VideoStudio";
    expect(joinWorkspacePath(root, "Projects/one/project.json")).toBe(
      "browser://opfs/VideoStudio/Projects/one/project.json",
    );
    expect(relativeToWorkspace(root, `${root}/Imports/x.png`)).toBe("Imports/x.png");
    expect(() => relativeToWorkspace(root, "browser://opfs/Other/x.png")).toThrow(
      UnsafePathError,
    );
  });

  it("reads extensions without treating dotfiles as extensions", () => {
    expect(extensionOf("clip.MP4")).toBe("mp4");
    expect(extensionOf("folder/name.with.dots.webm")).toBe("webm");
    expect(extensionOf(".hidden")).toBe("");
    expect(extensionOf("no-extension")).toBe("");
  });
});
