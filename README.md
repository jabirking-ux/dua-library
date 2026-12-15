# Dua Library

A premium, local-first Islamic Dua library built with **React Native, Expo, and TypeScript**.

## Overview

Dua Library is a personal, offline-first mobile application for organizing, reading, searching, and backing up your personal collection of Duas. Every Dua is structured into **three strict, non-negotiable sections**:

| Section             | Multiple Images | Typed Text              |
| ------------------- | --------------- | ----------------------- |
| **1. The Dua**      | Yes             | **NEVER** (Images only) |
| **2. The Meaning**  | Yes             | Yes                     |
| **3. The Benefits** | Yes             | Yes                     |

## Technology Stack

- **Framework**: React Native + Expo (`expo-router`)
- **Language**: TypeScript (strict mode)
- **State Management**: Zustand
- **Database**: Expo SQLite (`expo-sqlite`) with versioned SQL migrations
- **Image Handling**: `expo-image-picker`, `expo-file-system`, `expo-image-manipulator`, `expo-crypto`
- **Backup & Restore**: `jszip`, `expo-document-picker`, `expo-sharing`
- **Artwork**: 100% individually handcrafted standalone SVG files (`react-native-svg`)
- **Testing & Quality**: Jest, React Native Testing Library, ESLint, Prettier, `tsc --noEmit`

## Windows PowerShell Development

```powershell
cd D:\lD
npm install
npx expo start
```

### Run on Android

```powershell
npx expo run:android
```

### Quality Checks

```powershell
npx tsc --noEmit
npx eslint .
npm test
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [Image Storage](docs/STORAGE.md)
- [SVG Asset Inventory](docs/SVG_INVENTORY.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Release Guide](docs/RELEASE.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

## References

- [rust-glass](https://github.com/MasterKPG/rust-glass) (`rust-glass = "0.4.0"`)

- [Glassloom](https://github.com/cloakyard/glassloom) — Liquid Glass surfaces and controls for native Rust apps (`glassloom/`).

## License

Dual-licensed under either the [MIT License](LICENSE-MIT) or the [GNU General Public License v3.0](https://www.gnu.org/licenses/gpl-3.0.en.html), at your option.

## Laptop ↔ Android ZIP Sync (Beta)

1. On Windows (`dua-library.exe`), open **Backup & Settings** → **Export Library (ZIP)** to save your Duas and images.
2. Transfer the `.zip` file to your Android device.
3. On Android (Beta APK), open **Backup & Settings** → **Inspect & Restore (ZIP)** to import your Duas (`Merge` or `Replace`).
4. To sync back to your laptop, export a `.zip` on Android and restore it on Windows.
