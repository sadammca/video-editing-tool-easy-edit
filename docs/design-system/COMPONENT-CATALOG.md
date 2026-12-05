# Component Catalog

Inventory of reusable UI through Phase 04. Every component is typed, tokenized
and usable without page-specific knowledge.

## UI primitives (`src/components/ui/`)

| Component | Variants / props | Notes |
| --- | --- | --- |
| `Button` | `default`, `secondary`, `outline`, `ghost`, `destructive`; `sm`, `default`, `lg`, `icon`; `asChild` | Radix Slot for links |
| `Card` | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter` | Surface + border |
| `Badge` | `default`, `secondary`, `outline`, `success`, `warning`, `destructive` | Status labels |
| `Input` | native input props | Focus ring, invalid styling |
| `Textarea` | native textarea props | Inspector text content |
| `Label` | Radix label | Pairs with inputs |
| `Dialog` | Radix dialog parts | Focus trap, Escape, overlay |
| `Select` | Radix select parts | Keyboard navigation |
| `Slider` | Radix slider | Single or range thumbs |
| `Switch` | Radix switch | Toggles |
| `Tabs` | Radix tabs | Section switching |
| `DropdownMenu` | Radix menu parts | Context actions |
| `Tooltip` | Radix tooltip + provider | Collapsed sidebar labels |
| `Separator` | Radix separator | Section dividers |
| `ScrollArea` | Radix scroll area | Optional scroll styling |
| `WaveformProgress` | `percent` (0-100 or `null`), `bars`, `label` | Waveform-style progress bar (export dialog); `null` = indeterminate sweep, real values only |

## Layout components (`src/components/layout/`)

| Component | Purpose |
| --- | --- |
| `AppShell` | Sidebar + topbar + scrollable main region |
| `Sidebar` | Primary navigation, New Project, collapse state |
| `Topbar` | Page title and browser/desktop workspace summary |
| `PageHeader` | Title, description, action slot |

## Editor components (`src/components/editor/`, `src/components/timeline/`)

| Component | Purpose |
| --- | --- |
| `EditorToolbar` | Project name, save status, undo/redo (disabled), export (disabled) |
| `LeftToolsPanel` | Eight tool groups in one editor |
| `PreviewStage` | Aspect-ratio canvas placeholder, playback controls, preview zoom |
| `PropertiesPanel` | Collapsible inspector that switches per tool |
| `InspectorControls` | `InspectorField`, `SliderField`, `SelectField`, `ReadonlyField` |
| `Timeline` | Ruler, playhead, four tracks, clips, visibility/lock, zoom |
| `MediaLibraryPanel` | Local import, search/filter/sort, grid/list, selection, details, relink, remove |
| `MediaThumbnail` | Workspace thumbnail blob with lazy loading and kind fallback |
| `MediaPreviewDialog` | Local video/audio/image preview with object-URL cleanup |

## Feature components

| Area | Components |
| --- | --- |
| Projects | `DashboardOverview`, `ProjectsOverview`, `ProjectsGrid`, `ProjectCard`, `EmptyProjects`, `ProjectCreationDialog`, `ProjectsProvider` (persisted workspace JSON), `ProjectCreationProvider` |
| Workspace | `WorkspaceGate`, `WorkspaceSelector`, `WorkspaceSummary`, `SettingsOverview` |
| Providers | `PlatformProvider`, `WorkspaceProvider`, `TooltipProvider` |

## Interaction states

- Hover: background shifts to `accent`/`surface-3`.
- Focus: 2px violet ring at 2px offset.
- Selected: `primary` text or background tint; clips add a 2px ring.
- Disabled: reduced opacity, pointer events off, explanatory title/label.
- Empty: plain-language message plus a primary action where relevant.
- Loading: spinner + "Preparing workspace…", never a blank screen.
- Error: inline message near the failing control; no silent failure.

## Usage rules

1. Prefer composition over new primitives.
2. Keep tool-specific controls inside `InspectorControls`.
3. Never hardcode project dimensions or FPS in components; read options/props.
4. Any capability that is not implemented must render disabled with an
   explanation — no simulated results.
