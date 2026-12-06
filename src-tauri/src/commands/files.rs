use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};

use crate::commands::workspace::WorkspaceState;
use crate::security::ensure_path_allowed;
use crate::storage::{write_atomic_bytes, write_atomic_text};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub kind: String,
    pub size_bytes: Option<u64>,
}

fn ensure_valid_path(path: &str) -> Result<(), String> {
    if path.trim().is_empty() || path.contains('\0') {
        return Err("Invalid filesystem path.".to_string());
    }
    // Component-based so `..` is rejected with either separator on every platform
    // (the previous string matching missed `..\` on Windows).
    if Path::new(path)
        .components()
        .any(|component| matches!(component, Component::ParentDir))
    {
        return Err(format!("Path traversal segment rejected in '{path}'."));
    }
    Ok(())
}

fn scoped_path(path: &str, state: &WorkspaceState) -> Result<PathBuf, String> {
    ensure_valid_path(path)?;
    let root = state.current_root_opt()?;
    let approved = state.approved_paths_snapshot()?;
    ensure_path_allowed(path, root.as_deref(), &approved)
}

/// Refuses to recursively delete filesystem roots and very shallow paths such as
/// `/`, `C:\` or `/Users`. Combined with workspace scoping (S-1).
fn ensure_not_shallow(path: &Path) -> Result<(), String> {
    let depth = path
        .components()
        .filter(|component| matches!(component, Component::Normal(_)))
        .count();
    if depth < 3 {
        return Err(format!(
            "Refusing to delete '{}': path is too close to the filesystem root.",
            path.display()
        ));
    }
    Ok(())
}

#[tauri::command]
pub fn file_exists(path: String, state: tauri::State<'_, WorkspaceState>) -> bool {
    scoped_path(&path, &state).map(|p| p.exists()).unwrap_or(false)
}

#[tauri::command]
pub fn ensure_directory(path: String, state: tauri::State<'_, WorkspaceState>) -> Result<(), String> {
    let target = scoped_path(&path, &state)?;
    fs::create_dir_all(&target)
        .map_err(|err| format!("Failed to create directory '{}': {err}", target.display()))
}

#[tauri::command]
pub fn list_directory(
    path: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<Vec<FileEntry>, String> {
    let dir = scoped_path(&path, &state)?;
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let read = fs::read_dir(&dir)
        .map_err(|err| format!("Failed to list directory '{}': {err}", dir.display()))?;
    let mut entries = Vec::new();
    for item in read.flatten() {
        let entry_path = item.path();
        let name = item.file_name().to_string_lossy().to_string();
        let is_dir = entry_path.is_dir();
        let size_bytes = if is_dir {
            None
        } else {
            item.metadata().ok().map(|meta| meta.len())
        };
        entries.push(FileEntry {
            name,
            path: entry_path.to_string_lossy().to_string(),
            kind: if is_dir {
                "directory".to_string()
            } else {
                "file".to_string()
            },
            size_bytes,
        });
    }
    entries.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(entries)
}

#[tauri::command]
pub fn read_text_file(path: String, state: tauri::State<'_, WorkspaceState>) -> Result<String, String> {
    let target = scoped_path(&path, &state)?;
    fs::read_to_string(&target)
        .map_err(|err| format!("Failed to read file '{}': {err}", target.display()))
}

#[tauri::command]
pub fn write_text_file(
    path: String,
    contents: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    let target = scoped_path(&path, &state)?;
    write_atomic_text(&target, &contents)
}

#[tauri::command]
pub fn read_binary_file(
    path: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<Vec<u8>, String> {
    let target = scoped_path(&path, &state)?;
    fs::read(&target).map_err(|err| format!("Failed to read binary file '{}': {err}", target.display()))
}

#[tauri::command]
pub fn write_binary_file(
    path: String,
    data: Vec<u8>,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    let target = scoped_path(&path, &state)?;
    write_atomic_bytes(&target, &data)
}

#[tauri::command]
pub fn copy_file(
    from_path: String,
    to_path: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    let from = scoped_path(&from_path, &state)?;
    let target = scoped_path(&to_path, &state)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to prepare target directory: {err}"))?;
    }
    fs::copy(&from, &target).map_err(|err| {
        format!(
            "Failed to copy '{}' to '{}': {err}",
            from.display(),
            target.display()
        )
    })?;
    Ok(())
}

#[tauri::command]
pub fn delete_entry(path: String, state: tauri::State<'_, WorkspaceState>) -> Result<(), String> {
    let target = scoped_path(&path, &state)?;
    ensure_not_shallow(&target)?;
    if !target.exists() {
        return Ok(());
    }
    if target.is_dir() {
        fs::remove_dir_all(&target)
            .map_err(|err| format!("Failed to delete directory '{}': {err}", target.display()))
    } else {
        fs::remove_file(&target)
            .map_err(|err| format!("Failed to delete file '{}': {err}", target.display()))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_empty_nul_and_parent_segments() {
        assert!(ensure_valid_path("").is_err());
        assert!(ensure_valid_path("a\0b").is_err());
        assert!(ensure_valid_path("..").is_err());
        assert!(ensure_valid_path("../a").is_err());
        assert!(ensure_valid_path("/a/../b").is_err());
        assert!(ensure_valid_path("/a/b/..").is_err());
        assert!(ensure_valid_path("/a/b/c.mp4").is_ok());
        assert!(ensure_valid_path("/a/..hidden/c").is_ok());
    }

    #[test]
    fn refuses_shallow_delete_targets() {
        assert!(ensure_not_shallow(Path::new("/")).is_err());
        assert!(ensure_not_shallow(Path::new("/Users")).is_err());
        assert!(ensure_not_shallow(Path::new("/Users/me")).is_err());
        assert!(ensure_not_shallow(Path::new("/Users/me/VideoStudio/Projects/x")).is_ok());
    }
}
