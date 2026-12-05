# Media and Workspace Security

## Trust boundaries

- Browser files are untrusted input. Desktop IPC will be the only privileged path.
- No media bytes or metadata leave the device. There are no uploads or accounts.
- All UI access goes through `PlatformService`; components do not touch FSA/OPFS or
  Tauri directly.

## Path safety

`src/lib/utilities/path.ts` rejects:

- absolute paths and drive-letter paths;
- empty paths;
- `.`/`..` traversal segments anywhere in the path;
- NUL characters;
- workspace roots outside the active root.

Workspace-relative paths are normalized to POSIX separators. File names in the
workspace are generated from local IDs; original display names are not used as
paths.

## Validation

- Extension, MIME, signature and size checks run before writes.
- Signature sniffing prevents a renamed executable/text file from being treated as
  media.
- Invalid names are rejected; no command execution is involved.

## Browser storage

- OPFS is origin-scoped; FSA permission is user-granted and checked before use.
- FSA handles are kept in IndexedDB and never sent anywhere.
- Object URLs are revocable and released on unmount/close.
- Temporary cleanup only removes manifest entries.

## Honesty and data safety

- Removing a media reference does not delete the original user file.
- Missing files are labelled and relinked explicitly.
- Export/rendering/native operations are disabled when unsupported.
- No fake success responses are returned from desktop media calls.

## Residual risks

- Browser storage can be cleared by the user or evicted by the browser.
- Browser decoding/metadata is limited; warnings state this.
- Rust commands are not present, so desktop filesystem security is not implemented
  or verified in this phase.
