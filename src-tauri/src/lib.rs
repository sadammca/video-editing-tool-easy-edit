pub mod commands;
pub mod security;
pub mod storage;
pub mod workspace;

use std::sync::Arc;

use commands::export::{
    cancel_export, export_capabilities, get_export_progress, pick_export_destination,
    probe_has_audio_stream, start_export, ExportManager,
};
use commands::files::{
    copy_file, delete_entry, ensure_directory, file_exists, list_directory, read_binary_file,
    read_text_file, write_binary_file, write_text_file,
};
use commands::projects::{
    delete_project, list_projects, open_output_location, read_project, write_project,
};
use commands::workspace::{
    app_info, approve_media_path, clear_last_workspace, get_last_workspace, initialize_workspace,
    select_workspace, set_last_workspace, validate_workspace, WorkspaceState,
};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Arc::new(ExportManager::default()))
        .manage(WorkspaceState::default())
        .invoke_handler(tauri::generate_handler![
            app_info,
            select_workspace,
            get_last_workspace,
            set_last_workspace,
            clear_last_workspace,
            validate_workspace,
            initialize_workspace,
            approve_media_path,
            export_capabilities,
            pick_export_destination,
            probe_has_audio_stream,
            start_export,
            get_export_progress,
            cancel_export,
            file_exists,
            list_directory,
            ensure_directory,
            read_text_file,
            write_text_file,
            read_binary_file,
            write_binary_file,
            copy_file,
            delete_entry,
            list_projects,
            read_project,
            write_project,
            delete_project,
            open_output_location,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Easy Editing desktop shell");
}
