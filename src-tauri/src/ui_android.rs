#[cfg(target_os = "android")]
use std::path::{Path, PathBuf};

/// On Android, `rfd` file dialogs are unavailable, so we scan `data_dir/import_images`
/// for user-placed image files.
#[cfg(target_os = "android")]
pub fn pick_import_images(data_dir: &Path) -> Option<Vec<PathBuf>> {
    let import_dir = data_dir.join("import_images");
    let _ = std::fs::create_dir_all(&import_dir);
    let mut found = Vec::new();
    if let Ok(entries) = std::fs::read_dir(&import_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_file() {
                let ext = p
                    .extension()
                    .and_then(|e| e.to_str())
                    .map(|e| e.to_lowercase())
                    .unwrap_or_default();
                if matches!(ext.as_str(), "png" | "jpg" | "jpeg" | "webp" | "bmp" | "gif") {
                    found.push(p);
                }
            }
        }
    }
    if found.is_empty() {
        None
    } else {
        Some(found)
    }
}
