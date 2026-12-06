import { describe, expect, it } from "vitest";

import { filterMediaLibraryItems } from "@/components/media/media-library-panel";
import { mediaAcceptAttributeFor } from "@/lib/media/media-validation-service";

import { createMediaReference } from "./helpers/project";

describe("filterMediaLibraryItems", () => {
  const items = [
    createMediaReference("vid-1", "video", {
      name: "clip.mp4",
      importedAt: "2026-01-03T00:00:00.000Z",
      sizeBytes: 3000,
    }),
    createMediaReference("img-1", "image", {
      name: "photo.png",
      importedAt: "2026-01-02T00:00:00.000Z",
      sizeBytes: 1000,
    }),
    createMediaReference("aud-1", "audio", {
      name: "track.mp3",
      importedAt: "2026-01-01T00:00:00.000Z",
      sizeBytes: 2000,
    }),
    createMediaReference("img-2", "image", {
      name: "logo.webp",
      importedAt: "2026-01-04T00:00:00.000Z",
      sizeBytes: 500,
    }),
  ];

  it("shows every kind when filter is all", () => {
    const visible = filterMediaLibraryItems(items, {
      filter: "all",
      query: "",
      sort: "recent",
    });
    expect(visible.map((item) => item.id)).toEqual([
      "img-2",
      "vid-1",
      "img-1",
      "aud-1",
    ]);
  });

  it("shows only videos when Videos is selected", () => {
    const visible = filterMediaLibraryItems(items, {
      filter: "video",
      query: "",
      sort: "name",
    });
    expect(visible.map((item) => item.kind)).toEqual(["video"]);
    expect(visible.map((item) => item.id)).toEqual(["vid-1"]);
  });

  it("shows only images when Images is selected", () => {
    const visible = filterMediaLibraryItems(items, {
      filter: "image",
      query: "",
      sort: "name",
    });
    expect(visible.every((item) => item.kind === "image")).toBe(true);
    expect(visible.map((item) => item.id)).toEqual(["img-2", "img-1"]);
  });

  it("shows only audio when Audio is selected", () => {
    const visible = filterMediaLibraryItems(items, {
      filter: "audio",
      query: "",
      sort: "size",
    });
    expect(visible.map((item) => item.kind)).toEqual(["audio"]);
    expect(visible.map((item) => item.id)).toEqual(["aud-1"]);
  });

  it("combines category filter with search query", () => {
    const visible = filterMediaLibraryItems(items, {
      filter: "image",
      query: "logo",
      sort: "recent",
    });
    expect(visible.map((item) => item.id)).toEqual(["img-2"]);
  });
});

describe("mediaAcceptAttributeFor", () => {
  it("limits the file picker accept list to the selected media kind", () => {
    expect(mediaAcceptAttributeFor("video")).toContain(".mp4");
    expect(mediaAcceptAttributeFor("video")).not.toContain(".png");
    expect(mediaAcceptAttributeFor("video")).not.toContain(".mp3");

    expect(mediaAcceptAttributeFor("image")).toContain(".png");
    expect(mediaAcceptAttributeFor("image")).not.toContain(".mp4");
    expect(mediaAcceptAttributeFor("image")).not.toContain(".mp3");

    expect(mediaAcceptAttributeFor("audio")).toContain(".mp3");
    expect(mediaAcceptAttributeFor("audio")).not.toContain(".mp4");
    expect(mediaAcceptAttributeFor("audio")).not.toContain(".png");

    const all = mediaAcceptAttributeFor("all");
    expect(all).toContain(".mp4");
    expect(all).toContain(".png");
    expect(all).toContain(".mp3");
  });
});
