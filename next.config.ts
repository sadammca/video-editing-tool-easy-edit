import type { NextConfig } from "next";

const isDesktop = process.env.BUILD_TARGET === "desktop";

/**
 * Shared Next.js configuration for both web and Tauri desktop builds.
 *
 * - Web: standard Next.js build.
 * - Desktop: static export consumed by Tauri. No server-only features are used
 *   in shared code paths (see docs/architecture/BUILD-ARCHITECTURE.md).
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Expose the build target to client code (getPublicEnv reads NEXT_PUBLIC_BUILD_TARGET);
  // without this the desktop bundle reported itself as the "web" build.
  env: {
    NEXT_PUBLIC_BUILD_TARGET: isDesktop ? "desktop" : "web",
  },
  output: isDesktop ? "export" : undefined,
  // Static export cannot optimize images at request time.
  images: {
    unoptimized: isDesktop,
  },
  // Emit directory-style routes (index.html) so the Tauri asset protocol can
  // resolve nested pages without a server.
  trailingSlash: isDesktop,
  // Cross-origin isolation enables SharedArrayBuffer, which the multi-threaded ffmpeg.wasm
  // core needs (about 3x faster exports). The app loads only same-origin resources. Not
  // available in the static desktop export, which falls back to the single-threaded core.
  // CORP on /ffmpeg* satisfies COEP require-corp for the large wasm/js assets.
  ...(isDesktop
    ? {}
    : {
        async headers() {
          return [
            {
              source: "/:path*",
              headers: [
                { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
                { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
              ],
            },
            {
              source: "/ffmpeg/:path*",
              headers: [
                { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
                {
                  key: "Cache-Control",
                  value: "public, max-age=31536000, immutable",
                },
              ],
            },
            {
              source: "/ffmpeg-mt/:path*",
              headers: [
                { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
                {
                  key: "Cache-Control",
                  value: "public, max-age=31536000, immutable",
                },
              ],
            },
          ];
        },
      }),
};

export default nextConfig;
