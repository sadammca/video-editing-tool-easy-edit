use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Instant;

use crate::commands::workspace::WorkspaceState;
use crate::security::{
    ensure_export_destination, ensure_path_allowed, ensure_protocol_whitelist,
    validate_ffmpeg_args_scoped,
};
use crate::storage::remove_temp_file_safe;
use crate::workspace::temporary_render_path;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportCapabilities {
    pub available: bool,
    pub ffmpeg_installed: bool,
    pub ffprobe_installed: bool,
    pub supported_formats: Vec<String>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportProgress {
    pub job_id: String,
    pub stage: String,
    pub percent: Option<f64>,
    pub eta_seconds: Option<u64>,
    pub output_filename: Option<String>,
    pub output_path: Option<String>,
    pub completed: bool,
    pub failed: bool,
    pub error: Option<String>,
    pub message: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JobHandle {
    pub job_id: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportRequest {
    pub project_id: String,
    pub format: String,
    pub destination: Option<String>,
    pub workspace_root: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RenderPlanPayload {
    pub duration_ms: u64,
    pub format: String,
    pub output_path: String,
    pub ffmpeg_args: Vec<String>,
}

struct ActiveJob {
    progress: ExportProgress,
    cancelled: Arc<AtomicBool>,
    child: Arc<Mutex<Option<Child>>>,
    temp_path: Option<PathBuf>,
}

#[derive(Default)]
pub struct ExportManager {
    jobs: Mutex<HashMap<String, ActiveJob>>,
    counter: Mutex<u64>,
}

impl ExportManager {
    fn next_job_id(&self) -> String {
        let mut guard = self.counter.lock().expect("counter lock");
        *guard += 1;
        format!("export-{}", *guard)
    }
}

/// Minimum FFmpeg release accepted for desktop export (S-9 / B-4 PATH policy).
/// 4.4+ is widely packaged and supports the libx264 / filter graph used by render plans.
pub const MIN_FFMPEG_MAJOR: u32 = 4;
pub const MIN_FFMPEG_MINOR: u32 = 4;

fn binary_available(name: &str) -> bool {
    Command::new(name)
        .arg("-version")
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

/// Read `ffmpeg -version` / `ffprobe -version` first line for diagnostics (S-9).
fn binary_version_line(name: &str) -> Option<String> {
    let output = Command::new(name)
        .arg("-version")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    text.lines().next().map(|line| line.trim().to_string())
}

/// Parse major.minor from lines like `ffmpeg version 6.1.1` or `ffmpeg version n5.1.2-...`.
pub fn parse_ffmpeg_version(line: &str) -> Option<(u32, u32)> {
    let after = line
        .split_whitespace()
        .skip_while(|token| *token != "version")
        .nth(1)?;
    let cleaned = after.trim_start_matches('n');
    let mut parts = cleaned.split(|c: char| !c.is_ascii_digit());
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().and_then(|p| p.parse().ok()).unwrap_or(0);
    Some((major, minor))
}

pub fn ffmpeg_meets_minimum(line: &str) -> bool {
    match parse_ffmpeg_version(line) {
        Some((major, minor)) => {
            major > MIN_FFMPEG_MAJOR
                || (major == MIN_FFMPEG_MAJOR && minor >= MIN_FFMPEG_MINOR)
        }
        None => false,
    }
}

fn ffmpeg_encoder_list() -> String {
    Command::new("ffmpeg")
        .args(["-hide_banner", "-encoders"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map(|out| String::from_utf8_lossy(&out.stdout).into_owned())
        .unwrap_or_default()
}

/// True when ffprobe reports at least one audio stream for the file (F-14).
#[tauri::command]
pub fn probe_has_audio_stream(path: String, state: tauri::State<'_, WorkspaceState>) -> Result<bool, String> {
    let root = state.current_root_opt()?;
    let approved = state.approved_paths_snapshot()?;
    let target = ensure_path_allowed(&path, root.as_deref(), &approved)?;
    if !binary_available("ffprobe") {
        return Err("ffprobe was not found on PATH.".to_string());
    }
    let output = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-select_streams",
            "a",
            "-show_entries",
            "stream=index",
            "-of",
            "csv=p=0",
            target.to_string_lossy().as_ref(),
        ])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .output()
        .map_err(|err| format!("Failed to run ffprobe: {err}"))?;
    if !output.status.success() {
        return Ok(false);
    }
    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(stdout.lines().any(|line| !line.trim().is_empty()))
}

pub fn parse_progress_line(line: &str, duration_ms: u64) -> Option<f64> {
    let trimmed = line.trim();
    if let Some(raw_us) = trimmed.strip_prefix("out_time_us=") {
        if let Ok(us) = raw_us.parse::<u64>() {
            if duration_ms == 0 {
                return None;
            }
            let current_ms = us as f64 / 1000.0;
            let pct = (current_ms / duration_ms as f64) * 100.0;
            return Some(pct.clamp(0.0, 99.5));
        }
    }
    None
}

pub fn compute_eta_seconds(started: Instant, percent: f64) -> Option<u64> {
    if percent <= 1.0 || percent >= 100.0 {
        return None;
    }
    let elapsed = started.elapsed().as_secs_f64();
    let remaining = (elapsed * (100.0 - percent)) / percent;
    if remaining.is_finite() && remaining >= 0.0 {
        Some(remaining.round() as u64)
    } else {
        None
    }
}

#[tauri::command]
pub fn export_capabilities() -> ExportCapabilities {
    let ffmpeg_installed = binary_available("ffmpeg");
    let ffprobe_installed = binary_available("ffprobe");
    let version = binary_version_line("ffmpeg");
    if !ffmpeg_installed {
        return ExportCapabilities {
            available: false,
            ffmpeg_installed,
            ffprobe_installed,
            supported_formats: vec![],
            reason: Some(format!(
                "FFmpeg was not found on PATH. Install FFmpeg {MIN_FFMPEG_MAJOR}.{MIN_FFMPEG_MINOR}+ with libx264 (Homebrew: brew install ffmpeg)."
            )),
        };
    }

    let version_line = version.unwrap_or_default();
    if !ffmpeg_meets_minimum(&version_line) {
        return ExportCapabilities {
            available: false,
            ffmpeg_installed: true,
            ffprobe_installed,
            supported_formats: vec![],
            reason: Some(format!(
                "FFmpeg on PATH is too old or unreadable (need {MIN_FFMPEG_MAJOR}.{MIN_FFMPEG_MINOR}+). Detected: {version_line}"
            )),
        };
    }

    let encoders = ffmpeg_encoder_list();
    if !encoders.contains("libx264") {
        return ExportCapabilities {
            available: false,
            ffmpeg_installed: true,
            ffprobe_installed,
            supported_formats: vec![],
            reason: Some(format!(
                "FFmpeg on PATH lacks the libx264 encoder required for MP4/MOV export. Detected: {version_line}"
            )),
        };
    }

    let mut formats = vec!["mp4".into(), "mov".into()];
    // Offer WebM only when a VP9 encoder is present; browser wasm cannot use it.
    if encoders.contains("libvpx-vp9") {
        formats.push("webm".into());
    }

    ExportCapabilities {
        available: true,
        ffmpeg_installed: true,
        ffprobe_installed,
        supported_formats: formats,
        reason: Some(format!(
            "Uses the FFmpeg executable on PATH (not bundled; minimum {MIN_FFMPEG_MAJOR}.{MIN_FFMPEG_MINOR}+ with libx264). Detected: {version_line}"
        )),
    }
}

#[tauri::command]
pub fn pick_export_destination(
    _default_filename: String,
    _format: String,
) -> Result<Option<String>, String> {
    // Uses workspace Exports/<filename> unless a native file-save dialog plugin
    // is configured in capabilities.
    Ok(None)
}

#[tauri::command]
pub fn start_export(
    state: tauri::State<'_, Arc<ExportManager>>,
    workspace: tauri::State<'_, WorkspaceState>,
    request: ExportRequest,
    render_plan: Option<RenderPlanPayload>,
) -> Result<JobHandle, String> {
    let caps = export_capabilities();
    if !caps.available {
        return Err(caps
            .reason
            .unwrap_or_else(|| "FFmpeg is unavailable.".to_string()));
    }

    let plan = render_plan.ok_or_else(|| "A compiled render plan is required.".to_string())?;

    let workspace_root = match request.workspace_root.as_deref() {
        Some(ws) => {
            let path = PathBuf::from(ws);
            if !path.is_absolute() {
                return Err("workspace_root must be an absolute path.".to_string());
            }
            // Align managed root with the export request (must already match or be settable).
            let current = workspace.current_root_opt()?;
            if let Some(existing) = current {
                if crate::security::normalize_path(&existing) != crate::security::normalize_path(&path)
                {
                    return Err(
                        "Export workspace_root does not match the active desktop workspace."
                            .to_string(),
                    );
                }
            } else {
                workspace.set_root(path.clone())?;
            }
            path
        }
        None => workspace.current_root()?,
    };
    let approved = workspace.approved_paths_snapshot()?;

    let job_id = state.next_job_id();
    let requested_output = PathBuf::from(
        request
            .destination
            .unwrap_or_else(|| plan.output_path.clone()),
    );
    let final_output = ensure_export_destination(&requested_output, &workspace_root)?;
    if let Some(parent) = final_output.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to prepare output folder: {err}"))?;
    }

    let temp_dir = workspace_root.join("Temporary");
    fs::create_dir_all(&temp_dir)
        .map_err(|err| format!("Failed to create Temporary dir: {err}"))?;
    let temp_output = temporary_render_path(&workspace_root, &job_id, &plan.format);

    let mut args = plan.ffmpeg_args.clone();
    ensure_protocol_whitelist(&mut args);
    if let Some(last) = args.last_mut() {
        *last = temp_output.to_string_lossy().to_string();
    }
    validate_ffmpeg_args_scoped(&args, Some(&workspace_root), &approved)?;

    let output_filename = final_output
        .file_name()
        .map(|n| n.to_string_lossy().to_string());
    let output_path_str = Some(final_output.to_string_lossy().to_string());

    let cancelled = Arc::new(AtomicBool::new(false));
    let child_handle: Arc<Mutex<Option<Child>>> = Arc::new(Mutex::new(None));

    {
        let mut jobs = state.jobs.lock().expect("jobs lock");
        jobs.insert(
            job_id.clone(),
            ActiveJob {
                progress: ExportProgress {
                    job_id: job_id.clone(),
                    stage: "Preparing FFmpeg".to_string(),
                    percent: Some(0.0),
                    eta_seconds: None,
                    output_filename: output_filename.clone(),
                    output_path: output_path_str.clone(),
                    completed: false,
                    failed: false,
                    error: None,
                    message: Some(format!("Rendering project {}", request.project_id)),
                },
                cancelled: Arc::clone(&cancelled),
                child: Arc::clone(&child_handle),
                temp_path: Some(temp_output.clone()),
            },
        );
    }

    let manager = Arc::clone(state.inner());
    let job_id_bg = job_id.clone();
    let duration_ms = plan.duration_ms;

    thread::spawn(move || {
        let started = Instant::now();

        // Cancel can arrive before the worker thread gets to spawn FFmpeg.
        if cancelled.load(Ordering::SeqCst) {
            let _ = remove_temp_file_safe(&temp_output);
            let mut jobs = manager.jobs.lock().expect("jobs lock");
            if let Some(job) = jobs.get_mut(&job_id_bg) {
                job.progress.stage = "Cancelled".into();
                job.progress.failed = true;
                job.progress.error = Some("Export cancelled by user.".into());
            }
            return;
        }

        let spawned = Command::new("ffmpeg")
            .args(&args)
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn();

        let mut child = match spawned {
            Ok(c) => c,
            Err(err) => {
                let _ = remove_temp_file_safe(&temp_output);
                let mut jobs = manager.jobs.lock().expect("jobs lock");
                if let Some(job) = jobs.get_mut(&job_id_bg) {
                    job.progress.stage = "Failed".into();
                    job.progress.failed = true;
                    job.progress.error = Some(format!("Could not launch FFmpeg: {err}"));
                }
                return;
            }
        };

        let stdout = child.stdout.take();

        // stderr is piped, so it MUST be drained: an unread pipe fills (~64 KB) and
        // blocks FFmpeg indefinitely. Keep only the last lines for error reporting.
        let stderr_tail: Arc<Mutex<Vec<String>>> = Arc::new(Mutex::new(Vec::new()));
        let stderr_thread = child.stderr.take().map(|pipe| {
            let tail = Arc::clone(&stderr_tail);
            thread::spawn(move || {
                let mut reader = BufReader::new(pipe);
                let mut buf = Vec::new();
                loop {
                    buf.clear();
                    match reader.read_until(b'\n', &mut buf) {
                        Ok(0) | Err(_) => break,
                        Ok(_) => {
                            let line = String::from_utf8_lossy(&buf).trim_end().to_string();
                            let mut lock = tail.lock().expect("stderr tail lock");
                            lock.push(line);
                            if lock.len() > 20 {
                                lock.remove(0);
                            }
                        }
                    }
                }
            })
        });

        {
            let mut lock = child_handle.lock().expect("child lock");
            *lock = Some(child);
            // Cancel may have landed between spawn and registration; kill now so the
            // stdout loop below ends instead of rendering to completion.
            if cancelled.load(Ordering::SeqCst) {
                if let Some(running) = lock.as_mut() {
                    let _ = running.kill();
                }
            }
        }

        if let Some(out) = stdout {
            let reader = BufReader::new(out);
            for line in reader.lines().map_while(Result::ok) {
                if cancelled.load(Ordering::SeqCst) {
                    break;
                }
                if let Some(pct) = parse_progress_line(&line, duration_ms) {
                    let eta = compute_eta_seconds(started, pct);
                    let mut jobs = manager.jobs.lock().expect("jobs lock");
                    if let Some(job) = jobs.get_mut(&job_id_bg) {
                        job.progress.stage = "Rendering video".into();
                        job.progress.percent = Some(pct);
                        job.progress.eta_seconds = eta;
                    }
                }
            }
        }

        let status = {
            let mut lock = child_handle.lock().expect("child lock");
            lock.as_mut().map(|c| c.wait())
        };
        if let Some(handle) = stderr_thread {
            let _ = handle.join();
        }

        if cancelled.load(Ordering::SeqCst) {
            let _ = remove_temp_file_safe(&temp_output);
            let mut jobs = manager.jobs.lock().expect("jobs lock");
            if let Some(job) = jobs.get_mut(&job_id_bg) {
                job.progress.stage = "Cancelled".into();
                job.progress.failed = true;
                job.progress.error = Some("Export cancelled by user.".into());
            }
            return;
        }

        match status {
            Some(Ok(exit)) if exit.success() => {
                if let Err(err) = fs::rename(&temp_output, &final_output) {
                    let _ = remove_temp_file_safe(&temp_output);
                    let mut jobs = manager.jobs.lock().expect("jobs lock");
                    if let Some(job) = jobs.get_mut(&job_id_bg) {
                        job.progress.stage = "Failed".into();
                        job.progress.failed = true;
                        job.progress.error = Some(format!("Failed to save output: {err}"));
                    }
                } else {
                    let mut jobs = manager.jobs.lock().expect("jobs lock");
                    if let Some(job) = jobs.get_mut(&job_id_bg) {
                        job.progress.stage = "Completed".into();
                        job.progress.percent = Some(100.0);
                        job.progress.eta_seconds = Some(0);
                        job.progress.completed = true;
                    }
                }
            }
            _ => {
                let _ = remove_temp_file_safe(&temp_output);
                let mut jobs = manager.jobs.lock().expect("jobs lock");
                if let Some(job) = jobs.get_mut(&job_id_bg) {
                    job.progress.stage = "Failed".into();
                    job.progress.failed = true;
                    let tail = stderr_tail.lock().expect("stderr tail lock");
                    let detail = tail
                        .iter()
                        .rev()
                        .take(6)
                        .rev()
                        .cloned()
                        .collect::<Vec<_>>()
                        .join("\n");
                    job.progress.error = Some(if detail.is_empty() {
                        "FFmpeg exited with an error.".to_string()
                    } else {
                        format!("FFmpeg exited with an error:\n{detail}")
                    });
                }
            }
        }
    });

    Ok(JobHandle { job_id })
}

#[tauri::command]
pub fn get_export_progress(
    state: tauri::State<'_, Arc<ExportManager>>,
    job_id: String,
) -> Option<ExportProgress> {
    let jobs = state.jobs.lock().expect("jobs lock");
    jobs.get(&job_id).map(|job| job.progress.clone())
}

#[tauri::command]
pub fn cancel_export(
    state: tauri::State<'_, Arc<ExportManager>>,
    job_id: String,
) -> Result<(), String> {
    let (cancelled, child_arc, temp_path) = {
        let jobs = state.jobs.lock().expect("jobs lock");
        let Some(job) = jobs.get(&job_id) else {
            return Ok(());
        };
        (
            Arc::clone(&job.cancelled),
            Arc::clone(&job.child),
            job.temp_path.clone(),
        )
    };
    cancelled.store(true, Ordering::SeqCst);
    if let Some(mut child) = child_arc.lock().expect("child lock").take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    if let Some(path) = temp_path {
        let _ = remove_temp_file_safe(&path);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ffmpeg_out_time_us() {
        assert_eq!(parse_progress_line("out_time_us=2000000", 4000), Some(50.0));
        assert_eq!(parse_progress_line("frame=12", 4000), None);
        assert_eq!(parse_progress_line("out_time_us=5000000", 4000), Some(99.5));
    }

    #[test]
    fn parses_and_checks_ffmpeg_version() {
        assert_eq!(
            parse_ffmpeg_version("ffmpeg version 6.1.1 Copyright (c) 2000-2023"),
            Some((6, 1))
        );
        assert_eq!(
            parse_ffmpeg_version("ffmpeg version n5.1.2-3ubuntu1"),
            Some((5, 1))
        );
        assert_eq!(
            parse_ffmpeg_version("ffmpeg version 4.4 Copyright (c) 2000-2021"),
            Some((4, 4))
        );
        assert!(ffmpeg_meets_minimum(
            "ffmpeg version 4.4 Copyright (c) 2000-2021 the FFmpeg developers"
        ));
        assert!(ffmpeg_meets_minimum(
            "ffmpeg version 9.1 Copyright (c) 2000-2026 the FFmpeg developers"
        ));
        assert!(!ffmpeg_meets_minimum(
            "ffmpeg version 4.3.2 Copyright (c) 2000-2021 the FFmpeg developers"
        ));
        assert!(!ffmpeg_meets_minimum("not a version line"));
    }

    #[test]
    fn export_capabilities_accepts_path_ffmpeg_on_this_machine() {
        let caps = export_capabilities();
        assert!(
            caps.ffmpeg_installed,
            "expected ffmpeg on PATH during sale-readiness verification"
        );
        assert!(
            caps.available,
            "expected export available with FFmpeg 4.4+ and libx264: {:?}",
            caps.reason
        );
        assert!(caps.supported_formats.contains(&"mp4".to_string()));
        assert!(caps.supported_formats.contains(&"mov".to_string()));
        let reason = caps.reason.unwrap_or_default();
        assert!(
            reason.contains("PATH") && reason.contains("Detected:"),
            "reason should document PATH policy and detected version: {reason}"
        );
    }

    #[test]
    fn validates_watermark_ffmpeg_args() {
        let args = vec![
            "-y".to_string(),
            "-i".to_string(),
            "video.mp4".to_string(),
            "-loop".to_string(),
            "1".to_string(),
            "-i".to_string(),
            "logo.png".to_string(),
            "-filter_complex".to_string(),
            "[1:v]format=rgba,scale=240:-1[wm];[0:v][wm]overlay=10:10:enable='between(t,0,5)'[out]".to_string(),
            "out.mp4".to_string(),
        ];
        assert!(validate_ffmpeg_args_scoped(&args, None, &[]).is_ok());
    }

    #[test]
    fn validates_trimmed_video_ffmpeg_args() {
        let args = vec![
            "-y".to_string(),
            "-i".to_string(),
            "source.mp4".to_string(),
            "-filter_complex".to_string(),
            "[0:v]trim=start=1.000:end=4.500,setpts=(PTS-STARTPTS)/1.0000+0.000/TB[v0]".to_string(),
            "-map".to_string(),
            "[v0]".to_string(),
            "trimmed.mp4".to_string(),
        ];
        assert!(validate_ffmpeg_args_scoped(&args, None, &[]).is_ok());
    }
}
