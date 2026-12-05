/**
 * Environment access for client-visible configuration.
 *
 * Only `NEXT_PUBLIC_*` variables are available in the browser. Everything is
 * read lazily and guarded so module initialization never touches `process`
 * in a way that breaks static export or server rendering.
 */

export interface PublicEnv {
  appEnv: "development" | "production" | "test";
  buildTarget: "web" | "desktop";
}

/**
 * NOTE: these must stay STATIC `process.env.NAME` references. Next.js only inlines
 * `NEXT_PUBLIC_*` values (and NODE_ENV) into client bundles for static references; a
 * dynamic `process.env[key]` lookup resolves to `undefined` in the browser, which made
 * the desktop build report itself as "web" and every build as "development".
 */
function readAppEnvRaw(): string | undefined {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_APP_ENV ?? process.env.NODE_ENV;
}

function readBuildTargetRaw(): string | undefined {
  if (typeof process === "undefined") return undefined;
  return process.env.NEXT_PUBLIC_BUILD_TARGET;
}

export function getPublicEnv(): PublicEnv {
  const appEnvRaw = readAppEnvRaw() ?? "development";
  const appEnv: PublicEnv["appEnv"] =
    appEnvRaw === "production" || appEnvRaw === "test" ? appEnvRaw : "development";

  const buildTarget: PublicEnv["buildTarget"] =
    readBuildTargetRaw() === "desktop" ? "desktop" : "web";

  return { appEnv, buildTarget };
}
