# ID (Islamic Duas)

A fast, local-first Islamic Dua library built in **100% pure Rust** (`eframe` / `egui`) for **Windows** and **Android (Beta)**.

## Core Architecture

Every Dua is strictly structured into **three non-negotiable content sections**, enforced across the domain models, SQLite schema, UI, and ZIP backup/restore:

| Section | Multiple Images | Typed Text |
|---|---|---|
| **1. The Dua** | Yes | **Never** (Images only) |
| **2. The Meaning** | Yes | Yes |
| **3. The Benefits** | Yes | Yes |

## Key Features

- **100% Pure Rust Native UI**: GPU-rendered `eframe` / `egui` — zero WebView, zero Electron, instant startup.
- **Persistent Image Storage**: Preserves original images, generates JPEG thumbnails, verifies SHA-256 checksums, supports optional `.webp` app-cache saving, full-resolution zoom/pan viewing, and orphaned file cleanup.
- **Indexed SQLite Search**: Fast `rusqlite` search across titles, Meaning text, Benefits text, categories, and tags (never searches Dua image contents).
- **ZIP Backup & Laptop ↔ Android Sync**: Export your library as a `.zip` from Windows and import/export it back on Android.
- **Silent Auto-Updates**: Optional background auto-update with pre-release support.

## Download

- **Windows (`.exe` & Instant Installer)** & **Android (Beta `.apk`)**: [GitHub Releases](https://github.com/jabirking-ux/dua-library/releases)
- **Website**: [https://jabirking-ux.github.io/dua-library/](https://jabirking-ux.github.io/dua-library/)

## Project Structure

```text
├── src-tauri/src/        # Pure Rust app (lib.rs, main.rs, ui.rs, db.rs, storage.rs, backup.rs, updater.rs)
├── installer/src/        # Pure Rust NSIS-style instant Windows installer
├── website/              # GitHub Pages showcase site
├── assets/branding/      # App logo
└── .github/workflows/    # CI, unified Windows + Android Release, and Pages workflows
```

## Build from Source (Windows)

```powershell
cd D:\lD
npm run build:fast
```

Outputs:
- `src-tauri\target\release\dua-library.exe`
- `installer\target\release\dua-library-setup.exe`

## License

Licensed under the [GNU General Public License v3.0 (GPL-3.0)](LICENSE).
