# Dua Library

A premium, local-first Islamic Dua library built with Flutter and Dart.

## Overview

Dua Library is a personal, offline-first application for organizing, reading, searching, and backing up your personal collection of Duas. Every Dua is structured into **three strict, non-negotiable sections**:

| Section | Multiple Images | Typed Text |
|---|---|---|
| **1. The Dua** | Yes | **NEVER** (Images only) |
| **2. The Meaning** | Yes | Yes |
| **3. The Benefits** | Yes | Yes |

## Features

- **Strict Three-Section Model**: Enforced across domain models, SQLite schema, UI, and backup/restore.
- **Persistent Image Management**: Preserves original uploaded images, generates thumbnails for fast scrolling, computes SHA-256 checksums, supports reordering, full-resolution pinch-to-zoom viewing, and orphaned file cleanup.
- **Database-Backed Search**: Fast SQLite search across Dua titles, Meaning text, Benefits text, Categories, and Tags (never searches Dua image contents).
- **Organization**: Categories (with safe `SET NULL` on deletion), multi-tag assignment, favorites, sorting, and filtering.
- **ZIP Backup & Restore**: Versioned JSON manifest + original images in a ZIP archive with preview, duplicate detection, merge restore, and replace restore.
- **Apple-Inspired Material 3 UI**: Calm, refined light and dark themes with system theme support.

## Technology Stack

- **Framework**: Flutter (stable) & Dart
- **State Management**: Riverpod (`flutter_riverpod`)
- **Navigation**: GoRouter (`go_router`)
- **Database**: Drift + SQLite (`drift`, `sqlite3_flutter_libs`)
- **Image Processing**: `image_picker`, `image`, `crypto`
- **Backup**: `archive`, `file_picker`

## Project Structure

```text
lib/
├── main.dart
├── app/
│   ├── app.dart
│   ├── providers/
│   ├── router/
│   └── theme/
├── core/
│   ├── constants/
│   ├── database/
│   ├── errors/
│   ├── logging/
│   └── storage/
├── features/
│   ├── backup/
│   ├── categories/
│   ├── duas/
│   ├── favorites/
│   └── search/
└── shared/
    └── widgets/
```

## Getting Started

### Prerequisites

- Flutter SDK `>=3.22.0`
- Dart SDK `>=3.4.0 <4.0.0`

### Setup & Run

```bash
flutter pub get
dart run build_runner build --delete-conflicting-outputs
flutter run
```

### Quality Checks

```bash
dart format --output=none --set-exit-if-changed .
flutter analyze
flutter test
flutter build apk --debug
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [Image Storage](docs/STORAGE.md)
- [Development Guide](docs/DEVELOPMENT.md)
- [Release Guide](docs/RELEASE.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)

## License

License decision is currently pending. All rights reserved until a license is explicitly chosen.
