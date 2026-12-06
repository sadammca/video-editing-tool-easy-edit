use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::Manager;

use crate::storage::write_atomic_text;
use crate::workspace::{initialize_workspace_dirs, inspect_workspace_dirs};

#[derive(Default)]
pub struct WorkspaceState {
    pub root: Mutex<Option<PathBuf>>,
    /// Absolute files/directories granted via native pickers for external media.
    pub approved_paths: Mutex<Vec<PathBuf>>,
}

impl WorkspaceState {
    pub fn current_root(&self) -> Result<PathBuf, String> {
        let guard = self
            .root
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        guard
            .clone()
            .ok_or_else(|| "No desktop workspace selected or initialized yet.".to_string())
    }

    pub fn current_root_opt(&self) -> Result<Option<PathBuf>, String> {
        let guard = self
            .root
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        Ok(guard.clone())
    }

    pub fn approved_paths_snapshot(&self) -> Result<Vec<PathBuf>, String> {
        let guard = self
            .approved_paths
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        Ok(guard.clone())
    }

    pub fn set_root(&self, path: PathBuf) -> Result<(), String> {
        let mut guard = self
            .root
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        *guard = Some(path);
        Ok(())
    }

    pub fn clear_root(&self) -> Result<(), String> {
        let mut guard = self
            .root
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        *guard = None;
        let mut approved = self
            .approved_paths
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        approved.clear();
        Ok(())
    }

    pub fn approve_path(&self, path: PathBuf) -> Result<(), String> {
        if !path.is_absolute() {
            return Err("Approved media paths must be absolute.".to_string());
        }
        let mut guard = self
            .approved_paths
            .lock()
            .map_err(|_| "Workspace lock poisoned.".to_string())?;
        if !guard.iter().any(|existing| existing == &path) {
            guard.push(path);
        }
        Ok(())
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfoPayload {
    pub name: String,
    pub version: String,
    pub tauri_version: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInfoPayload {
    pub name: String,
    pub root_path: String,
    pub initialized: bool,
    pub mode: String,
    pub persistent: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceValidationPayload {
    pub valid: bool,
    pub path: String,
    pub exists: bool,
    pub initialized: bool,
    pub issues: Vec<String>,
}

fn config_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_local_data_dir()
        .map_err(|err| format!("Unable to resolve app local data directory: {err}"))?;
    Ok(dir.join("workspace-config.json"))
}

fn info_from_path(root: &Path) -> WorkspaceInfoPayload {
    let name = root
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("VideoStudio")
        .to_string();
    let (initialized, _) = inspect_workspace_dirs(root);
    WorkspaceInfoPayload {
        name,
        root_path: root.to_string_lossy().to_string(),
        initialized,
        mode: "native".to_string(),
        persistent: true,
    }
}

#[tauri::command]
pub fn app_info(app: tauri::AppHandle) -> AppInfoPayload {
    let pkg = app.package_info();
    AppInfoPayload {
        name: pkg.name.clone(),
        version: pkg.version.to_string(),
        tauri_version: Some("2".to_string()),
    }
}

#[tauri::command]
pub fn get_last_workspace(
    app: tauri::AppHandle,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<Option<WorkspaceInfoPayload>, String> {
    if let Ok(existing) = state.current_root() {
        return Ok(Some(info_from_path(&existing)));
    }
    let cfg = config_file_path(&app)?;
    if cfg.is_file() {
        if let Ok(raw) = fs::read_to_string(&cfg) {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
                if let Some(root_str) = val.get("rootPath").and_then(|v| v.as_str()) {
                    let root = PathBuf::from(root_str);
                    if root.is_dir() {
                        let _ = state.set_root(root.clone());
                        return Ok(Some(info_from_path(&root)));
                    }
                }
            }
        }
    }
    if let Ok(data_dir) = app.path().app_local_data_dir() {
        let default_root = data_dir.join("VideoStudio");
        initialize_workspace_dirs(&default_root)?;
        state.set_root(default_root.clone())?;
        return Ok(Some(info_from_path(&default_root)));
    }
    Ok(None)
}

#[tauri::command]
pub fn set_last_workspace(
    path: String,
    app: tauri::AppHandle,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    let root = PathBuf::from(&path);
    if !root.is_absolute() {
        return Err("Workspace path must be absolute.".to_string());
    }
    state.set_root(root)?;
    let cfg = config_file_path(&app)?;
    let payload = serde_json::json!({ "rootPath": path }).to_string();
    write_atomic_text(&cfg, &payload)
}

#[tauri::command]
pub fn clear_last_workspace(
    app: tauri::AppHandle,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    state.clear_root()?;
    if let Ok(cfg) = config_file_path(&app) {
        if cfg.exists() {
            let _ = fs::remove_file(cfg);
        }
    }
    Ok(())
}

#[tauri::command]
pub fn validate_workspace(path: String) -> WorkspaceValidationPayload {
    let root = Path::new(&path);
    let mut issues = Vec::new();
    let exists = root.is_dir();
    if !root.is_absolute() {
        issues.push("Workspace path must be absolute.".to_string());
    }
    if !exists {
        issues.push("Selected workspace directory does not exist.".to_string());
    }
    let (initialized, missing) = if exists {
        inspect_workspace_dirs(root)
    } else {
        (false, Vec::new())
    };
    if exists && !missing.is_empty() {
        issues.push(format!("Missing subdirectories: {}", missing.join(", ")));
    }
    WorkspaceValidationPayload {
        valid: exists && root.is_absolute(),
        path,
        exists,
        initialized,
        issues,
    }
}

#[tauri::command]
pub fn initialize_workspace(
    path: String,
    app: tauri::AppHandle,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<WorkspaceInfoPayload, String> {
    let root = PathBuf::from(&path);
    initialize_workspace_dirs(&root)?;
    set_last_workspace(path, app, state)?;
    Ok(info_from_path(&root))
}

#[tauri::command]
pub fn select_workspace(
    app: tauri::AppHandle,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<Option<WorkspaceInfoPayload>, String> {
    // When native dialog plugins are not bundled, initialize or return the managed workspace root.
    get_last_workspace(app, state)
}

/// Register an absolute media path chosen outside the workspace (external reference).
#[tauri::command]
pub fn approve_media_path(
    path: String,
    state: tauri::State<'_, WorkspaceState>,
) -> Result<(), String> {
    state.approve_path(PathBuf::from(path))
}
