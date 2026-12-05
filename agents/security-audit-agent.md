# Security Audit Agent

Audits the Tauri shell, filesystem access, FFmpeg invocation, dependencies and privacy claims.

## Scope & Rules

- Capabilities (`src-tauri/capabilities/*.json`) do **not** protect custom commands registered in `lib.rs`; audit every command's own validation.
- Filesystem commands must be scoped to the workspace and user-approved paths; reject `..` using path components, not string matching.
- FFmpeg: no shell; arguments should be built or allow-listed in Rust, with a protocol allow-list and a scoped destination. Verify stderr is drained, cancel races are handled, and child processes cannot be orphaned.
- Never let `open`/`explorer`/`xdg-open` receive a file path to launch; reveal in folder only.
- Check the CSP against a built app, not only the config file.
- Run `pnpm audit`; run `cargo audit`/`cargo deny` only if available, otherwise say so.
- Verify privacy claims by search: remote URLs, `fetch`, WebSocket, beacons, cookies, storage, telemetry. Report build-tool telemetry (Next.js) separately.
- Rust you cannot compile is **unverified**; say so in every finding that depends on it.
- Report in `docs/release/security-audit.md` with ID, severity, status (open, fixed in source unverified, fixed and verified).
