import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:image/image.dart' as img;
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:uuid/uuid.dart';

import '../../features/duas/domain/entities/dua_section.dart';
import '../constants/app_constants.dart';
import '../errors/app_exception.dart';
import 'image_storage_service.dart';

/// Local filesystem implementation of [ImageStorageService].
///
/// Stores untouched original images under:
/// `<root>/dua_images/originals/<duaId>/<section>/<uuid>.<ext>`
/// and JPEG thumbnails under:
/// `<root>/dua_images/thumbnails/<duaId>/<section>/<uuid>.jpg`
class LocalImageStorageService implements ImageStorageService {
  LocalImageStorageService({
    Directory Function()? rootDirectoryProvider,
    Uuid? uuid,
  }) : _rootDirectoryProvider = rootDirectoryProvider,
       _uuid = uuid ?? const Uuid();

  final Directory Function()? _rootDirectoryProvider;
  final Uuid _uuid;

  Future<Directory> _getRootDirectory() async {
    if (_rootDirectoryProvider != null) {
      return _rootDirectoryProvider();
    }
    return getApplicationDocumentsDirectory();
  }

  Future<Directory> _getImagesRootDirectory() async {
    final root = await _getRootDirectory();
    return Directory(p.join(root.path, AppConstants.imagesRootDirName));
  }

  @override
  Future<DuaImage> importImage({
    required String sourceFilePath,
    required String duaId,
    required DuaSectionType section,
    required int displayOrder,
  }) async {
    final sourceFile = File(sourceFilePath);
    if (!await sourceFile.exists()) {
      throw NotFoundException('Source image file not found: $sourceFilePath');
    }

    final rawExt = p.extension(sourceFilePath).toLowerCase();
    final ext = rawExt.startsWith('.') ? rawExt.substring(1) : rawExt;
    if (ext.isEmpty || !AppConstants.supportedImageExtensions.contains(ext)) {
      throw ValidationException(
        'Unsupported image extension: ${rawExt.isEmpty ? '(none)' : rawExt}',
      );
    }

    final Uint8List bytes;
    try {
      bytes = await sourceFile.readAsBytes();
    } catch (e, st) {
      throw StorageException(
        'Failed to read source image file: $sourceFilePath',
        cause: e,
        stackTrace: st,
      );
    }

    final id = _uuid.v4();
    final imagesRoot = await _getImagesRootDirectory();

    final originalDir = Directory(
      p.join(
        imagesRoot.path,
        AppConstants.originalsDirName,
        duaId,
        section.storageKey,
      ),
    );
    await originalDir.create(recursive: true);

    final originalPath = p.join(originalDir.path, '$id.$ext');
    try {
      await File(originalPath).writeAsBytes(bytes, flush: true);
    } catch (e, st) {
      throw StorageException(
        'Failed to write original image to: $originalPath',
        cause: e,
        stackTrace: st,
      );
    }

    final checksum = sha256.convert(bytes).toString();
    final mimeType = _mimeTypeForExtension(ext);

    // Decode dimensions and generate thumbnail; handle decode failures gracefully.
    int? width;
    int? height;
    String? thumbnailPath;

    try {
      final decoded = img.decodeImage(bytes);
      if (decoded != null) {
        width = decoded.width;
        height = decoded.height;

        final img.Image resized;
        if (decoded.width > AppConstants.thumbnailMaxDimension ||
            decoded.height > AppConstants.thumbnailMaxDimension) {
          if (decoded.width >= decoded.height) {
            resized = img.copyResize(
              decoded,
              width: AppConstants.thumbnailMaxDimension,
            );
          } else {
            resized = img.copyResize(
              decoded,
              height: AppConstants.thumbnailMaxDimension,
            );
          }
        } else {
          resized = decoded;
        }

        final jpegBytes = img.encodeJpg(
          resized,
          quality: AppConstants.thumbnailJpegQuality,
        );

        final thumbDir = Directory(
          p.join(
            imagesRoot.path,
            AppConstants.thumbnailsDirName,
            duaId,
            section.storageKey,
          ),
        );
        await thumbDir.create(recursive: true);

        final candidateThumbPath = p.join(thumbDir.path, '$id.jpg');
        await File(candidateThumbPath).writeAsBytes(jpegBytes, flush: true);
        thumbnailPath = candidateThumbPath;
      }
    } catch (_) {
      // Gracefully ignore decode/thumbnail failures; original is preserved.
      width = null;
      height = null;
      thumbnailPath = null;
    }

    return DuaImage(
      id: id,
      duaId: duaId,
      section: section,
      originalPath: originalPath,
      thumbnailPath: thumbnailPath,
      displayOrder: displayOrder,
      mimeType: mimeType,
      fileSizeBytes: bytes.length,
      width: width,
      height: height,
      checksumSha256: checksum,
      createdAt: DateTime.now().toUtc(),
    );
  }

