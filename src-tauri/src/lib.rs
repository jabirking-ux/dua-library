mod backup;
mod db;
mod glassloom;
mod models;
mod storage;
mod ui;
mod ui_android;
mod updater;
mod updater_android;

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

fn run_app(data_dir: PathBuf, native_options: eframe::NativeOptions) -> eframe::Result<()> {
    let _ = std::fs::create_dir_all(&data_dir);
    let _ = std::fs::create_dir_all(data_dir.join("images"));

    let db_path = data_dir.join("dua_library.db");
    let conn = Connection::open(&db_path).expect("Failed to open SQLite database");
    let _ = conn.execute_batch("PRAGMA foreign_keys = ON;");
    db::run_migrations(&conn).expect("Failed to run database migrations");

    eframe::run_native(
        "Dua Library",
        native_options,
        Box::new(move |cc| {
            egui_extras::install_image_loaders(&cc.egui_ctx);
            Ok(Box::new(ui::DuaLibraryApp::new(conn, data_dir)))
        }),
    )
}

pub fn run_desktop() -> eframe::Result<()> {
    let data_dir = resolve_data_dir();
    let mut native_options = eframe::NativeOptions {
        viewport: eframe::egui::ViewportBuilder::default()
            .with_title("ID (Islamic Duas)")
            .with_inner_size([1160.0, 780.0])
            .with_min_inner_size([860.0, 600.0]),
        ..Default::default()
    };
    if let Ok(icon) =
        eframe::icon_data::from_png_bytes(include_bytes!("../../assets/branding/app-logo.png"))
    {
        native_options.viewport = native_options.viewport.with_icon(icon);
    }
    run_app(data_dir, native_options)
}

#[cfg(target_os = "android")]
#[no_mangle]
pub fn android_main(app: winit::platform::android::activity::AndroidApp) {
    use winit::platform::android::EventLoopBuilderExtAndroid;
    let data_dir = app
        .internal_data_path()
        .unwrap_or_else(resolve_data_dir);
    let mut native_options = eframe::NativeOptions::default();
    native_options.event_loop_builder = Some(Box::new(move |builder| {
        builder.with_android_app(app);
    }));
    let _ = run_app(data_dir, native_options);
}
