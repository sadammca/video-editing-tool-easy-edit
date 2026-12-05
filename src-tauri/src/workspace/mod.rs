use std::fs;
use std::path::{Path, PathBuf};

pub const REQUIRED_SUBDIRS: &[&str] = &[
    "Projects",
    "Imports",
    "Imports/Images",
    "Imports/Videos",
    "Imports/Audio",
    "Exports",
    "Temporary",
    "Workspace-Settings",
    "Workspace-Settings/Thumbnails",
];

pub fn initialize_workspace_dirs(root: &Path) -> Result<(), String> {
    if !root.is_absolute() {
        return Err("Workspace root must be an absolute path.".to_string());
    }
    for rel in REQUIRED_SUBDIRS {
        let dir = root.join(rel);
        fs::create_dir_all(&dir)
            .map_err(|err| format!("Failed to create {}: {err}", dir.display()))?;
    }
    Ok(())
}

pub fn inspect_workspace_dirs(root: &Path) -> (bool, Vec<String>) {
    let mut missing = Vec::new();
    for rel in REQUIRED_SUBDIRS {
        if !root.join(rel).is_dir() {
            missing.push((*rel).to_string());
        }
    }
    (missing.is_empty(), missing)
}

pub fn temporary_render_path(root: &Path, job_id: &str, ext: &str) -> PathBuf {
    let safe_ext = ext.trim_start_matches('.');
    root.join("Temporary")
        .join(format!("render-{job_id}.{safe_ext}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_temporary_render_path() {
        let path = temporary_render_path(Path::new("/tmp/ws"), "job1", "mp4");
        assert_eq!(path, PathBuf::from("/tmp/ws/Temporary/render-job1.mp4"));
    }
}
