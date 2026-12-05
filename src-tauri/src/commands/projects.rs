use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::commands::workspace::WorkspaceState;
use crate::security::resolve_within_workspace;
use crate::storage::write_atomic_text;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummaryRecord {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub last_opened_at: Option<String>,
    pub duration_ms: u64,
    pub media_count: Option<usize>,
    pub status: Option<String>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub fps: Option<u32>,
    pub aspect_ratio: Option<String>,
    pub resolution: Option<String>,
    pub thumbnail_path: Option<String>,
    pub location: Option<String>,
    pub schema_version: Option<u64>,
    pub app_version: Option<String>,
}

fn ensure_project_subdirectories(project_dir: &Path) -> Result<(), String> {
    for sub in ["backups", "recovery", "cache", "exports", "logs"] {
        fs::create_dir_all(project_dir.join(sub))
            .map_err(|err| format!("Failed to create project subdir '{sub}': {err}"))?;
    }
    Ok(())
}

fn project_dir_in_workspace(root: &Path, project_id: &str) -> Result<PathBuf, String> {
    resolve_within_workspace(&root.join("Projects"), project_id)
}

fn active_root(state: &tauri::State<'_, WorkspaceState>) -> Result<PathBuf, String> {
    state.current_root()
}

#[tauri::command]
pub fn list_projects(
    state: tauri::State<'_, WorkspaceState>,
) -> Result<Vec<ProjectSummaryRecord>, String> {
    let root = active_root(&state)?;
    let projects_dir = root.join("Projects");
    if !projects_dir.is_dir() {
        return Ok(Vec::new());
    }
    let read = fs::read_dir(&projects_dir)
        .map_err(|err| format!("Failed to read Projects directory: {err}"))?;
    let mut summaries = Vec::new();
    for entry in read.flatten() {
        let dir = entry.path();
        if !dir.is_dir() {
            continue;
        }
        let metadata_file = dir.join("metadata.json");
        if metadata_file.is_file() {
            if let Ok(text) = fs::read_to_string(&metadata_file) {
                if let Ok(summary) = serde_json::from_str::<ProjectSummaryRecord>(&text) {
                    summaries.push(summary);
                    continue;
                }
            }
        }
        let project_file = dir.join("project.json");
        if project_file.is_file() {
            if let Ok(text) = fs::read_to_string(&project_file) {
                if let Ok(json) = serde_json::from_str::<Value>(&text) {
                    if let (Some(id), Some(name)) = (
                        json.get("id").and_then(|v| v.as_str()),
                        json.get("name").and_then(|v| v.as_str()),
                    ) {
                        let updated_at = json
                            .get("updatedAt")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();
                        let created_at = json
                            .get("createdAt")
                            .and_then(|v| v.as_str())
                            .unwrap_or(&updated_at)
                            .to_string();
                        summaries.push(ProjectSummaryRecord {
                            id: id.to_string(),
                            name: name.to_string(),
                            created_at,
                            updated_at,
                            last_opened_at: json
                                .get("lastOpenedAt")
                                .and_then(|v| v.as_str())
                                .map(str::to_string),
                            duration_ms: 0,
                            media_count: json
                                .get("mediaItems")
                                .and_then(|v| v.as_array())
                                .map(|a| a.len()),
                            status: json
                                .get("status")
                                .and_then(|v| v.as_str())
                                .map(str::to_string),
                            width: json
                                .pointer("/settings/width")
                                .and_then(|v| v.as_u64())
                                .map(|n| n as u32),
                            height: json
                                .pointer("/settings/height")
                                .and_then(|v| v.as_u64())
                                .map(|n| n as u32),
                            fps: json
                                .pointer("/settings/fps")
                                .and_then(|v| v.as_u64())
                                .map(|n| n as u32),
                            aspect_ratio: json
                                .pointer("/studio/aspectRatio")
                                .and_then(|v| v.as_str())
                                .map(str::to_string),
                            resolution: json
                                .pointer("/studio/resolution")
                                .and_then(|v| v.as_str())
                                .map(str::to_string),
                            thumbnail_path: json
                                .get("thumbnailPath")
                                .and_then(|v| v.as_str())
                                .map(str::to_string),
                            location: Some(dir.to_string_lossy().to_string()),
                            schema_version: json.get("schemaVersion").and_then(|v| v.as_u64()),
                            app_version: json
                                .get("appVersion")
                                .and_then(|v| v.as_str())
                                .map(str::to_string),
                        });
                    }
                }
            }
        }
    }
    summaries.sort_by(|a, b| b.updated_at.cmp(&a.updated_at));
    Ok(summaries)
}

