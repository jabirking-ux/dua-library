#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;

const APP_EXE_BYTES: &[u8] = include_bytes!("../../src-tauri/target/release/dua-library.exe");

fn main() {
    let local_app_data = env::var("LOCALAPPDATA").unwrap_or_else(|_| ".".to_string());
    let install_dir = PathBuf::from(&local_app_data).join("Dua Library");
    let _ = fs::create_dir_all(&install_dir);

    let exe_path = install_dir.join("dua-library.exe");
    if let Err(e) = fs::write(&exe_path, APP_EXE_BYTES) {
        eprintln!("Failed to install dua-library.exe: {e}");
        std::process::exit(1);
    }

    // Create Start Menu & Desktop shortcuts
    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let ps_script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s1 = $ws.CreateShortcut(\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Dua Library.lnk\"); \
         $s1.TargetPath = '{exe_str}'; $s1.Save(); \
         $s2 = $ws.CreateShortcut(\"$env:USERPROFILE\\Desktop\\Dua Library.lnk\"); \
         $s2.TargetPath = '{exe_str}'; $s2.Save();"
    );
    let _ = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script])
        .output();

    // Launch immediately
    let _ = Command::new(&exe_path).spawn();
}
