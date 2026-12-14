# Architecture

Dua Library follows a **feature-first, layered architecture** with strict separation of concerns:

- **Domain Layer** (`domain/`): Pure Dart entities (`Dua`, `DuaImageSection`, `DuaMixedSection`, `Category`, `Tag`) and repository/service interfaces (`DuaRepository`, `BackupService`). Zero Flutter or SQLite dependencies.
- **Data Layer** (`data/`): Concrete implementations (`DriftDuaRepository`, `ZipBackupService`) using Drift/SQLite and `archive`.
- **Core Layer** (`core/`): Shared infrastructure including `AppDatabase`, `LocalImageStorageService`, `AppException`, `AppLogger`, and `AppConstants`.
- **Presentation Layer** (`presentation/`): Flutter widgets consuming Riverpod providers (`app_providers.dart`) and navigating via GoRouter (`app_router.dart`).

## Key Design Decisions

1. **Type-Level Enforcement of Section 1**: `DuaImageSection` contains only `List<DuaImage>` with no text property, making it impossible to accidentally pass or render typed Dua text.
2. **Riverpod + Repository Pattern**: UI widgets never touch SQLite or `dart:io` filesystem internals directly.
