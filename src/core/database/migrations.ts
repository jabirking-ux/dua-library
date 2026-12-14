import type { SQLiteDatabase } from "expo-sqlite";
import { DatabaseError } from "../../core/errors/AppError";
import { APP_CONSTANTS } from "../../shared/constants/appConstants";

export const CURRENT_SCHEMA_VERSION = APP_CONSTANTS.databaseSchemaVersion;

const MIGRATION_V1_SQL = `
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
    is_favorite INTEGER NOT NULL DEFAULT 0,
    meaning_text TEXT NOT NULL DEFAULT '',
    benefits_text TEXT NOT NULL DEFAULT '',
    reference_source TEXT,
    reference_text TEXT,
    reference_collection TEXT,
    reference_authenticity TEXT,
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
    section TEXT NOT NULL CHECK(section IN ('dua', 'meaning', 'benefits')),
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
  CREATE INDEX IF NOT EXISTS idx_duas_is_favorite ON duas(is_favorite);
  CREATE INDEX IF NOT EXISTS idx_duas_updated_at ON duas(updated_at);
  CREATE INDEX IF NOT EXISTS idx_duas_created_at ON duas(created_at);
  CREATE INDEX IF NOT EXISTS idx_dua_images_dua_id ON dua_images(dua_id);
  CREATE INDEX IF NOT EXISTS idx_dua_images_section ON dua_images(section);
`;

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  try {
    await db.execAsync("PRAGMA foreign_keys = ON;");
    const versionRow = await db.getFirstAsync<{ user_version: number }>(
      "PRAGMA user_version;",
    );
    const currentVersion = versionRow?.user_version ?? 0;

    if (currentVersion < 1) {
      await db.withTransactionAsync(async () => {
        await db.execAsync(MIGRATION_V1_SQL);
        await db.execAsync(`PRAGMA user_version = ${CURRENT_SCHEMA_VERSION};`);
      });
    }
  } catch (error) {
    throw new DatabaseError("Failed to run database migrations", error);
  }
}
