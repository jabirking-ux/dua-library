import '../../duas/domain/entities/dua.dart';

/// Restore strategy when importing a backup archive.
enum RestoreMode {
  /// Merges backup Duas into the existing library, skipping duplicates.
  merge,

  /// Replaces the entire existing library with the backup contents
  /// inside a transaction.
  replace,
}

/// Preview summary of a validated backup archive before restoring.
class BackupPreview {
  const BackupPreview({
    required this.formatVersion,
    required this.createdAt,
    required this.duaCount,
    required this.categoryCount,
    required this.tagCount,
    required this.imageCount,
    required this.duplicateDuaCount,
    required this.isCompatible,
    this.incompatibilityReason,
  });

  final int formatVersion;
  final DateTime createdAt;
  final int duaCount;
  final int categoryCount;
  final int tagCount;
  final int imageCount;
  final int duplicateDuaCount;
  final bool isCompatible;
  final String? incompatibilityReason;
}

/// Result of a backup export or restore operation.
class BackupResult {
  const BackupResult({
    required this.success,
    required this.message,
    this.archivePath,
    this.duasProcessed = 0,
    this.imagesProcessed = 0,
    this.duasSkipped = 0,
  });

  final bool success;
  final String message;
  final String? archivePath;
  final int duasProcessed;
  final int imagesProcessed;
  final int duasSkipped;
}

/// Contract for ZIP-based backup and restore.
abstract interface class BackupService {
  /// Exports the full library (JSON manifest + original images) to a ZIP file.
  Future<BackupResult> exportLibrary({required String destinationZipPath});

  /// Validates a backup ZIP archive and returns a [BackupPreview].
  Future<BackupPreview> inspectBackup({required String zipPath});

  /// Restores a validated backup ZIP archive using [mode].
  /// Must be transactional: a failed restore must not partially overwrite data.
  Future<BackupResult> restoreBackup({
    required String zipPath,
    required RestoreMode mode,
  });
}
