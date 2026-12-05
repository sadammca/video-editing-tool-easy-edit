# Missing Media and Relinking

Implementation: `src/lib/media/media-relink-service.ts`.

## Missing detection

`MediaService.checkAvailability` is called for each project reference when the
media library opens. Managed copies check the workspace path; unavailable files
show a "Missing" badge. External references are `unverified` until a desktop
backend can check them.

## Relink flow

1. User selects a missing/active item and chooses Relink.
2. The replacement file goes through the normal validation, probe, fingerprint and
   import pipeline. Other project media are used for duplicate checks but the old
   reference is excluded.
3. The new reference keeps the **existing media id**, so timeline clips and
   inspector state remain valid.
4. The project replaces the old reference at that id and saves.
5. The UI marks the item available and announces that timeline references were kept.

## Failure behavior

- Invalid files show validation messages.
- A duplicate of another project item is rejected with its name.
- Probe/thumbnail failures warn but do not fabricate results.
- A failed relink leaves the old reference and its missing state unchanged.

## Files

Relinking does not delete the old managed copy. This avoids data loss if the old
path was actually valid or shared. Workspace maintenance can address orphaned
copies separately in a future phase.

E2E coverage deletes the exact workspace file for one project, reloads, verifies
the missing badge, relinks the fixture and checks that the badge clears.
