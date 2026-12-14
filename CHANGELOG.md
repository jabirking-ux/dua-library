# Changelog

All notable changes to this project will be documented in this file.

## [1.0.5] - 2026-12-14

### Changed

- Full 10x native Rust (`eframe`/`egui`) UI redesign with 220px navigation rail and Liquid Glass cards.
- Added `Ctrl+K` command palette, library stats strip, quick filters, and reader font scale.
- Added non-blocking background auto-updater with `--silent` installer mode and unique TEMP filenames.
- Configured GitHub Actions to auto-publish incrementing `v1.0.<run_number>` releases on `main`.

## [1.0.0] - 2026-12-14

### Added

- Initial production architecture with feature-first structure.
- Drift SQLite database schema enforcing the three-section Dua model.
- Persistent local image storage with original preservation, thumbnail generation, SHA-256 checksums, and orphan cleanup.
- Full Dua CRUD, duplication, categories, tags, favorites, and database-backed search.
- ZIP backup and restore with manifest versioning, preview, merge, and replace modes.
- Apple-inspired Material 3 light/dark themes, GoRouter navigation, and full-screen image viewer.
- GitHub Actions CI, release workflow, Dependabot, and project documentation.
