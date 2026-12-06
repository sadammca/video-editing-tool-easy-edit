# Easy Editing v0.2.0 — Working steps

**Status:** Pre-release (current). Browser evaluation remains the primary path.  
**Theme:** Multi-track timeline on top of the v0.1.0 editor.  
**Phase:** 11 — see `docs/phases/PHASE-11.md`.

Everything from [v0.1.0 working steps](../v0.1.0/WORKING-STEPS.md) still applies. This page adds **what is new in 0.2.0**.

## What is new in 0.2.0

- Extra **video** and **audio** tracks (up to 8 of each)
- Drag **reorder** tracks (higher track paints above in preview and export)
- **Hide** track (preview + export) / **lock** track (edit only)
- Import prefers the **selected** matching track
- **Same-track ripple** delete on image, video, audio, and text
- Transitions are **per-track** only (not across tracks)
- Composition schema **v2**; sidebar shows **v0.2.0**

Not included: track grouping, cross-track ripple, drag clips between tracks.

## Run the app

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`. Confirm sidebar: **Easy Editing v0.2.0**.

## Working steps (v0.2.0 full path)

### 1. Create a project

1. **My Projects** → **New project**.
2. Set name, aspect, resolution, FPS → open editor.

### 2. Import media

1. **Media Library** → import files.
2. (Optional) Click the timeline track you want to fill.
3. **Add to timeline** — clips go to the selected matching track, else the first track of that kind.

### 3. Add extra tracks

1. In the timeline chrome:
   - **Video +** — add another video track
   - **Audio +** — add another audio track
2. Cap: **8** video and **8** audio tracks (including the default).
3. To remove: select an **empty** extra track → **Track −** (you cannot remove the last track of a kind).

### 4. Reorder and layer

1. Drag the **grip** on a track label to reorder.
2. Tracks higher in the list paint **above** lower ones (B-roll over A-roll).
3. Eye icon: hide from preview and export.  
   Lock icon: block edits (still exports if visible).

### 5. Edit with ripple

1. Trim, split, move clips as in v0.1.0.
2. **Delete** a clip on image / video / audio / text → following clips on **that track** close the gap (ripple).
3. Transitions: only between adjacent clips on the **same** track.

### 6. Multi-track example (B-roll + VO)

1. Put main footage on **Videos**.
2. **Video +** → place B-roll on **Video 2**; drag that track above Videos.
3. **Audio +** → put voiceover on **Audio 2**; keep music on **Audio**.
4. Play preview to check stacking and levels.
5. Save (Cmd/Ctrl+S) and **Export** MP4/MOV.

### 7. Export

Same as v0.1.0:

1. **Export** → MP4 or MOV in browser.
2. Keep the tab open until download completes.
3. Output also tries to land in workspace `Exports/`.

## Verify after install / pull

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm test:e2e -- --grep-invert "export probe"
pnpm build
```

Multi-track unit coverage: `tests/unit/multi-track.test.ts`.

## Folder map for this version

```
docs/versions/v0.2.0/
  WORKING-STEPS.md     ← this file

docs/phases/PHASE-11.md
docs/user-guide/timeline-editing.md   # multi-track section
docs/WORKING-PROCESS.md               # full architecture process
CHANGELOG.md                          # [0.2.0] entry
VERSION.md                            # current = 0.2.0
```

## Limits still open

See `docs/release/known-limitations.md`. Browser WebM still disabled; desktop FFmpeg remains a PATH dependency.
