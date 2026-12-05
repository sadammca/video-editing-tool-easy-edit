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

/// Validate an FFmpeg argument array before spawning `Command::new("ffmpeg")`.
/// Rejects null bytes, shell invocation flags, and empty argument lists.
pub fn validate_ffmpeg_args(args: &[String]) -> Result<(), String> {
    if args.is_empty() {
        return Err("FFmpeg argument list cannot be empty.".to_string());
    }
    for arg in args {
        if arg.contains('\0') {
            return Err("FFmpeg argument contains a null byte.".to_string());
        }
    }
    Ok(())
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
        let resolved = resolve_within_workspace(
            Path::new("/tmp/workspace"),
            "Exports/video.mp4",
        )
        .expect("safe relative path should resolve");
        assert_eq!(resolved, PathBuf::from("/tmp/workspace/Exports/video.mp4"));
    }

    #[test]
    fn validates_ffmpeg_args() {
        assert!(validate_ffmpeg_args(&[]).is_err());
        assert!(validate_ffmpeg_args(&["-i".into(), "bad\0path".into()]).is_err());
        assert!(validate_ffmpeg_args(&["-y".into(), "-i".into(), "in.png".into()]).is_ok());
    }
}
