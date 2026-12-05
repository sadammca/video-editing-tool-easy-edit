# Skill: Desktop Security Audit

## Purpose
Audit the Tauri desktop shell and its Rust commands for filesystem, process and webview risks.

## When to use
Use when reviewing `src-tauri/`, adding a Tauri command, changing capabilities or CSP, or touching FFmpeg invocation.

## Required context
- `docs/release/security-audit.md` (open findings S-1, S-2, S-8, S-9).
- Tauri 2 capability and CSP model: capabilities do not gate custom commands.
- Constraint: local-first, no network features.

## Files to inspect
- `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
- `src-tauri/src/lib.rs` (registered commands)
- `src-tauri/src/security/mod.rs`, `commands/{files,export,projects,workspace}.rs`, `storage/mod.rs`

## Implementation instructions
1. Enumerate every command in `generate_handler!`; for each, list who can call it (any webview script) and what it can touch.
2. Check path handling uses `Path::components()`; reject `ParentDir`, empty, NUL; scope to the workspace root or approved paths.
3. For FFmpeg: confirm no shell, validate or build args in Rust, allow only known options and `file`/`pipe` protocols, scope the destination.
4. Confirm child process hygiene: drain stderr, handle cancel before spawn and after registration, no orphan on app exit.
5. Confirm nothing launches user files (`open`, `explorer`, `xdg-open` take folders or reveal files).
6. Verify the CSP in a built app (hydration, IPC, `blob:` media).
7. Run `cargo test`, `cargo audit`/`deny` when available; otherwise label findings unverified.

## Coding standards
- Defence in depth: validate in Rust even if the TypeScript caller validates.
- Never log or return more path detail than needed.
- Prefer typed command inputs over free-form argument arrays.

## Testing requirements
- Rust unit tests for each validator (`files.rs`, `security/mod.rs`).
- A negative test per rejected input class.
- Manual desktop run for CSP and export.

## Common mistakes
- Assuming `core:default` capabilities protect custom commands.
- String matching for `..` (misses `..\\` on Windows).
- Spawning a piped child without reading stderr.
- Claiming a Rust fix is verified without compiling it.

## Completion checklist
- [ ] Every command reviewed and listed
- [ ] Findings recorded with severity and verification status
- [ ] Unverified items clearly labelled
- [ ] Release blockers copied to the release checklist
