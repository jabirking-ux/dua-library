import '../../features/duas/domain/entities/dua_section.dart';

/// Contract for persistent, local-first image storage.
///
/// Implementations must:
/// - Preserve original uploaded image files without lossy re-encoding.
/// - Generate thumbnails for fast list/grid rendering.
/// - Never delete an image file while referenced by a valid database record.
abstract interface class ImageStorageService {
  /// Validates, copies to persistent storage, generates a thumbnail,
  /// computes SHA-256 checksum, and returns a [DuaImage] metadata object.
  Future<DuaImage> importImage({
    required String sourceFilePath,
    required String duaId,
    required DuaSectionType section,
    required int displayOrder,
  });

  /// Imports multiple images sequentially/safely, preserving order.
  Future<List<DuaImage>> importImages({
    required List<String> sourceFilePaths,
    required String duaId,
    required DuaSectionType section,
    required int startingOrder,
  });

  /// Duplicates an existing stored image for a duplicated Dua.
  Future<DuaImage> duplicateStoredImage({
    required DuaImage source,
    required String targetDuaId,
  });

  /// Deletes the original and thumbnail files for a removed image.
  Future<void> deleteStoredImage(DuaImage image);

  /// Verifies whether the original image file exists and is readable.
  Future<bool> imageExists(String originalPath);

  /// Removes any files in the images directory not present in [referencedPaths].
  Future<int> cleanupOrphanedFiles(Set<String> referencedPaths);
}
