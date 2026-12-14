# Database Design

Dua Library uses **Drift** backed by **SQLite** (`dua_library.sqlite`).

## Tables

- `categories`: `id` (PK), `name` (unique), `created_at`, `updated_at`
- `tags`: `id` (PK), `name` (unique), `created_at`
- `duas`: `id` (PK), `title`, `notes`, `category_id` (FK -> `categories.id`, `ON DELETE SET NULL`), `is_favorite`, `meaning_text`, `benefits_text`, `ref_source`, `ref_reference`, `ref_collection`, `ref_authenticity`, `created_at`, `updated_at`
- `dua_tags`: composite PK `(dua_id, tag_id)` with `ON DELETE CASCADE`
- `dua_images`: `id` (PK), `dua_id` (FK -> `duas.id`, `ON DELETE CASCADE`), `section` (`dua` | `meaning` | `benefits`), `original_path`, `thumbnail_path`, `display_order`, `mime_type`, `file_size_bytes`, `width`, `height`, `checksum_sha256`, `created_at`

## Integrity Rules

- No `dua_text` column exists on `duas`.
- Deleting a category sets `duas.category_id` to `NULL` instead of deleting Duas.
- Indexes are defined on `duas.title`, `duas.is_favorite`, `duas.updated_at`, `duas.created_at`, `dua_images.dua_id`, and `dua_images.section`.
