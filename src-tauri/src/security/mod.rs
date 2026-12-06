use std::path::{Component, Path, PathBuf};

/// Validate that a relative workspace path contains no traversal (`..`),
/// root components, prefixes, or null bytes.
pub fn validate_safe_relative_path(relative: &str) -> Result<PathBuf, String> {
    if relative.is_empty() || relative.contains('\0') {
        return Err("Path cannot be empty or contain null bytes.".to_string());
    }
    let path = Path::new(relative);
    let mut clean = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(format!("Unsafe path component in '{relative}'."));
            }
        }
    }
    if clean.as_os_str().is_empty() {
        return Err("Path resolved to an empty location.".to_string());
    }
    Ok(clean)
}

/// Resolve a relative path inside a validated workspace root.
pub fn resolve_within_workspace(root: &Path, relative: &str) -> Result<PathBuf, String> {
    let safe_rel = validate_safe_relative_path(relative)?;
    Ok(root.join(safe_rel))
}

/// Canonicalize when possible; fall back to a cleaned absolute path.
pub fn normalize_path(path: &Path) -> PathBuf {
    path.canonicalize().unwrap_or_else(|_| {
        let mut out = PathBuf::new();
        for component in path.components() {
            match component {
                Component::ParentDir => {
                    out.pop();
                }
                Component::CurDir => {}
                other => out.push(other.as_os_str()),
            }
        }
        out
    })
}

fn is_same_or_child(root: &Path, candidate: &Path) -> bool {
    let root_n = normalize_path(root);
    let cand_n = normalize_path(candidate);
    cand_n.starts_with(&root_n)
}

/// True when `path` is inside the workspace root or any approved external path
/// (file itself or a parent directory grant).
pub fn path_is_allowed(
    path: &Path,
    workspace_root: Option<&Path>,
    approved_paths: &[PathBuf],
) -> bool {
    if let Some(root) = workspace_root {
        if is_same_or_child(root, path) {
            return true;
        }
    }
    for approved in approved_paths {
        if is_same_or_child(approved, path) || normalize_path(path) == normalize_path(approved) {
            return true;
        }
    }
    false
}

pub fn ensure_path_allowed(
    path: &str,
    workspace_root: Option<&Path>,
    approved_paths: &[PathBuf],
) -> Result<PathBuf, String> {
    if path.trim().is_empty() || path.contains('\0') {
        return Err("Invalid filesystem path.".to_string());
    }
    let candidate = PathBuf::from(path);
    if !candidate.is_absolute() {
        return Err("Filesystem paths must be absolute.".to_string());
    }
    if candidate
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        return Err(format!("Path traversal segment rejected in '{path}'."));
    }
    if workspace_root.is_none() && approved_paths.is_empty() {
        return Err(
            "No desktop workspace is active. Select or initialize a workspace before file access."
                .to_string(),
        );
    }
    if !path_is_allowed(&candidate, workspace_root, approved_paths) {
        return Err(format!(
            "Path '{path}' is outside the active workspace and approved media locations."
        ));
    }
    Ok(candidate)
}

/// Destination must stay under `<workspace>/Exports` (or an approved Exports override).
pub fn ensure_export_destination(
    destination: &Path,
    workspace_root: &Path,
) -> Result<PathBuf, String> {
    let exports = workspace_root.join("Exports");
    if !is_same_or_child(&exports, destination) {
        return Err(format!(
            "Export destination must be inside '{}'.",
            exports.display()
        ));
    }
    Ok(normalize_path(destination))
}

const ALLOWED_FFMPEG_FLAGS: &[&str] = &[
    "-y",
    "-n",
    "-i",
    "-f",
    "-c",
    "-c:v",
    "-c:a",
    "-codec",
    "-codec:v",
    "-codec:a",
    "-b:v",
    "-b:a",
    "-bufsize",
    "-maxrate",
    "-minrate",
    "-crf",
    "-preset",
    "-tune",
    "-profile:v",
    "-level",
    "-pix_fmt",
    "-r",
    "-s",
    "-vf",
    "-af",
    "-filter_complex",
    "-map",
    "-map_metadata",
    "-shortest",
    "-t",
    "-ss",
    "-to",
    "-loop",
    "-stream_loop",
    "-framerate",
    "-fps_mode",
    "-vsync",
    "-movflags",
    "-metadata",
    "-progress",
    "-nostats",
    "-hide_banner",
    "-loglevel",
    "-threads",
    "-an",
    "-vn",
    "-sn",
    "-protocol_whitelist",
];

fn is_allowed_ffmpeg_flag(flag: &str) -> bool {
    if ALLOWED_FFMPEG_FLAGS.contains(&flag) {
        return true;
    }
    // Allow -b:v:0 style stream-specifier forms for bitrate/codec maps.
    flag.starts_with("-b:")
        || flag.starts_with("-c:")
        || flag.starts_with("-codec:")
        || flag.starts_with("-filter:")
        || flag.starts_with("-map")
}

fn looks_like_flag(arg: &str) -> bool {
    arg.starts_with('-') && arg.len() > 1 && !arg.starts_with("-.")
}

fn is_dangerous_input(value: &str) -> bool {
    let lower = value.to_ascii_lowercase();
    lower.contains("://")
        || lower.starts_with("concat:")
        || lower.starts_with("subfile:")
        || lower.starts_with("pipe:")
        || lower.starts_with("fd:")
}

