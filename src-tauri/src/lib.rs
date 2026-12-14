mod backup;
mod db;
mod models;
mod storage;

use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::Connection;
use tauri::{Manager, State};

use models::{
    BackupPreview, BackupResult, Category, Dua, DuaFilter, DuaImage, DuaSectionType, Tag,
};

pub struct AppState {
    pub conn: Mutex<Connection>,
    pub app_data_dir: PathBuf,
}

#[tauri::command]
fn list_duas_cmd(state: State<AppState>, filter: DuaFilter) -> Result<Vec<Dua>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::list_duas(&conn, &filter)
}

#[tauri::command]
fn get_dua_by_id_cmd(state: State<AppState>, id: String) -> Result<Option<Dua>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::get_dua_by_id(&conn, &id)
}

#[tauri::command]
fn save_dua_cmd(state: State<AppState>, dua: Dua) -> Result<Dua, String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::save_dua(&mut conn, &dua)
}

#[tauri::command]
fn delete_dua_cmd(state: State<AppState>, id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::delete_dua(&conn, &id)
}

#[tauri::command]
fn toggle_favorite_cmd(state: State<AppState>, id: String) -> Result<Dua, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::toggle_favorite(&conn, &id)
}

#[tauri::command]
fn duplicate_dua_cmd(state: State<AppState>, id: String) -> Result<Dua, String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::duplicate_dua(&mut conn, &id)
}

#[tauri::command]
fn cleanup_orphaned_images_cmd(
    state: State<AppState>,
    referenced_uris: Vec<String>,
) -> Result<usize, String> {
    storage::cleanup_orphaned_images(&state.app_data_dir, &referenced_uris)
}

#[tauri::command]
fn list_categories_cmd(state: State<AppState>) -> Result<Vec<Category>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::list_categories(&conn)
}

#[tauri::command]
fn create_category_cmd(state: State<AppState>, name: String) -> Result<Category, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::create_category(&conn, &name)
}

#[tauri::command]
fn update_category_cmd(state: State<AppState>, id: String, new_name: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::update_category(&conn, &id, &new_name)
}

#[tauri::command]
fn delete_category_cmd(state: State<AppState>, id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::delete_category(&conn, &id)
}

#[tauri::command]
fn list_tags_cmd(state: State<AppState>) -> Result<Vec<Tag>, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::list_tags(&conn)
}

#[tauri::command]
fn create_tag_cmd(state: State<AppState>, name: String) -> Result<Tag, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::create_tag(&conn, &name)
}

#[tauri::command]
fn delete_tag_cmd(state: State<AppState>, id: String) -> Result<(), String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    db::delete_tag(&conn, &id)
}

#[tauri::command]
fn import_image_bytes_cmd(
    state: State<AppState>,
    bytes: Vec<u8>,
    ext: String,
    dua_id: String,
    section: DuaSectionType,
    display_order: i64,
) -> Result<DuaImage, String> {
    storage::import_image_bytes(
        &state.app_data_dir,
        &bytes,
        &ext,
        &dua_id,
        section,
        display_order,
    )
}

#[tauri::command]
fn import_image_cmd(
    state: State<AppState>,
    source_path: String,
    dua_id: String,
    section: DuaSectionType,
    display_order: i64,
) -> Result<DuaImage, String> {
    storage::import_image_file(
        &state.app_data_dir,
        &source_path,
        &dua_id,
        section,
        display_order,
    )
}

#[tauri::command]
fn delete_image_files_cmd(original_uri: String, thumbnail_uri: Option<String>) {
    storage::delete_image_files(&original_uri, thumbnail_uri.as_deref());
}

#[tauri::command]
fn export_library_zip_cmd(
    state: State<AppState>,
    dest_zip_path: String,
) -> Result<BackupResult, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    backup::export_library_zip(&conn, &dest_zip_path)
}

#[tauri::command]
fn inspect_backup_zip_cmd(
    state: State<AppState>,
    zip_path: String,
) -> Result<BackupPreview, String> {
    let conn = state.conn.lock().map_err(|e| e.to_string())?;
    backup::inspect_backup_zip(&conn, &zip_path)
}

#[tauri::command]
fn restore_backup_zip_cmd(
    state: State<AppState>,
    zip_path: String,
    mode: String,
) -> Result<BackupResult, String> {
    let mut conn = state.conn.lock().map_err(|e| e.to_string())?;
    backup::restore_backup_zip(&mut conn, &zip_path, &mode)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
            std::fs::create_dir_all(&app_data_dir)?;
            let db_path = app_data_dir.join("dua_library.db");
            let conn = Connection::open(db_path)?;
            db::run_migrations(&conn)?;
            app.manage(AppState {
                conn: Mutex::new(conn),
                app_data_dir,
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_duas_cmd,
            get_dua_by_id_cmd,
            save_dua_cmd,
            delete_dua_cmd,
            toggle_favorite_cmd,
            duplicate_dua_cmd,
            cleanup_orphaned_images_cmd,
            list_categories_cmd,
            create_category_cmd,
            update_category_cmd,
            delete_category_cmd,
            list_tags_cmd,
            create_tag_cmd,
            delete_tag_cmd,
            import_image_cmd,
            import_image_bytes_cmd,
            delete_image_files_cmd,
            export_library_zip_cmd,
            inspect_backup_zip_cmd,
            restore_backup_zip_cmd,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Dua Library");
}
