# ID (Islamic Duas)

A fast, local-first Islamic Dua library built in **100% pure Rust** (`eframe` / `egui`) for **Windows** and **Android (Beta)**.

## Overview

ID (Islamic Duas) is a personal, offline-first application for organizing, reading, searching, and backing up your personal collection of Duas. Every Dua is structured into **three strict, non-negotiable sections**:

| Section | Multiple Images | Typed Text |
|---|---|---|
| **1. The Dua** | Yes | **NEVER** (Images only) |
| **2. The Meaning** | Yes | Yes |
| **3. The Benefits** | Yes | Yes |

## Features

- **100% Pure Rust Native UI**: Built with `eframe` / `egui` — zero WebView, zero Electron, instant startup.
- **Strict Three-Section Model**: Enforced across domain models, SQLite schema, UI, and ZIP backup/restore.
- **Persistent Image Management**: Preserves original uploaded images, generates JPEG thumbnails, computes SHA-256 checksums, supports optional `.webp` app-cache saving, full-resolution zoom/pan viewing, and orphaned file cleanup.
- **Database-Backed Search**: Fast SQLite (`rusqlite`) search across Dua titles, Meaning text, Benefits text, Categories, and Tags (never searches Dua image contents).
- **ZIP Backup & Restore + Laptop ↔ Android Sync**: Export your library as a `.zip` from Windows and import/export it back on Android.
- **Silent Auto-Updates**: Optional background auto-update with pre-release support.

## Download

- **Windows (`.exe` & Instant Installer)** & **Android (Beta `.apk`)**: [GitHub Releases](https://github.com/jabirking-ux/dua-library/releases)
- **Website**: [https://jabirking-ux.github.io/dua-library/](https://jabirking-ux.github.io/dua-library/)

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
