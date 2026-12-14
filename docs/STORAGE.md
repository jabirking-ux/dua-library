# Image Storage

`LocalImageStorageService` manages persistent image files under `<AppDocumentsDirectory>/dua_images/`:

- `originals/<duaId>/<section>/<uuid>.<ext>`: Exact byte-for-byte copy of the user's uploaded image.
- `thumbnails/<duaId>/<section>/<uuid>.jpg`: JPEG thumbnail (max 400px) for fast list/grid rendering.

## Lifecycle & Safety

- **Validation**: Only supported extensions (`jpg`, `jpeg`, `png`, `webp`, `heic`, `heif`) are accepted.
- **Checksums**: SHA-256 checksums are computed on import and verified during backup/restore.
- **Orphan Cleanup**: `cleanupOrphanedFiles(referencedPaths)` removes any file not referenced by a valid database record.
