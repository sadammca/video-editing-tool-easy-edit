use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};

fn temp_sibling_path(target: &Path) -> PathBuf {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let file_name = target
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let pid = std::process::id();
    target.with_file_name(format!(".{file_name}.{pid}.{nonce}.tmp"))
}

/// Write binary bytes atomically by writing to a unique sibling `.tmp` file,
/// flushing + syncing to disk, closing the handle, and renaming over `target`.
/// If writing or flushing fails, `target` remains untouched and `.tmp` is cleaned up.
pub fn write_atomic_bytes(target: &Path, bytes: &[u8]) -> Result<(), String> {
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)
            .map_err(|err| format!("Failed to create parent dir: {err}"))?;
    }
    let tmp = temp_sibling_path(target);
    let write_result = (|| -> Result<(), String> {
        let mut file = File::create(&tmp)
            .map_err(|err| format!("Failed to create temp file {}: {err}", tmp.display()))?;
        file.write_all(bytes)
            .map_err(|err| format!("Failed to write temp file {}: {err}", tmp.display()))?;
        file.flush()
            .map_err(|err| format!("Failed to flush temp file {}: {err}", tmp.display()))?;
        file.sync_all()
            .map_err(|err| format!("Failed to sync temp file {}: {err}", tmp.display()))?;
        Ok(())
    })();

    if let Err(err) = write_result {
        let _ = remove_temp_file_safe(&tmp);
        return Err(err);
    }

    if let Err(err) = fs::rename(&tmp, target) {
        let _ = remove_temp_file_safe(&tmp);
        return Err(format!(
            "Failed to atomically replace {}: {err}",
            target.display()
        ));
    }
    Ok(())
}

/// Write UTF-8 text atomically using temp-file flush, fsync, and rename.
pub fn write_atomic_text(target: &Path, contents: &str) -> Result<(), String> {
    write_atomic_bytes(target, contents.as_bytes())
}

/// Remove a tracked temporary file if it exists, ignoring NotFound.
pub fn remove_temp_file_safe(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(err) => Err(format!("Failed to clean temp file {}: {err}", path.display())),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn atomic_write_and_cleanup() {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("vs-storage-test-{nonce}"));
        let file = dir.join("project.json");
        write_atomic_text(&file, "{\"ok\":true}").expect("atomic write");
        assert_eq!(fs::read_to_string(&file).expect("read"), "{\"ok\":true}");
        write_atomic_text(&file, "{\"ok\":2}").expect("atomic overwrite");
        assert_eq!(fs::read_to_string(&file).expect("read 2"), "{\"ok\":2}");
        remove_temp_file_safe(&file).expect("remove");
        remove_temp_file_safe(&file).expect("idempotent remove");
        let _ = fs::remove_dir_all(&dir);
    }
}