  @override
  Future<List<DuaImage>> importImages({
    required List<String> sourceFilePaths,
    required String duaId,
    required DuaSectionType section,
    required int startingOrder,
  }) async {
    final results = <DuaImage>[];
    for (var i = 0; i < sourceFilePaths.length; i++) {
      final imported = await importImage(
        sourceFilePath: sourceFilePaths[i],
        duaId: duaId,
        section: section,
        displayOrder: startingOrder + i,
      );
      results.add(imported);
    }
    return results;
  }

  @override
  Future<DuaImage> duplicateStoredImage({
    required DuaImage source,
    required String targetDuaId,
  }) async {
    final sourceOriginal = File(source.originalPath);
    if (!await sourceOriginal.exists()) {
      throw NotFoundException(
        'Stored original image not found: ${source.originalPath}',
      );
    }

    final newId = _uuid.v4();
    final imagesRoot = await _getImagesRootDirectory();
    final ext = p.extension(source.originalPath);

    final targetOriginalDir = Directory(
      p.join(
        imagesRoot.path,
        AppConstants.originalsDirName,
        targetDuaId,
        source.section.storageKey,
      ),
    );
    await targetOriginalDir.create(recursive: true);
    final targetOriginalPath = p.join(targetOriginalDir.path, '$newId$ext');

    try {
      await sourceOriginal.copy(targetOriginalPath);
    } catch (e, st) {
      throw StorageException(
        'Failed to duplicate original image to: $targetOriginalPath',
        cause: e,
        stackTrace: st,
      );
    }

    String? targetThumbnailPath;
    if (source.thumbnailPath != null) {
      final sourceThumb = File(source.thumbnailPath!);
      if (await sourceThumb.exists()) {
        final targetThumbDir = Directory(
          p.join(
            imagesRoot.path,
            AppConstants.thumbnailsDirName,
            targetDuaId,
            source.section.storageKey,
          ),
        );
        await targetThumbDir.create(recursive: true);
        final candidateThumbPath = p.join(targetThumbDir.path, '$newId.jpg');
        try {
          await sourceThumb.copy(candidateThumbPath);
          targetThumbnailPath = candidateThumbPath;
        } catch (_) {
          // Non-fatal if thumbnail copy fails; original is copied.
          targetThumbnailPath = null;
        }
      }
    }

    return source.copyWith(
      id: newId,
      duaId: targetDuaId,
      originalPath: targetOriginalPath,
      thumbnailPath: targetThumbnailPath,
      createdAt: DateTime.now().toUtc(),
    );
  }

  @override
  Future<void> deleteStoredImage(DuaImage image) async {
    final originalFile = File(image.originalPath);
    if (await originalFile.exists()) {
      try {
        await originalFile.delete();
      } catch (e, st) {
        throw StorageException(
          'Failed to delete original image: ${image.originalPath}',
          cause: e,
          stackTrace: st,
        );
      }
    }

    if (image.thumbnailPath != null) {
      final thumbFile = File(image.thumbnailPath!);
      if (await thumbFile.exists()) {
        try {
          await thumbFile.delete();
        } catch (e, st) {
          throw StorageException(
            'Failed to delete thumbnail image: ${image.thumbnailPath}',
            cause: e,
            stackTrace: st,
          );
        }
      }
    }
  }

  @override
  Future<bool> imageExists(String originalPath) async {
    final file = File(originalPath);
    if (!await file.exists()) {
      return false;
    }
    try {
      final stat = await file.stat();
      return stat.type == FileSystemEntityType.file && stat.size > 0;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<int> cleanupOrphanedFiles(Set<String> referencedPaths) async {
    final imagesRoot = await _getImagesRootDirectory();
    if (!await imagesRoot.exists()) {
      return 0;
    }

    final normalizedReferenced = referencedPaths
        .map((path) => p.normalize(path))
        .toSet();

    var deletedCount = 0;
    await for (final entity in imagesRoot.list(recursive: true)) {
      if (entity is File) {
        final normalizedPath = p.normalize(entity.path);
        if (!normalizedReferenced.contains(normalizedPath)) {
          try {
            await entity.delete();
            deletedCount++;
          } catch (_) {
            // Skip files that cannot be deleted.
          }
        }
      }
    }
    return deletedCount;
  }

  String _mimeTypeForExtension(String ext) {
    return switch (ext) {
      'jpg' || 'jpeg' => 'image/jpeg',
      'png' => 'image/png',
      'webp' => 'image/webp',
      'heic' => 'image/heic',
      'heif' => 'image/heif',
      _ => 'application/octet-stream',
    };
  }
}
