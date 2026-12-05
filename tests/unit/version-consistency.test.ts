import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { APP_CONFIG } from "@/config/app";

const root = resolve(__dirname, "../..");
const read = (relative: string) => readFileSync(resolve(root, relative), "utf8");

describe("release version", () => {
  const pkg = JSON.parse(read("package.json")) as { version: string };
  const tauri = JSON.parse(read("src-tauri/tauri.conf.json")) as { version: string };
  const cargo = /^version\s*=\s*"([^"]+)"/m.exec(read("src-tauri/Cargo.toml"))?.[1];

  it("is valid semver", () => {
    expect(pkg.version).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  });

  it("matches across package.json, Tauri config, Cargo.toml and APP_CONFIG", () => {
    expect(tauri.version).toBe(pkg.version);
    expect(cargo).toBe(pkg.version);
    expect(APP_CONFIG.version).toBe(pkg.version);
  });

  it("is documented in VERSION.md and CHANGELOG.md", () => {
    expect(read("VERSION.md")).toContain(pkg.version);
    expect(read("CHANGELOG.md")).toContain(`## [${pkg.version}`);
  });
});
