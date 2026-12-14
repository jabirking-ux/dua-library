use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use uuid::Uuid;

use crate::models::{
    Category, Dua, DuaFilter, DuaImage, DuaImageSection, DuaMixedSection, DuaReference,
    DuaSectionType, Tag,
};

pub fn run_migrations(conn: &Connection) -> Result<(), String> {
    conn.execute_batch(
        "
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS categories (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS tags (
            id TEXT PRIMARY KEY NOT NULL,
            name TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS duas (
            id TEXT PRIMARY KEY NOT NULL,
            title TEXT NOT NULL,
            notes TEXT,
            category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
            is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
            meaning_text TEXT NOT NULL DEFAULT '',
            benefits_text TEXT NOT NULL DEFAULT '',
            ref_source TEXT,
            ref_reference TEXT,
            ref_collection TEXT,
            ref_authenticity TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS dua_tags (
            dua_id TEXT NOT NULL REFERENCES duas(id) ON DELETE CASCADE,
            tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
            PRIMARY KEY (dua_id, tag_id)
        );

        CREATE TABLE IF NOT EXISTS dua_images (
            id TEXT PRIMARY KEY NOT NULL,
            dua_id TEXT NOT NULL REFERENCES duas(id) ON DELETE CASCADE,
            section TEXT NOT NULL CHECK (section IN ('dua', 'meaning', 'benefits')),
            original_uri TEXT NOT NULL,
            thumbnail_uri TEXT,
            display_order INTEGER NOT NULL,
            mime_type TEXT NOT NULL,
            file_size_bytes INTEGER NOT NULL,
            width INTEGER,
            height INTEGER,
            checksum_sha256 TEXT NOT NULL,
            created_at TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_duas_title ON duas(title);
        CREATE INDEX IF NOT EXISTS idx_duas_favorite ON duas(is_favorite);
        CREATE INDEX IF NOT EXISTS idx_duas_updated_at ON duas(updated_at);
        CREATE INDEX IF NOT EXISTS idx_duas_created_at ON duas(created_at);
        CREATE INDEX IF NOT EXISTS idx_dua_images_dua_id ON dua_images(dua_id);
        CREATE INDEX IF NOT EXISTS idx_dua_images_section ON dua_images(section);
        ",
    )
    .map_err(|e| format!("Migration failed: {e}"))
}

pub fn list_categories(conn: &Connection) -> Result<Vec<Category>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, created_at, updated_at FROM categories ORDER BY name COLLATE NOCASE ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
                updated_at: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn create_category(conn: &Connection, name: &str) -> Result<Category, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Category name cannot be empty".into());
    }
    let now = Utc::now().to_rfc3339();
    let id = format!("cat_{}", Uuid::new_v4());
    conn.execute(
        "INSERT INTO categories (id, name, created_at, updated_at) VALUES (?1, ?2, ?3, ?4)",
        params![id, trimmed, now, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(Category {
        id,
        name: trimmed.to_string(),
        created_at: now.clone(),
        updated_at: now,
    })
}

pub fn update_category(conn: &Connection, id: &str, new_name: &str) -> Result<(), String> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err("Category name cannot be empty".into());
    }
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE categories SET name = ?1, updated_at = ?2 WHERE id = ?3",
        params![trimmed, now, id],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn delete_category(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM categories WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn list_tags(conn: &Connection) -> Result<Vec<Tag>, String> {
    let mut stmt = conn
        .prepare("SELECT id, name, created_at FROM tags ORDER BY name COLLATE NOCASE ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Tag {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn create_tag(conn: &Connection, name: &str) -> Result<Tag, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Tag name cannot be empty".into());
    }
    let now = Utc::now().to_rfc3339();
    let id = format!("tag_{}", Uuid::new_v4());
    conn.execute(
        "INSERT INTO tags (id, name, created_at) VALUES (?1, ?2, ?3)",
        params![id, trimmed, now],
    )
    .map_err(|e| e.to_string())?;
    Ok(Tag {
        id,
        name: trimmed.to_string(),
        created_at: now,
    })
}

pub fn delete_tag(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM tags WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

fn load_images_for_dua(conn: &Connection, dua_id: &str) -> Result<Vec<DuaImage>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT id, dua_id, section, original_uri, thumbnail_uri, display_order,
                    mime_type, file_size_bytes, width, height, checksum_sha256, created_at
             FROM dua_images
             WHERE dua_id = ?1
             ORDER BY display_order ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![dua_id], |row| {
            let section_str: String = row.get(2)?;
            let section = DuaSectionType::from_str(&section_str)
                .map_err(|e| rusqlite::Error::ToSqlConversionFailure(Box::new(std::io::Error::new(std::io::ErrorKind::InvalidData, e))))?;
            Ok(DuaImage {
                id: row.get(0)?,
                dua_id: row.get(1)?,
                section,
                original_uri: row.get(3)?,
                thumbnail_uri: row.get(4)?,
                display_order: row.get(5)?,
                mime_type: row.get(6)?,
                file_size_bytes: row.get(7)?,
                width: row.get(8)?,
                height: row.get(9)?,
                checksum_sha256: row.get(10)?,
                created_at: row.get(11)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

fn load_tags_for_dua(conn: &Connection, dua_id: &str) -> Result<Vec<Tag>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT t.id, t.name, t.created_at
             FROM tags t
             INNER JOIN dua_tags dt ON dt.tag_id = t.id
             WHERE dt.dua_id = ?1
             ORDER BY t.name COLLATE NOCASE ASC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map(params![dua_id], |row| {
            Ok(Tag {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

pub fn get_dua_by_id(conn: &Connection, id: &str) -> Result<Option<Dua>, String> {
    let row = conn
        .query_row(
            "SELECT d.id, d.title, d.notes, d.category_id, c.name, c.created_at, c.updated_at,
                    d.is_favorite, d.meaning_text, d.benefits_text,
                    d.ref_source, d.ref_reference, d.ref_collection, d.ref_authenticity,
                    d.created_at, d.updated_at
             FROM duas d
             LEFT JOIN categories c ON c.id = d.category_id
             WHERE d.id = ?1",
            params![id],
            |row| {
                let category_id: Option<String> = row.get(3)?;
                let category = if let Some(cid) = category_id {
                    Some(Category {
                        id: cid,
                        name: row.get(4)?,
                        created_at: row.get(5)?,
                        updated_at: row.get(6)?,
                    })
                } else {
                    None
                };
                let ref_source: Option<String> = row.get(10)?;
                let ref_reference: Option<String> = row.get(11)?;
                let ref_collection: Option<String> = row.get(12)?;
                let ref_auth: Option<String> = row.get(13)?;
                let reference = if ref_source.is_some()
                    || ref_reference.is_some()
                    || ref_collection.is_some()
                    || ref_auth.is_some()
                {
                    Some(DuaReference {
                        source: ref_source,
                        reference: ref_reference,
                        collection: ref_collection,
                        authenticity_info: ref_auth,
                    })
                } else {
                    None
                };

                Ok((
                    row.get::<_, String>(0)?,
                    row.get::<_, String>(1)?,
                    row.get::<_, Option<String>>(2)?,
                    category,
                    row.get::<_, i64>(7)? != 0,
                    row.get::<_, String>(8)?,
                    row.get::<_, String>(9)?,
                    reference,
                    row.get::<_, String>(14)?,
                    row.get::<_, String>(15)?,
                ))
            },
        )
        .optional()
        .map_err(|e| e.to_string())?;

    let Some((
        id,
        title,
        notes,
        category,
        is_favorite,
        meaning_text,
        benefits_text,
        reference,
        created_at,
        updated_at,
    )) = row
    else {
        return Ok(None);
    };

    let images = load_images_for_dua(conn, &id)?;
    let tags = load_tags_for_dua(conn, &id)?;

    let dua_images = images
        .iter()
        .filter(|i| i.section == DuaSectionType::Dua)
        .cloned()
        .collect();
    let meaning_images = images
        .iter()
        .filter(|i| i.section == DuaSectionType::Meaning)
        .cloned()
        .collect();
    let benefits_images = images
        .iter()
        .filter(|i| i.section == DuaSectionType::Benefits)
        .cloned()
        .collect();

    Ok(Some(Dua {
        id,
        title,
        notes,
        category,
        tags,
        is_favorite,
        dua_section: DuaImageSection { images: dua_images },
        meaning_section: DuaMixedSection {
            text: meaning_text,
            images: meaning_images,
        },
        benefits_section: DuaMixedSection {
            text: benefits_text,
            images: benefits_images,
        },
        reference,
        created_at,
        updated_at,
    }))
}

pub fn list_duas(conn: &Connection, filter: &DuaFilter) -> Result<Vec<Dua>, String> {
    let mut sql = String::from(
        "SELECT DISTINCT d.id FROM duas d
         LEFT JOIN categories c ON c.id = d.category_id
         LEFT JOIN dua_tags dt ON dt.dua_id = d.id
         LEFT JOIN tags t ON t.id = dt.tag_id
         WHERE 1=1",
    );
    let mut bind_values: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(ref q) = filter.search_query {
        let trimmed = q.trim();
        if !trimmed.is_empty() {
            let pattern = format!("%{}%", trimmed.to_lowercase());
            sql.push_str(
                " AND (LOWER(d.title) LIKE ? OR LOWER(d.meaning_text) LIKE ? OR LOWER(d.benefits_text) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ? OR LOWER(COALESCE(t.name, '')) LIKE ?)",
            );
            for _ in 0..5 {
                bind_values.push(rusqlite::types::Value::Text(pattern.clone()));
            }
        }
    }

    if let Some(ref cat_id) = filter.category_id {
        sql.push_str(" AND d.category_id = ?");
        bind_values.push(rusqlite::types::Value::Text(cat_id.clone()));
    }

    if filter.favorites_only.unwrap_or(false) {
        sql.push_str(" AND d.is_favorite = 1");
    }

    let order_by = match filter.sort_order.as_deref() {
        Some("recentlyAdded") => "d.created_at DESC",
        Some("alphabetical") => "d.title COLLATE NOCASE ASC",
        _ => "d.updated_at DESC",
    };
    sql.push_str(&format!(" ORDER BY {order_by} LIMIT ? OFFSET ?"));
    bind_values.push(rusqlite::types::Value::Integer(filter.limit.unwrap_or(25)));
    bind_values.push(rusqlite::types::Value::Integer(filter.offset.unwrap_or(0)));

    let mut stmt = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let ids = stmt
        .query_map(rusqlite::params_from_iter(bind_values.iter()), |row| {
            row.get::<_, String>(0)
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut result = Vec::with_capacity(ids.len());
    for id in ids {
        if let Some(dua) = get_dua_by_id(conn, &id)? {
            result.push(dua);
        }
    }
    Ok(result)
}

pub fn save_dua(conn: &mut Connection, dua: &Dua) -> Result<Dua, String> {
    if dua.title.trim().is_empty() {
        return Err("Dua title is required".into());
    }
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT OR REPLACE INTO duas (
            id, title, notes, category_id, is_favorite,
            meaning_text, benefits_text,
            ref_source, ref_reference, ref_collection, ref_authenticity,
            created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)",
        params![
            dua.id,
            dua.title.trim(),
            dua.notes,
            dua.category.as_ref().map(|c| c.id.clone()),
            if dua.is_favorite { 1 } else { 0 },
            dua.meaning_section.text,
            dua.benefits_section.text,
            dua.reference.as_ref().and_then(|r| r.source.clone()),
            dua.reference.as_ref().and_then(|r| r.reference.clone()),
            dua.reference.as_ref().and_then(|r| r.collection.clone()),
            dua.reference.as_ref().and_then(|r| r.authenticity_info.clone()),
            dua.created_at,
            dua.updated_at,
        ],
    )
    .map_err(|e| e.to_string())?;

    tx.execute("DELETE FROM dua_tags WHERE dua_id = ?1", params![dua.id])
        .map_err(|e| e.to_string())?;
    for tag in &dua.tags {
        tx.execute(
            "INSERT OR IGNORE INTO dua_tags (dua_id, tag_id) VALUES (?1, ?2)",
            params![dua.id, tag.id],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.execute("DELETE FROM dua_images WHERE dua_id = ?1", params![dua.id])
        .map_err(|e| e.to_string())?;
    let all_images = dua
        .dua_section
        .images
        .iter()
        .chain(dua.meaning_section.images.iter())
        .chain(dua.benefits_section.images.iter());
    for img in all_images {
        tx.execute(
            "INSERT INTO dua_images (
                id, dua_id, section, original_uri, thumbnail_uri, display_order,
                mime_type, file_size_bytes, width, height, checksum_sha256, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                img.id,
                dua.id,
                img.section.as_str(),
                img.original_uri,
                img.thumbnail_uri,
                img.display_order,
                img.mime_type,
                img.file_size_bytes,
                img.width,
                img.height,
                img.checksum_sha256,
                img.created_at,
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    tx.commit().map_err(|e| e.to_string())?;
    get_dua_by_id(conn, &dua.id)?.ok_or_else(|| "Failed to reload saved Dua".into())
}

pub fn delete_dua(conn: &Connection, id: &str) -> Result<(), String> {
    conn.execute("DELETE FROM duas WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

pub fn toggle_favorite(conn: &Connection, id: &str) -> Result<Dua, String> {
    let now = Utc::now().to_rfc3339();
    conn.execute(
        "UPDATE duas SET is_favorite = CASE WHEN is_favorite = 1 THEN 0 ELSE 1 END, updated_at = ?1 WHERE id = ?2",
        params![now, id],
    )
    .map_err(|e| e.to_string())?;
    get_dua_by_id(conn, id)?.ok_or_else(|| "Dua not found".into())
}

pub fn duplicate_dua(conn: &mut Connection, source_id: &str) -> Result<Dua, String> {
    let source = get_dua_by_id(conn, source_id)?.ok_or_else(|| "Dua not found".to_string())?;
    let now = Utc::now().to_rfc3339();
    let new_id = format!("dua_{}", Uuid::new_v4());

    let mut copy = source;
    copy.id = new_id.clone();
    copy.title = format!("{} (Copy)", copy.title);
    copy.is_favorite = false;
    copy.created_at = now.clone();
    copy.updated_at = now;

    for img in &mut copy.dua_section.images {
        img.id = format!("img_{}", Uuid::new_v4());
        img.dua_id = new_id.clone();
    }
    for img in &mut copy.meaning_section.images {
        img.id = format!("img_{}", Uuid::new_v4());
        img.dua_id = new_id.clone();
    }
    for img in &mut copy.benefits_section.images {
        img.id = format!("img_{}", Uuid::new_v4());
        img.dua_id = new_id.clone();
    }

    save_dua(conn, &copy)
}
