#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ui;

use std::env;
use std::fs;
use std::io::{BufWriter, Write};
use std::path::PathBuf;
use std::process::Command;

const APP_EXE_BYTES: &[u8] = include_bytes!("../../src-tauri/target/release/dua-library.exe");
const APP_ICON_BYTES: &[u8] = include_bytes!("../../src-tauri/icons/icon.ico");

pub fn install_app(install_dir: &PathBuf, create_desktop: bool) -> Result<PathBuf, String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x08000000;

    fs::create_dir_all(install_dir).map_err(|e| format!("Failed to create folder: {e}"))?;

    let exe_path = install_dir.join("dua-library.exe");
    {
        let file = match fs::File::create(&exe_path) {
            Ok(f) => f,
            Err(_) => {
                let _ = Command::new("taskkill")
                    .args(["/F", "/IM", "dua-library.exe"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .output();
                fs::File::create(&exe_path)
                    .map_err(|e| format!("Failed to create executable: {e}"))?
            }
        };
        let mut writer = BufWriter::with_capacity(512 * 1024, file);
        writer
            .write_all(APP_EXE_BYTES)
            .map_err(|e| format!("Failed to write executable: {e}"))?;
        writer
            .flush()
            .map_err(|e| format!("Failed to flush executable: {e}"))?;
    }

    let icon_path = install_dir.join("icon.ico");
    let _ = fs::write(&icon_path, APP_ICON_BYTES);

    let exe_str = exe_path.to_string_lossy().replace('\'', "''");
    let icon_str = icon_path.to_string_lossy().replace('\'', "''");
    let desktop_cmd = if create_desktop {
        format!(
            "$s2 = $ws.CreateShortcut(\"$env:USERPROFILE\\Desktop\\ID (Islamic Duas).lnk\"); \
             $s2.TargetPath = '{exe_str}'; $s2.IconLocation = '{icon_str}'; $s2.Save();"
        )
    } else {
        String::new()
    };

    let ps_script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $s1 = $ws.CreateShortcut(\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\ID (Islamic Duas).lnk\"); \
         $s1.TargetPath = '{exe_str}'; $s1.IconLocation = '{icon_str}'; $s1.Save(); \
         {desktop_cmd}"
    );
    let _ = Command::new("powershell")
        .args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &ps_script])
        .spawn();

    Ok(exe_path)
}

fn main() {
    if env::args().any(|a| a == "--silent" || a == "/S" || a == "-s") {
        let local_app_data = env::var("LOCALAPPDATA").unwrap_or_else(|_| "C:\\".to_string());
        let install_dir = PathBuf::from(&local_app_data).join("Dua Library");
        if let Ok(exe_path) = install_app(&install_dir, true) {
            let _ = Command::new(exe_path).spawn();
        }
        return;
    }

    ui::run_installer();
}
