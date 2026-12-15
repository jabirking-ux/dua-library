use std::fs;
use std::path::{Path, PathBuf};

use chrono::Utc;
use image::GenericImageView;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::models::{DuaImage, DuaSectionType};

const SUPPORTED_EXTS: &[&str] = &["jpg", "jpeg", "png", "webp", "heic", "heif"];

#[allow(dead_code)]
pub fn import_image_bytes(
    app_data_dir: &Path,
    bytes: &[u8],
    ext: &str,
    dua_id: &str,
    section: DuaSectionType,
    display_order: i64,
) -> Result<DuaImage, String> {
    let ext = ext.to_lowercase();
    if !SUPPORTED_EXTS.contains(&ext.as_str()) {
        return Err(format!("Unsupported image format: .{ext}"));
    }

    let file_size_bytes = bytes.len() as i64;
    let checksum_sha256 = hex::encode(Sha256::digest(bytes));

    let id = format!("img_{}", Uuid::new_v4());
    let originals_dir = app_data_dir
        .join("dua_images")
        .join("originals")
        .join(dua_id)
        .join(section.as_str());
    fs::create_dir_all(&originals_dir).map_err(|e| e.to_string())?;

    let original_path = originals_dir.join(format!("{id}.{ext}"));
    fs::write(&original_path, bytes).map_err(|e| e.to_string())?;

    let (width, height, thumbnail_uri) = match image::load_from_memory(bytes) {
        Ok(img) => {
            let (w, h) = img.dimensions();
            let thumbs_dir = app_data_dir
                .join("dua_images")
                .join("thumbnails")
                .join(dua_id)
                .join(section.as_str());
            let _ = fs::create_dir_all(&thumbs_dir);
            let thumb_path = thumbs_dir.join(format!("{id}.jpg"));
            let thumb = img.thumbnail(400, 400);
            let thumb_uri = if thumb.save(&thumb_path).is_ok() {
                Some(thumb_path.to_string_lossy().to_string())
            } else {
                None
            };
            (Some(w as i64), Some(h as i64), thumb_uri)
        }
        Err(_) => (None, None, None),
    };

    let mime_type = match ext.as_str() {
        "png" => "image/png",
        "webp" => "image/webp",
        "heic" | "heif" => "image/heic",
        _ => "image/jpeg",
    }
    .to_string();

    Ok(DuaImage {
        id,
        dua_id: dua_id.to_string(),
        section,
        original_uri: original_path.to_string_lossy().to_string(),
        thumbnail_uri,
        display_order,
        mime_type,
        file_size_bytes,
        width,
        height,
        checksum_sha256,
        created_at: Utc::now().to_rfc3339(),
    })
}

pub fn to_egui_file_uri(path: &str) -> String {
    let trimmed = path.trim().trim_matches(|c| c == '"' || c == '\'');
    let normalized = trimmed.replace('\\', "/");
    if normalized.starts_with("file://") {
        normalized
    } else {
        format!("file:///{}", normalized.trim_start_matches('/'))
    }
}

pub fn import_image_file(
    app_data_dir: &Path,
    source_path: &str,
    dua_id: &str,
    section: DuaSectionType,
    display_order: i64,
) -> Result<DuaImage, String> {
    let cleaned = source_path.trim().trim_matches(|c| c == '"' || c == '\'');
    let raw_src = PathBuf::from(cleaned);
    let src = if raw_src.exists() {
        raw_src
    } else if let Ok(canon) = fs::canonicalize(&raw_src) {
        canon
    } else {
        return Err(format!("Source image not found: {cleaned}"));
    };

    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .unwrap_or_default();

    if !SUPPORTED_EXTS.contains(&ext.as_str()) {
        return Err(format!("Unsupported image format: .{ext}"));
    }

    let bytes = fs::read(src).map_err(|e| format!("Failed to read image: {e}"))?;
    let file_size_bytes = bytes.len() as i64;
    let checksum_sha256 = hex::encode(Sha256::digest(&bytes));

    let id = format!("img_{}", Uuid::new_v4());
    let originals_dir = app_data_dir
        .join("dua_images")
        .join("originals")
        .join(dua_id)
        .join(section.as_str());
    fs::create_dir_all(&originals_dir).map_err(|e| e.to_string())?;

    let original_path = originals_dir.join(format!("{id}.{ext}"));
    fs::write(&original_path, &bytes).map_err(|e| e.to_string())?;

    let (width, height, thumbnail_uri) = match image::load_from_memory(&bytes) {
        Ok(img) => {
            let (w, h) = img.dimensions();
            let thumbs_dir = app_data_dir
                .join("dua_images")
                .join("thumbnails")
                .join(dua_id)
                .join(section.as_str());
            let _ = fs::create_dir_all(&thumbs_dir);
            let thumb_path = thumbs_dir.join(format!("{id}.jpg"));
            let thumb = img.thumbnail(400, 400);
            let thumb_uri = if thumb.save(&thumb_path).is_ok() {
                Some(thumb_path.to_string_lossy().to_string())
            } else {
                None
            };
            (Some(w as i64), Some(h as i64), thumb_uri)
        }
        Err(_) => (None, None, None),
    };

    let mime_type = match ext.as_str() {
        "png" => "image/png",
        "webp" => "image/webp",
        "heic" | "heif" => "image/heic",
        _ => "image/jpeg",
    }
    .to_string();

    Ok(DuaImage {
        id,
        dua_id: dua_id.to_string(),
        section,
        original_uri: original_path.to_string_lossy().to_string(),
        thumbnail_uri,
        display_order,
        mime_type,
        file_size_bytes,
        width,
        height,
        checksum_sha256,
        created_at: Utc::now().to_rfc3339(),
    })
}

pub fn delete_image_files(original_uri: &str, thumbnail_uri: Option<&str>) {
    let _ = fs::remove_file(PathBuf::from(original_uri));
    if let Some(thumb) = thumbnail_uri {
        let _ = fs::remove_file(PathBuf::from(thumb));
    }
}

pub fn cleanup_orphaned_images(
    app_data_dir: &Path,
    referenced_uris: &[String],
) -> Result<usize, String> {
    let referenced: std::collections::HashSet<&str> =
        referenced_uris.iter().map(|s| s.as_str()).collect();
    let mut removed = 0usize;
    let originals_root = app_data_dir.join("dua_images").join("originals");
    if originals_root.exists() {
        for entry in walk_files(&originals_root) {
            let path_str = entry.to_string_lossy().to_string();
            if !referenced.contains(path_str.as_str()) && fs::remove_file(&entry).is_ok() {
                removed += 1;
            }
        }
    }
    Ok(removed)
}

fn walk_files(dir: &Path) -> Vec<PathBuf> {
    let mut files = Vec::new();
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                files.extend(walk_files(&path));
            } else {
                files.push(path);
            }
        }
    }
    files
}

pub fn cache_image_as_webp(
    app_data_dir: &Path,
    source_path: &str,
    image_id: &str,
) -> Result<PathBuf, String> {
    let img = image::open(source_path).map_err(|e| e.to_string())?;
    let cache_dir = app_data_dir.join("dua_images").join("cache_webp");
    fs::create_dir_all(&cache_dir).map_err(|e| e.to_string())?;
    let cache_path = cache_dir.join(format!("{image_id}.webp"));
    img.save_with_format(&cache_path, image::ImageFormat::WebP)
        .map_err(|e| e.to_string())?;
    Ok(cache_path)
}
