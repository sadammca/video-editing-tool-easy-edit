"use client";

import { cn } from "@/lib/utils";

import type { ExportUiPhase } from "./export-phase";

type SceneMode = "idle" | "rendering" | "downloading" | "completed" | "error";

function sceneModeFor(phase: ExportUiPhase): SceneMode {
  if (phase === "completed" || phase === "ready") return "completed";
  if (phase === "downloading") return "downloading";
  if (phase === "error" || phase === "cancelled") return "error";
  if (
    phase === "validating" ||
    phase === "initializing" ||
    phase === "rendering" ||
    phase === "finalizing"
  ) {
    return "rendering";
  }
  return "idle";
}

/**
 * CSS/SVG cinematic scene: clapperboard, film reel, strip, play/download/check.
 * Animations live in globals.css and respect prefers-reduced-motion.
 */
export function Cinematic3DLoader({
  phase,
  className,
}: {
  phase: ExportUiPhase;
  className?: string;
}) {
  const mode = sceneModeFor(phase);
  const animate = mode === "rendering" || mode === "downloading" || mode === "idle";

  return (
    <div
      className={cn(
        "export-scene relative flex aspect-square w-full max-w-[18rem] items-center justify-center sm:max-w-[20rem]",
        className,
      )}
      data-mode={mode}
      aria-hidden
    >
      <div className="pointer-events-none absolute inset-0 rounded-full bg-[radial-gradient(circle_at_center,color-mix(in_srgb,var(--export-primary)_28%,transparent),transparent_68%)]" />

      <span
        className={cn(
          "export-particle export-particle-a absolute left-[12%] top-[22%] z-[5] h-1.5 w-1.5 rounded-full bg-[color:var(--export-primary)] opacity-55",
          animate && "export-animate-float",
        )}
      />
      <span
        className={cn(
          "export-particle export-particle-b absolute right-[18%] top-[16%] z-[5] h-1 w-1 rounded-full bg-[#a78bfa] opacity-55",
          animate && "export-animate-float-delayed",
        )}
      />
      <span
        className={cn(
          "export-particle export-particle-c absolute bottom-[24%] left-[22%] z-[5] h-1.5 w-1.5 rounded-full bg-[color:var(--export-primary)] opacity-55",
          animate && "export-animate-float-slow",
        )}
      />
      <span
        className={cn(
          "export-particle export-particle-d absolute bottom-[30%] right-[12%] z-[5] h-1 w-1 rounded-full bg-[#c4b5fd] opacity-55",
          animate && "export-animate-float",
        )}
      />

      <div className="export-scene-stage relative h-[85%] w-[85%] [perspective:900px]">
        <div
          className={cn(
            "export-clapper absolute left-[6%] top-[8%] z-20 w-[42%] origin-bottom",
            mode === "rendering" && "export-animate-clapper",
          )}
        >
          <svg viewBox="0 0 120 90" className="h-auto w-full drop-shadow-[0_12px_24px_rgb(0_0_0_/0.45)]">
            <rect
              x="8"
              y="28"
              width="104"
              height="54"
              rx="6"
              fill="#2a2a36"
              stroke="var(--export-primary)"
              strokeWidth="2"
            />
            <g className={cn("origin-[60px_28px]", mode === "rendering" && "export-animate-clap-lid")}>
              <rect
                x="8"
                y="10"
                width="104"
                height="20"
                rx="4"
                fill="#1a1a22"
                stroke="#a78bfa"
                strokeWidth="1.5"
              />
              <path
                d="M14 12 L28 28 M36 12 L50 28 M58 12 L72 28 M80 12 L94 28 M102 12 L110 28"
                stroke="var(--export-primary)"
                strokeWidth="3"
              />
              <path
                d="M20 28 L34 12 M42 28 L56 12 M64 28 L78 12 M86 28 L100 12"
                stroke="var(--export-text)"
                strokeWidth="3"
                opacity="0.85"
              />
            </g>
            <circle cx="60" cy="55" r="10" fill="var(--export-primary)" opacity="0.9" />
            <path d="M57 50 L67 55 L57 60 Z" fill="var(--export-text)" />
          </svg>
        </div>

        <div
          className={cn(
            "export-reel absolute bottom-[10%] right-[4%] z-10 w-[58%]",
            (mode === "rendering" || mode === "idle") && "export-animate-spin",
            mode === "downloading" && "export-animate-spin-fast",
          )}
        >
          <svg
            viewBox="0 0 160 160"
            className="h-auto w-full drop-shadow-[0_16px_32px_rgb(109_40_217_/0.45)]"
          >
            <defs>
              <radialGradient id="exportReelGlow" cx="50%" cy="45%" r="55%">
                <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#1c1c25" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="80" cy="80" r="72" fill="url(#exportReelGlow)" />
            <circle
              cx="80"
              cy="80"
              r="62"
              fill="#22222e"
              stroke="var(--export-primary)"
              strokeWidth="4"
            />
            <circle cx="80" cy="80" r="48" fill="none" stroke="#30303d" strokeWidth="8" />
            {[0, 60, 120, 180, 240, 300].map((deg) => (
              <circle
                key={deg}
                cx={80 + Math.cos((deg * Math.PI) / 180) * 34}
                cy={80 + Math.sin((deg * Math.PI) / 180) * 34}
                r="10"
                fill="#1c1c25"
                stroke="var(--export-primary-deep)"
                strokeWidth="2"
              />
            ))}
            <circle cx="80" cy="80" r="14" fill="var(--export-primary)" />
            <circle cx="80" cy="80" r="6" fill="var(--export-text)" />
          </svg>
        </div>

        <div
          className={cn(
            "export-strip absolute bottom-[2%] left-[8%] z-30 h-7 w-[70%] overflow-hidden rounded-sm border border-[color:var(--export-border)] bg-[#16161e]",
            (mode === "rendering" || mode === "downloading" || mode === "idle") &&
              "export-animate-strip",
          )}
        >
          <div className="export-strip-track flex h-full w-[200%]">
            {Array.from({ length: 16 }).map((_, i) => (
              <div
                key={i}
                className="flex h-full w-[12.5%] items-center justify-center border-r border-[color:var(--export-border)]"
              >
                <span className="h-3.5 w-2.5 rounded-[2px] bg-[color:var(--export-primary)] opacity-70" />
              </div>
            ))}
          </div>
        </div>

        <div className="absolute inset-0 z-40 flex items-center justify-center">
          {mode === "downloading" ? (
            <div className="export-glow-ring flex h-16 w-16 items-center justify-center rounded-2xl border border-[color:var(--export-primary)] bg-[color:color-mix(in_srgb,var(--export-card)_80%,transparent)]">
              <svg viewBox="0 0 48 48" className="export-animate-download h-9 w-9 text-[color:var(--export-primary)]">
                <path
                  d="M24 8v22M16 24l8 8 8-8M12 38h24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          ) : null}
          {mode === "completed" ? (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[color:var(--export-success)] bg-[color:color-mix(in_srgb,var(--export-success)_18%,transparent)] shadow-[0_0_32px_-4px_var(--export-success)]">
              <svg viewBox="0 0 48 48" className="h-9 w-9 text-[color:var(--export-success)]">
                <path
                  d="M14 25l7 7 14-16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="export-animate-check"
                />
              </svg>
            </div>
          ) : null}
          {mode === "error" ? (
            <div className="flex h-14 w-14 items-center justify-center rounded-full border border-[color:var(--export-error)] bg-[color:color-mix(in_srgb,var(--export-error)_16%,transparent)]">
              <span className="text-2xl font-semibold text-[color:var(--export-error)]">!</span>
            </div>
          ) : null}
          {mode === "idle" || mode === "rendering" ? (
            <div className="pointer-events-none absolute left-1/2 top-[42%] flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[color:var(--export-primary)] shadow-[0_0_28px_var(--export-glow)]">
              <svg viewBox="0 0 24 24" className="ml-0.5 h-5 w-5 text-white">
                <path d="M8 5v14l11-7z" fill="currentColor" />
              </svg>
            </div>
          ) : null}
        </div>

        {mode === "completed" ? <div className="export-confetti absolute inset-[10%] export-animate-confetti" /> : null}
      </div>
    </div>
  );
}
