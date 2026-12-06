# Video Studio Design System

Single source of truth for the interface foundation. Tokens live in
`src/app/globals.css`; primitives live in `src/components/ui/`. Components must
use tokens or Tailwind utilities derived from them — never raw hex values.

## Direction

- Dark, desktop-first, local-first. No marketing sections, no light theme.
- Calm surfaces with a single violet accent for selection and primary action.
- Dense but breathable editing UI: 13–14px body text, 11–12px metadata.
- Motion is short and functional; no decorative animation.

## Color tokens

| Token | Value | Use |
| --- | --- | --- |
| `background` | `#101114` | App canvas |
| `sidebar` / `surface-1` | `#17181D` | Sidebar, top bars, rulers |
| `panel` / `surface-2` / `card` | `#1D1F25` | Cards, inputs, track lanes |
| `elevated` / `surface-3` / `secondary` | `#252831` | Menus, raised controls |
| `primary` | `#8B5CF6` | Primary action, selection, playhead |
| `foreground` | `#F5F5F7` | Primary text |
| `text-secondary` / `muted-foreground` | `#A1A1AA` | Secondary text |
| `text-muted` | `#71717A` | Hints, metadata |
| `border` / `input` | `#30323A` | Dividers, input borders |
| `success` | `#22C55E` | Available capabilities, audio |
| `warning` | `#F59E0B` | Preview / not-persisted notices |
| `error` / `destructive` | `#EF4444` | Validation errors |

Semantic colors are never used for decoration only; they always carry meaning.

## Layout tokens

| Token | Value |
| --- | --- |
| `--sidebar-width` | `15rem` |
| `--sidebar-width-collapsed` | `4rem` |
| `--inspector-width` | `16–20rem` by breakpoint (default `18rem`) |
| `--tools-rail-width` | `10–14rem` by breakpoint |
| `--media-library-width` | `15–22rem` by breakpoint |
| `--toolbar-height` | `3.5rem` |
| `--timeline-height` | `clamp` (~11–22rem by viewport) |
| `--editor-shell-height` | `100dvh` |
| `--touch-target-min` | `2.75rem` (coarse pointers) |
| `--radius` | `0.625rem` |
| `--z-sticky` | `10` |
| `--z-overlay` | `40` |
| `--z-modal` | `50` |
| `--z-toast` | `60` |
| `--duration-fast` | `120ms` |
| `--duration-normal` | `200ms` |

Utility classes: `.touch-target`, `.safe-pb`, `.editor-shell-height`. See
`docs/design-system/EDITOR-LAYOUT.md` for the breakpoint matrix.

## Typography

- Sans: system UI stack (`--font-sans`).
- Mono: system mono stack (`--font-mono`) for timecodes, paths, dimensions.
- Scale: page title `text-xl`, section title `text-base`, body `text-sm`,
  metadata `text-xs`, micro labels `text-[11px]`.
- Weight: `font-medium` for controls, `font-semibold` for headings.
- Uppercase tracking is reserved for inspector labels and tool panel headings.

## Radius, elevation, motion

- Radius: `sm` 6px, `md` 8px, `lg` 10px, `xl` 14px.
- Shadows: `sm` subtle, `md` menus, `lg` modals. Editing surfaces rely on
  borders more than shadows.
- Motion: `fade-in` 150ms and `slide-up` 200ms via `animate-fade-in` /
  `animate-slide-up`. Respect the user's reduced-motion preference when adding
  new animation.

## Component rules

- Use `Button`, `Input`, `Select`, `Switch`, `Slider`, `Dialog`, `Tooltip`,
  `Card` from `src/components/ui/` before creating anything new.
- Use `cn()` for conditional classes; never concatenate class strings manually.
- Every icon-only control needs an `aria-label`. Toggle controls need
  `aria-pressed`; dialogs use Radix focus management.
- Disabled is the correct state for unimplemented capability. Do not fake
  export, rendering, or persistence.
- Status must always be explicit: "Preview only", "not persisted", "not
  implemented in this phase".

## Accessibility baseline

- Visible focus ring: 2px `--color-ring` with 2px offset.
- Text contrast targets WCAG AA on the dark surfaces above.
- Keyboard: Tab order follows visual order; dialog closes on Escape; timeline
  ruler is focusable and moves the playhead with arrow keys.
- Do not rely on color alone — pair it with text or an icon.