/// Validate an FFmpeg argument array before spawning `Command::new("ffmpeg")`.
/// Rejects null bytes, empty lists, disallowed flags, and non-file protocols on `-i`.
/// When a workspace is provided, every `-i` path and the final output path must be allowed.
pub fn validate_ffmpeg_args(args: &[String]) -> Result<(), String> {
    validate_ffmpeg_args_scoped(args, None, &[])
}

pub fn validate_ffmpeg_args_scoped(
    args: &[String],
    workspace_root: Option<&Path>,
    approved_paths: &[PathBuf],
) -> Result<(), String> {
    if args.is_empty() {
        return Err("FFmpeg argument list cannot be empty.".to_string());
    }
    for arg in args {
        if arg.contains('\0') {
            return Err("FFmpeg argument contains a null byte.".to_string());
        }
    }

    let mut i = 0;
    while i < args.len() {
        let arg = &args[i];
        if looks_like_flag(arg) {
            if arg == "-protocol_whitelist" {
                i += 1;
                if i >= args.len() {
                    return Err("Missing value for -protocol_whitelist.".to_string());
                }
                let value = args[i].as_str();
                if value.split(',').any(|part| {
                    let p = part.trim();
                    !p.is_empty() && p != "file" && p != "crypto" && p != "data"
                }) {
                    return Err(
                        "Only file,crypto,data are allowed in -protocol_whitelist.".to_string(),
                    );
                }
                i += 1;
                continue;
            }
            if !is_allowed_ffmpeg_flag(arg) {
                return Err(format!("FFmpeg flag '{arg}' is not on the allowlist."));
            }
            if arg == "-i" {
                i += 1;
                if i >= args.len() {
                    return Err("Missing input path after -i.".to_string());
                }
                let input = &args[i];
                if is_dangerous_input(input) {
                    return Err(format!("Refusing non-file FFmpeg input '{input}'."));
                }
                if workspace_root.is_some() || !approved_paths.is_empty() {
                    ensure_path_allowed(input, workspace_root, approved_paths)?;
                }
            }
            i += 1;
            continue;
        }
        // Non-flag token: only the final output path is expected outside paired values.
        i += 1;
    }

    if let Some(last) = args.last() {
        if looks_like_flag(last) {
            return Err("FFmpeg argument list is missing an output path.".to_string());
        }
        if let Some(root) = workspace_root {
            // Output may be Temporary/render-* or Exports/*; both under workspace.
            ensure_path_allowed(last, Some(root), approved_paths)?;
        }
    }

    Ok(())
}

/// Ensure `-protocol_whitelist file,crypto` is present (insert after `-y`/`-n` if needed).
pub fn ensure_protocol_whitelist(args: &mut Vec<String>) {
    let has = args.windows(2).any(|w| w[0] == "-protocol_whitelist");
    if has {
        return;
    }
    let insert_at = if args.first().map(String::as_str) == Some("-y")
        || args.first().map(String::as_str) == Some("-n")
    {
        1
    } else {
        0
    };
    args.insert(insert_at, "-protocol_whitelist".into());
    args.insert(insert_at + 1, "file,crypto".into());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_parent_traversal() {
        assert!(validate_safe_relative_path("../secret").is_err());
        assert!(validate_safe_relative_path("Imports/../../etc/passwd").is_err());
        assert!(validate_safe_relative_path("/abs/path").is_err());
    }

    #[test]
    fn accepts_safe_workspace_paths() {
        let resolved = resolve_within_workspace(Path::new("/tmp/workspace"), "Exports/video.mp4")
            .expect("safe relative path should resolve");
        assert_eq!(resolved, PathBuf::from("/tmp/workspace/Exports/video.mp4"));
    }

    #[test]
    fn validates_ffmpeg_args() {
        assert!(validate_ffmpeg_args(&[]).is_err());
        assert!(validate_ffmpeg_args(&["-i".into(), "bad\0path".into()]).is_err());
        assert!(validate_ffmpeg_args(&["-y".into(), "-i".into(), "in.png".into(), "out.mp4".into()]).is_ok());
        assert!(validate_ffmpeg_args(&["-y".into(), "-filter_script".into(), "x".into()]).is_err());
        assert!(validate_ffmpeg_args(&[
            "-y".into(),
            "-i".into(),
            "http://evil".into(),
            "out.mp4".into()
        ])
        .is_err());
    }

    #[test]
    fn scopes_paths_to_workspace() {
        let root = PathBuf::from("/tmp/ws");
        assert!(ensure_path_allowed("/tmp/ws/Imports/a.mp4", Some(&root), &[]).is_ok());
        assert!(ensure_path_allowed("/etc/passwd", Some(&root), &[]).is_err());
        let approved = vec![PathBuf::from("/tmp/media")];
        assert!(ensure_path_allowed("/tmp/media/clip.mp4", Some(&root), &approved).is_ok());
    }

    #[test]
    fn export_destination_must_be_under_exports() {
        let root = Path::new("/tmp/ws");
        assert!(ensure_export_destination(Path::new("/tmp/ws/Exports/a.mp4"), root).is_ok());
        assert!(ensure_export_destination(Path::new("/tmp/ws/Projects/a.mp4"), root).is_err());
    }
}
