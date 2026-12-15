# ID (Islamic Duas)

A fast, offline-first Islamic Dua library built in **pure Rust** (`eframe` / `egui`) for **Windows** and **Android (Beta)**.

## How Duas Are Organized

Every Dua has **three sections**:

| Section             | Images | Text                 |
| ------------------- | ------ | -------------------- |
| **1. The Dua**      | Yes    | **No** (Images only) |
| **2. The Meaning**  | Yes    | Yes                  |
| **3. The Benefits** | Yes    | Yes                  |

## Features

- **Native Rust UI**: Runs directly on your device—no browser, no Electron, fast startup.
- **Image Storage**: Keeps your original images, creates thumbnails, checks SHA-256 hashes, and can optionally cache copies as `.webp`.
- **Fast Search**: Searches titles, meanings, benefits, categories, and tags via SQLite.
- **ZIP Backup & Phone Sync**: Export a `.zip` backup on Windows and import it on Android (or back again).
- **Auto-Updates**: Optional silent background updates.

## Screenshots

| Library                                  | Backup & Settings                                   |
| ---------------------------------------- | --------------------------------------------------- |
| ![Library](docs/screenshots/library.png) | ![Backup & Settings](docs/screenshots/settings.png) |

## Download

- **Windows (`.exe` & Installer)** and **Android (Beta `.apk`)**: [GitHub Releases](https://github.com/jabirking-ux/dua-library/releases)
- **Website**: [https://jabirking-ux.github.io/dua-library/](https://jabirking-ux.github.io/dua-library/)

## Build from Source (Windows)

```powershell
cd D:\lD
npm run build:fast
```

This builds:

- `src-tauri\target\release\dua-library.exe`
- `installer\target\release\dua-library-setup.exe`

## License

Licensed under [GPL-3.0](LICENSE).