#[tauri::command]
pub fn read_project(
    project_id: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<Value, String> {
    let root = active_root(&state)?;
    let dir = project_dir_in_workspace(&root, &project_id)?;
    let project_file = dir.join("project.json");
    let raw = fs::read_to_string(&project_file)
        .map_err(|err| format!("Failed to read project '{project_id}': {err}"))?;
    serde_json::from_str::<Value>(&raw)
        .map_err(|err| format!("Project '{project_id}' contains invalid JSON: {err}"))
}

#[tauri::command]
pub fn write_project(
    project: Value,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    let root = active_root(&state)?;
    let id = project
        .get("id")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Project id is required.".to_string())?;
    let name = project
        .get("name")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "Project name is required.".to_string())?;
    let dir = project_dir_in_workspace(&root, id)?;
    ensure_project_subdirectories(&dir)?;

    let serialized = serde_json::to_string_pretty(&project)
        .map_err(|err| format!("Failed to serialize project '{id}': {err}"))?;
    write_atomic_text(&dir.join("project.json"), &serialized)?;

    let now_fallback = String::new();
    let updated_at = project
        .get("updatedAt")
        .and_then(|v| v.as_str())
        .unwrap_or(&now_fallback)
        .to_string();
    let created_at = project
        .get("createdAt")
        .and_then(|v| v.as_str())
        .unwrap_or(&updated_at)
        .to_string();

    let summary = ProjectSummaryRecord {
        id: id.to_string(),
        name: name.to_string(),
        created_at,
        updated_at,
        last_opened_at: project
            .get("lastOpenedAt")
            .and_then(|v| v.as_str())
            .map(str::to_string),
        duration_ms: 0,
        media_count: project
            .get("mediaItems")
            .and_then(|v| v.as_array())
            .map(|a| a.len()),
        status: project
            .get("status")
            .and_then(|v| v.as_str())
            .map(str::to_string),
        width: project
            .pointer("/settings/width")
            .and_then(|v| v.as_u64())
            .map(|n| n as u32),
        height: project
            .pointer("/settings/height")
            .and_then(|v| v.as_u64())
            .map(|n| n as u32),
        fps: project
            .pointer("/settings/fps")
            .and_then(|v| v.as_u64())
            .map(|n| n as u32),
        aspect_ratio: project
            .pointer("/studio/aspectRatio")
            .and_then(|v| v.as_str())
            .map(str::to_string),
        resolution: project
            .pointer("/studio/resolution")
            .and_then(|v| v.as_str())
            .map(str::to_string),
        thumbnail_path: project
            .get("thumbnailPath")
            .and_then(|v| v.as_str())
            .map(str::to_string),
        location: Some(dir.to_string_lossy().to_string()),
        schema_version: project.get("schemaVersion").and_then(|v| v.as_u64()),
        app_version: project
            .get("appVersion")
            .and_then(|v| v.as_str())
            .map(str::to_string),
    };
    if let Ok(meta_json) = serde_json::to_string_pretty(&summary) {
        let _ = write_atomic_text(&dir.join("metadata.json"), &meta_json);
    }
    Ok(())
}

#[tauri::command]
pub fn delete_project(
    project_id: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    let root = active_root(&state)?;
    let dir = project_dir_in_workspace(&root, &project_id)?;
    let projects_root = root.join("Projects");
    if dir == projects_root || !dir.starts_with(&projects_root) {
        return Err("Refusing to delete outside workspace Projects directory.".to_string());
    }
    if dir.exists() {
        fs::remove_dir_all(&dir)
            .map_err(|err| format!("Failed to delete project directory '{project_id}': {err}"))?;
    }
    Ok(())
}

#[tauri::command]
pub fn open_output_location(path: String) -> Result<bool, String> {
    if path.trim().is_empty() || path.contains('\0') {
        return Err("Invalid output path.".to_string());
    }
    let target = Path::new(&path);
    let open_target = if target.exists() {
        target
    } else if let Some(parent) = target.parent() {
        if parent.exists() {
            parent
        } else {
            return Err(format!("Output location '{}' does not exist.", path));
        }
    } else {
        return Err(format!("Output location '{}' does not exist.", path));
    };

    #[cfg(target_os = "macos")]
    let status = if target.is_file() {
        Command::new("open").arg("-R").arg(target).status()
    } else {
        Command::new("open").arg(open_target).status()
    };

    // Never pass a file to `explorer`/`xdg-open` directly: that would LAUNCH it
    // (including executables). Files are only revealed in their folder.
    #[cfg(target_os = "windows")]
    let status = if target.is_file() {
        Command::new("explorer")
            .arg(format!("/select,{}", target.display()))
            .status()
    } else {
        Command::new("explorer").arg(open_target).status()
    };

    #[cfg(all(unix, not(target_os = "macos")))]
    let status = if target.is_file() {
        match target.parent() {
            Some(parent) => Command::new("xdg-open").arg(parent).status(),
            None => return Err("Output file has no parent folder.".to_string()),
        }
    } else {
        Command::new("xdg-open").arg(open_target).status()
    };

    status
        .map(|exit| exit.success())
        .map_err(|err| format!("Failed to open output location: {err}"))
}
