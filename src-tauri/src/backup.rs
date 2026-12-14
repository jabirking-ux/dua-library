use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;

use chrono::Utc;
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

use crate::db::{get_dua_by_id, list_categories, list_duas, list_tags, save_dua};
use crate::models::{BackupPreview, BackupResult, Category, Dua, DuaFilter, Tag};

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupManifest {
    format_version: i64,
    created_at: String,
    categories: Vec<Category>,
    tags: Vec<Tag>,
    duas: Vec<Dua>,
}

pub fn export_library_zip(conn: &Connection, dest_zip_path: &str) -> Result<BackupResult, String> {
    let categories = list_categories(conn)?;
    let tags = list_tags(conn)?;
    let duas = list_duas(
        conn,
        &DuaFilter {
            limit: Some(100_000),
            offset: Some(0),
            ..Default::default()
        },
    )?;

    let manifest = BackupManifest {
        format_version: 1,
        created_at: Utc::now().to_rfc3339(),
        categories,
        tags,
        duas: duas.clone(),
    };

    let file = File::create(dest_zip_path).map_err(|e| format!("Failed to create ZIP: {e}"))?;
    let mut zip = ZipWriter::new(file);
    let options = SimpleFileOptions::default();

    let manifest_json = serde_json::to_string_pretty(&manifest).map_err(|e| e.to_string())?;
    zip.start_file("manifest.json", options)
        .map_err(|e| e.to_string())?;
    zip.write_all(manifest_json.as_bytes())
        .map_err(|e| e.to_string())?;

    let mut images_processed = 0usize;
    for dua in &duas {
        let all_imgs = dua
            .dua_section
            .images
            .iter()
            .chain(dua.meaning_section.images.iter())
            .chain(dua.benefits_section.images.iter());
        for img in all_imgs {
            let src = Path::new(&img.original_uri);
            if src.exists() {
                if let Ok(bytes) = fs::read(src) {
                    let ext = src
                        .extension()
                        .and_then(|e| e.to_str())
                        .unwrap_or("jpg");
                    let entry_name = format!("images/{}.{ext}", img.id);
                    zip.start_file(&entry_name, options)
                        .map_err(|e| e.to_string())?;
                    zip.write_all(&bytes).map_err(|e| e.to_string())?;
                    images_processed += 1;
                }
            }
        }
    }

    zip.finish().map_err(|e| e.to_string())?;

    Ok(BackupResult {
        success: true,
        message: format!(
            "Exported {} Duas and {} images.",
            duas.len(),
            images_processed
        ),
        archive_path: Some(dest_zip_path.to_string()),
        duas_processed: duas.len(),
        images_processed,
        duas_skipped: 0,
    })
}

pub fn inspect_backup_zip(conn: &Connection, zip_path: &str) -> Result<BackupPreview, String> {
    let file = File::open(zip_path).map_err(|e| format!("Cannot open ZIP: {e}"))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("Invalid ZIP archive: {e}"))?;

    let mut manifest_file = archive
        .by_name("manifest.json")
        .map_err(|_| "Backup archive is missing manifest.json".to_string())?;
    let mut json_str = String::new();
    manifest_file
        .read_to_string(&mut json_str)
        .map_err(|e| e.to_string())?;

    let manifest: BackupManifest =
        serde_json::from_str(&json_str).map_err(|e| format!("Invalid manifest.json: {e}"))?;

    let mut duplicate_dua_count = 0usize;
    let mut image_count = 0usize;
    for dua in &manifest.duas {
        if get_dua_by_id(conn, &dua.id)?.is_some() {
            duplicate_dua_count += 1;
        }
        image_count += dua.dua_section.images.len()
            + dua.meaning_section.images.len()
            + dua.benefits_section.images.len();
    }

    let is_compatible = manifest.format_version == 1;
    Ok(BackupPreview {
        format_version: manifest.format_version,
        created_at: manifest.created_at,
        dua_count: manifest.duas.len(),
        category_count: manifest.categories.len(),
        tag_count: manifest.tags.len(),
        image_count,
        duplicate_dua_count,
        is_compatible,
        incompatibility_reason: if is_compatible {
            None
        } else {
            Some(format!(
                "Unsupported backup format version: {}",
                manifest.format_version
            ))
        },
    })
}

pub fn restore_backup_zip(
    conn: &mut Connection,
    zip_path: &str,
    mode: &str,
) -> Result<BackupResult, String> {
    let file = File::open(zip_path).map_err(|e| format!("Cannot open ZIP: {e}"))?;
    let mut archive = ZipArchive::new(file).map_err(|e| format!("Invalid ZIP archive: {e}"))?;

    let mut manifest_file = archive
        .by_name("manifest.json")
        .map_err(|_| "Backup archive is missing manifest.json".to_string())?;
    let mut json_str = String::new();
    manifest_file
        .read_to_string(&mut json_str)
        .map_err(|e| e.to_string())?;

    let manifest: BackupManifest =
        serde_json::from_str(&json_str).map_err(|e| format!("Invalid manifest.json: {e}"))?;

    if manifest.format_version != 1 {
        return Err(format!(
            "Unsupported backup format version: {}",
            manifest.format_version
        ));
    }

    if mode == "replace" {
        conn.execute_batch(
            "DELETE FROM dua_images; DELETE FROM dua_tags; DELETE FROM duas; DELETE FROM tags; DELETE FROM categories;",
        )
        .map_err(|e| e.to_string())?;
    }

    let mut existing_ids: HashSet<String> = HashSet::new();
    if mode == "merge" {
        for dua in &manifest.duas {
            if get_dua_by_id(conn, &dua.id)?.is_some() {
                existing_ids.insert(dua.id.clone());
            }
        }
    }

    let mut duas_processed = 0usize;
    let mut duas_skipped = 0usize;
    for dua in &manifest.duas {
        if mode == "merge" && existing_ids.contains(&dua.id) {
            duas_skipped += 1;
            continue;
        }
        save_dua(conn, dua)?;
        duas_processed += 1;
    }

    Ok(BackupResult {
        success: true,
        message: format!(
            "Restored {duas_processed} Duas ({duas_skipped} skipped)."
        ),
        archive_path: Some(zip_path.to_string()),
        duas_processed,
        images_processed: 0,
        duas_skipped,
    })
}
