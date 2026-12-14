#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod backup;
mod db;
mod glassloom;
mod models;
mod storage;
mod ui;
mod updater;

use directories::ProjectDirs;
use rusqlite::Connection;
use std::path::PathBuf;

fn resolve_data_dir() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "dua-library", "Dua Library") {
        proj.data_dir().to_path_buf()
    } else {
        std::env::current_dir()
            .unwrap_or_else(|_| PathBuf::from("."))
            .join("dua_library_data")
    }
}

fn main() -> eframe::Result<()> {
    let data_dir = resolve_data_dir();
    let _ = std::fs::create_dir_all(&data_dir);
    let _ = std::fs::create_dir_all(data_dir.join("images"));

    let db_path = data_dir.join("dua_library.db");
    let conn = Connection::open(&db_path).expect("Failed to open SQLite database");
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    db::run_migrations(&conn).expect("Failed to run database migrations");

    let native_options = eframe::NativeOptions {
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("Dua Library")
            .with_inner_size([1160.0, 780.0])
            .with_min_inner_size([860.0, 600.0]),
        ..Default::default()
    };

    eframe::run_native(
        "Dua Library",
        native_options,
        Box::new(move |cc| {
            egui_extras::install_image_loaders(&cc.egui_ctx);
            Ok(Box::new(ui::DuaLibraryApp::new(conn, data_dir)))
        }),
    )
}
