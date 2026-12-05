import { describe, expect, it } from "vitest";

import { validateMediaCandidate } from "@/lib/media/media-validation-service";

const PNG_HEADER = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const MP3_HEADER = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00]);
const WAV_HEADER = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x41, 0x56, 0x45,
]);

function candidate(overrides: Partial<Parameters<typeof validateMediaCandidate>[0]> = {}) {
  return {
    name: "photo.png",
    sizeBytes: 1024,
    mimeType: "image/png",
    lastModifiedMs: 1,
    header: PNG_HEADER,
    ...overrides,
  };
}

describe("media validation", () => {
  it("accepts a matching PNG", () => {
    const result = validateMediaCandidate(candidate());
    expect(result.valid).toBe(true);
    expect(result.kind).toBe("image");
    expect(result.extension).toBe("png");
    expect(result.mimeType).toBe("image/png");
  });

  it("accepts generic browser MIME types using the canonical extension", () => {
    const result = validateMediaCandidate(candidate({ mimeType: "" }));
    expect(result.valid).toBe(true);
    expect(result.mimeType).toBe("image/png");
  });

  it("rejects unsupported extensions and empty files", () => {
    const unsupported = validateMediaCandidate(candidate({ name: "notes.txt", header: new Uint8Array([1, 2, 3, 4]) }));
    expect(unsupported.valid).toBe(false);
    expect(unsupported.issues[0]?.code).toBe("unsupported-extension");

    const empty = validateMediaCandidate(candidate({ sizeBytes: 0 }));
    expect(empty.valid).toBe(false);
    expect(empty.issues.some((issue) => issue.code === "empty-file")).toBe(true);
  });

  it("rejects MIME and signature mismatches", () => {
    const mismatch = validateMediaCandidate(
      candidate({ name: "photo.jpg", mimeType: "video/mp4", sizeBytes: 100 }),
    );
    expect(mismatch.valid).toBe(false);
    expect(mismatch.issues.some((issue) => issue.code === "mime-mismatch")).toBe(true);
    expect(mismatch.issues.some((issue) => issue.code === "signature-mismatch")).toBe(true);
  });

  it("validates MP3 and WAV signatures", () => {
    expect(
      validateMediaCandidate(
        candidate({ name: "song.mp3", mimeType: "audio/mpeg", header: MP3_HEADER }),
      ).valid,
    ).toBe(true);
    expect(
      validateMediaCandidate(
        candidate({ name: "voice.wav", mimeType: "audio/wav", header: WAV_HEADER }),
      ).valid,
    ).toBe(true);
  });

  it("enforces size limits by media kind", () => {
    const result = validateMediaCandidate(
      candidate({ sizeBytes: 201 * 1024 * 1024 }),
    );
    expect(result.valid).toBe(false);
    expect(result.issues.some((issue) => issue.code === "too-large")).toBe(true);
  });
});
