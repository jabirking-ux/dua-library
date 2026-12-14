import 'dart:convert';
import 'dart:io';

import 'package:archive/archive_io.dart';
import 'package:crypto/crypto.dart';
import 'package:path/path.dart' as p;

import '../../../core/constants/app_constants.dart';
import '../../../core/errors/app_exception.dart';
import '../../../core/storage/image_storage_service.dart';
import '../../duas/domain/entities/dua.dart';
import '../../duas/domain/entities/dua_section.dart';
import '../../duas/domain/repositories/dua_repository.dart';
import '../domain/backup_service.dart';

/// ZIP-based implementation of [BackupService].
///
/// Archive layout:
/// - `manifest.json` — UTF-8 JSON containing `formatVersion`, `createdAt`,
///   `categories`, `tags`, `duas`, and `images` metadata.
/// - `images/<imageId>.<ext>` — original, uncompressed/lossless image files.
class ZipBackupService implements BackupService {
  ZipBackupService({
    required DuaRepository repository,
    required ImageStorageService imageStorage,
    Directory Function()? tempDirectoryProvider,
  }) : _repository = repository,
       _imageStorage = imageStorage,
       _tempDirectoryProvider = tempDirectoryProvider;

  final DuaRepository _repository;
  final ImageStorageService _imageStorage;
  final Directory Function()? _tempDirectoryProvider;

  static const String _manifestFileName = 'manifest.json';

  @override
  Future<BackupResult> exportLibrary({
    required String destinationZipPath,
  }) async {
    try {
      final categories = await _repository.getCategories();
      final tags = await _repository.getTags();
      final duas = await _repository.getDuas(const DuaFilter(limit: 1000000));

      final archive = Archive();
      final imageManifestEntries = <Map<String, dynamic>>[];
      var imagesProcessed = 0;

      for (final dua in duas) {
        final allImages = <DuaImage>[
          ...dua.duaSection.images,
          ...dua.meaningSection.images,
          ...dua.benefitsSection.images,
        ];

        for (final image in allImages) {
          final file = File(image.originalPath);
          if (!await file.exists()) {
            throw BackupException(
              'Cannot export: original image file missing at ${image.originalPath}',
            );
          }

          final bytes = await file.readAsBytes();
          final rawExt = p.extension(image.originalPath).replaceFirst('.', '');
          final ext = rawExt.isEmpty ? 'jpg' : rawExt.toLowerCase();
          final archivePath = 'images/${image.id}.$ext';

          archive.addFile(ArchiveFile(archivePath, bytes.length, bytes));
          imagesProcessed++;

          imageManifestEntries.add(<String, dynamic>{
            'id': image.id,
            'duaId': image.duaId,
            'section': image.section.storageKey,
            'archivePath': archivePath,
            'displayOrder': image.displayOrder,
            'mimeType': image.mimeType,
            'fileSizeBytes': image.fileSizeBytes,
            'width': image.width,
            'height': image.height,
            'checksumSha256': image.checksumSha256,
            'createdAt': image.createdAt.toUtc().toIso8601String(),
          });
        }
      }

      final manifest = <String, dynamic>{
        'formatVersion': AppConstants.backupFormatVersion,
        'createdAt': DateTime.now().toUtc().toIso8601String(),
        'categories': categories
            .map(
              (c) => <String, dynamic>{
                'id': c.id,
                'name': c.name,
                'createdAt': c.createdAt.toUtc().toIso8601String(),
                'updatedAt': c.updatedAt.toUtc().toIso8601String(),
              },
            )
            .toList(),
        'tags': tags
            .map(
              (t) => <String, dynamic>{
                'id': t.id,
                'name': t.name,
                'createdAt': t.createdAt.toUtc().toIso8601String(),
              },
            )
            .toList(),
        'duas': duas.map(_duaToJson).toList(),
        'images': imageManifestEntries,
      };

      final manifestBytes = utf8.encode(
        const JsonEncoder.withIndent('  ').convert(manifest),
      );
      archive.addFile(
        ArchiveFile(_manifestFileName, manifestBytes.length, manifestBytes),
      );

      final zipBytes = ZipEncoder().encode(archive);
      if (zipBytes == null) {
        throw const BackupException('Failed to encode ZIP archive.');
      }

      final destFile = File(destinationZipPath);
      await destFile.parent.create(recursive: true);
      await destFile.writeAsBytes(zipBytes, flush: true);

      return BackupResult(
        success: true,
        message: 'Exported ${duas.length} Duas and $imagesProcessed images.',
        archivePath: destinationZipPath,
        duasProcessed: duas.length,
        imagesProcessed: imagesProcessed,
      );
    } on BackupException {
      rethrow;
    } catch (e, st) {
      throw BackupException(
        'Failed to export library: $e',
        cause: e,
        stackTrace: st,
      );
    }
  }

  @override
  Future<BackupPreview> inspectBackup({required String zipPath}) async {
    final decoded = await _readAndDecodeArchive(zipPath);
    final manifest = decoded.manifest;

    final formatVersion = _readInt(manifest['formatVersion'], 'formatVersion');
    final createdAt = _readDateTime(manifest['createdAt'], 'createdAt');
    final categories = _readList(manifest['categories'], 'categories');
    final tags = _readList(manifest['tags'], 'tags');
    final duas = _readList(manifest['duas'], 'duas');
    final images = _readList(manifest['images'], 'images');

    final isCompatible =
        formatVersion >= 1 && formatVersion <= AppConstants.backupFormatVersion;
    final incompatibilityReason = isCompatible
        ? null
        : 'Unsupported backup format version: $formatVersion '
              '(supported: 1..${AppConstants.backupFormatVersion}).';

    final existingDuas = await _repository.getDuas(
      const DuaFilter(limit: 1000000),
    );
    final existingIds = existingDuas.map((d) => d.id).toSet();

    var duplicateCount = 0;
    for (final rawDua in duas) {
      if (rawDua is Map<String, dynamic>) {
        final id = rawDua['id'] as String?;
        if (id != null && existingIds.contains(id)) {
          duplicateCount++;
        }
      }
    }

    return BackupPreview(
      formatVersion: formatVersion,
      createdAt: createdAt,
      duaCount: duas.length,
      categoryCount: categories.length,
      tagCount: tags.length,
      imageCount: images.length,
      duplicateDuaCount: duplicateCount,
      isCompatible: isCompatible,
      incompatibilityReason: incompatibilityReason,
    );
  }

  @override
  Future<BackupResult> restoreBackup({
    required String zipPath,
    required RestoreMode mode,
  }) async {
    Directory? stagingDir;
    try {
      final decoded = await _readAndDecodeArchive(zipPath);
      final manifest = decoded.manifest;
      final archive = decoded.archive;

      final formatVersion = _readInt(
        manifest['formatVersion'],
        'formatVersion',
      );
      if (formatVersion < 1 ||
          formatVersion > AppConstants.backupFormatVersion) {
        throw BackupException(
          'Incompatible backup format version: $formatVersion',
        );
      }

      final categoriesJson = _readList(manifest['categories'], 'categories');
      final tagsJson = _readList(manifest['tags'], 'tags');
      final duasJson = _readList(manifest['duas'], 'duas');
      final imagesJson = _readList(manifest['images'], 'images');

      // Validate all image files & checksums BEFORE mutating repository state.
      final baseTemp = _tempDirectoryProvider?.call() ?? Directory.systemTemp;
      stagingDir = await baseTemp.createTemp('dua_restore_');

      final stagedImageFiles = <String, File>{};
      final imageMetaById = <String, Map<String, dynamic>>{};

      for (final rawImg in imagesJson) {
        if (rawImg is! Map<String, dynamic>) {
          throw const BackupException('Invalid image entry in manifest.json.');
        }
        final id = rawImg['id'] as String?;
        final archivePath = rawImg['archivePath'] as String?;
        final expectedChecksum = rawImg['checksumSha256'] as String?;

        if (id == null || id.isEmpty || archivePath == null) {
          throw const BackupException(
            'Image entry missing required id or archivePath.',
          );
        }

        final archiveFile = archive.findFile(archivePath);
        if (archiveFile == null) {
          throw BackupException(
            'Corrupt backup: missing image file $archivePath in archive.',
          );
        }

        final bytes = archiveFile.content as List<int>;
        if (expectedChecksum != null && expectedChecksum.isNotEmpty) {
          final actualChecksum = sha256.convert(bytes).toString();
          if (actualChecksum != expectedChecksum) {
            throw BackupException(
              'Corrupt backup: checksum mismatch for image $id.',
            );
          }
        }

        final stagedFile = File(
          p.join(stagingDir.path, p.basename(archivePath)),
        );
        await stagedFile.writeAsBytes(bytes, flush: true);
        stagedImageFiles[id] = stagedFile;
        imageMetaById[id] = rawImg;
      }

      // If replace mode, clear existing library after validation succeeds.
      if (mode == RestoreMode.replace) {
        final existingDuas = await _repository.getDuas(
          const DuaFilter(limit: 1000000),
        );
        for (final dua in existingDuas) {
          await _repository.deleteDua(dua.id);
        }
        final existingCategories = await _repository.getCategories();
        for (final cat in existingCategories) {
          await _repository.deleteCategory(cat.id);
        }
        final existingTags = await _repository.getTags();
        for (final tag in existingTags) {
          await _repository.deleteTag(tag.id);
        }
      }

      // Restore categories (map old ID -> resolved Category).
      final existingCategories = await _repository.getCategories();
      final categoryByName = <String, Category>{
        for (final c in existingCategories) c.name.toLowerCase(): c,
      };
      final categoryById = <String, Category>{};

      for (final rawCat in categoriesJson) {
        if (rawCat is! Map<String, dynamic>) continue;
        final oldId = rawCat['id'] as String?;
        final name = rawCat['name'] as String?;
        if (oldId == null || name == null || name.trim().isEmpty) continue;

        final existing = categoryByName[name.toLowerCase()];
        if (existing != null) {
          categoryById[oldId] = existing;
        } else {
          final created = await _repository.createCategory(name);
          categoryById[oldId] = created;
          categoryByName[name.toLowerCase()] = created;
        }
      }

      // Restore tags (map old ID -> resolved Tag).
      final existingTags = await _repository.getTags();
      final tagByName = <String, Tag>{
        for (final t in existingTags) t.name.toLowerCase(): t,
      };
      final tagById = <String, Tag>{};

      for (final rawTag in tagsJson) {
        if (rawTag is! Map<String, dynamic>) continue;
        final oldId = rawTag['id'] as String?;
        final name = rawTag['name'] as String?;
        if (oldId == null || name == null || name.trim().isEmpty) continue;

        final existing = tagByName[name.toLowerCase()];
        if (existing != null) {
          tagById[oldId] = existing;
        } else {
          final created = await _repository.createTag(name);
          tagById[oldId] = created;
          tagByName[name.toLowerCase()] = created;
        }
      }

      // Restore Duas.
      final currentDuas = await _repository.getDuas(
        const DuaFilter(limit: 1000000),
      );
      final existingDuaIds = currentDuas.map((d) => d.id).toSet();

      var duasProcessed = 0;
      var duasSkipped = 0;
      var imagesProcessed = 0;

      for (final rawDua in duasJson) {
        if (rawDua is! Map<String, dynamic>) {
          throw const BackupException('Invalid Dua entry in manifest.json.');
        }

        final duaId = rawDua['id'] as String?;
        if (duaId == null || duaId.isEmpty) {
          throw const BackupException('Dua entry missing required id.');
        }

        if (mode == RestoreMode.merge && existingDuaIds.contains(duaId)) {
          duasSkipped++;
          continue;
        }

        final duaSectionMap =
            rawDua['duaSection'] as Map<String, dynamic>? ??
            <String, dynamic>{};
        final meaningSectionMap =
            rawDua['meaningSection'] as Map<String, dynamic>? ??
            <String, dynamic>{};
        final benefitsSectionMap =
            rawDua['benefitsSection'] as Map<String, dynamic>? ??
            <String, dynamic>{};

        final duaImages = await _importSectionImages(
          imageIds: _extractImageIds(duaSectionMap['images']),
          duaId: duaId,
          section: DuaSectionType.dua,
          stagedImageFiles: stagedImageFiles,
          imageMetaById: imageMetaById,
        );
        final meaningImages = await _importSectionImages(
          imageIds: _extractImageIds(meaningSectionMap['images']),
          duaId: duaId,
          section: DuaSectionType.meaning,
          stagedImageFiles: stagedImageFiles,
          imageMetaById: imageMetaById,
        );
        final benefitsImages = await _importSectionImages(
          imageIds: _extractImageIds(benefitsSectionMap['images']),
          duaId: duaId,
          section: DuaSectionType.benefits,
          stagedImageFiles: stagedImageFiles,
          imageMetaById: imageMetaById,
        );

        imagesProcessed +=
            duaImages.length + meaningImages.length + benefitsImages.length;

        final categoryId = rawDua['categoryId'] as String?;
        final resolvedCategory = categoryId != null
            ? categoryById[categoryId]
            : null;

        final rawTagIds = rawDua['tagIds'] as List<dynamic>? ?? const [];
        final resolvedTags = <Tag>[
          for (final tid in rawTagIds)
            if (tid is String && tagById.containsKey(tid)) tagById[tid]!,
        ];

        final refMap = rawDua['reference'] as Map<String, dynamic>?;
        final reference = refMap == null
            ? null
            : DuaReference(
                source: refMap['source'] as String?,
                reference: refMap['reference'] as String?,
                collection: refMap['collection'] as String?,
                authenticityInfo: refMap['authenticityInfo'] as String?,
              );

        final dua = Dua(
          id: duaId,
          title: rawDua['title'] as String? ?? 'Untitled Dua',
          notes: rawDua['notes'] as String?,
          category: resolvedCategory,
          tags: resolvedTags,
          isFavorite: rawDua['isFavorite'] as bool? ?? false,
          duaSection: DuaImageSection(images: duaImages),
          meaningSection: DuaMixedSection(
            text: meaningSectionMap['text'] as String? ?? '',
            images: meaningImages,
          ),
          benefitsSection: DuaMixedSection(
            text: benefitsSectionMap['text'] as String? ?? '',
            images: benefitsImages,
          ),
          reference: reference,
          createdAt: _readDateTime(rawDua['createdAt'], 'dua.createdAt'),
          updatedAt: _readDateTime(rawDua['updatedAt'], 'dua.updatedAt'),
        );

        await _repository.createDua(dua);
        duasProcessed++;
      }

      return BackupResult(
        success: true,
        message:
            'Restored $duasProcessed Duas ($duasSkipped skipped) '
            'and $imagesProcessed images.',
        archivePath: zipPath,
        duasProcessed: duasProcessed,
        imagesProcessed: imagesProcessed,
        duasSkipped: duasSkipped,
      );
    } on BackupException {
      rethrow;
    } catch (e, st) {
      throw BackupException(
        'Failed to restore backup: $e',
        cause: e,
        stackTrace: st,
      );
    } finally {
      if (stagingDir != null && await stagingDir.exists()) {
        await stagingDir.delete(recursive: true);
      }
    }
  }

  Future<List<DuaImage>> _importSectionImages({
    required List<String> imageIds,
    required String duaId,
    required DuaSectionType section,
    required Map<String, File> stagedImageFiles,
    required Map<String, Map<String, dynamic>> imageMetaById,
  }) async {
    final imported = <DuaImage>[];
    for (var i = 0; i < imageIds.length; i++) {
      final imageId = imageIds[i];
      final stagedFile = stagedImageFiles[imageId];
      if (stagedFile == null) {
        throw BackupException('Missing staged image for id $imageId.');
      }
      final meta = imageMetaById[imageId];
      final displayOrder = (meta?['displayOrder'] as int?) ?? i;

      final duaImage = await _imageStorage.importImage(
        sourceFilePath: stagedFile.path,
        duaId: duaId,
        section: section,
        displayOrder: displayOrder,
      );
      imported.add(duaImage);
    }
    return imported;
  }

  List<String> _extractImageIds(dynamic rawImages) {
    if (rawImages is! List<dynamic>) return const <String>[];
    final ids = <String>[];
    for (final item in rawImages) {
      if (item is String) {
        ids.add(item);
      } else if (item is Map<String, dynamic> && item['id'] is String) {
        ids.add(item['id'] as String);
      }
    }
    return ids;
  }

  Map<String, dynamic> _duaToJson(Dua dua) {
    return <String, dynamic>{
      'id': dua.id,
      'title': dua.title,
      'notes': dua.notes,
      'categoryId': dua.category?.id,
      'tagIds': dua.tags.map((t) => t.id).toList(),
      'isFavorite': dua.isFavorite,
      'duaSection': <String, dynamic>{
        'images': dua.duaSection.images.map((img) => img.id).toList(),
      },
      'meaningSection': <String, dynamic>{
        'text': dua.meaningSection.text,
        'images': dua.meaningSection.images.map((img) => img.id).toList(),
      },
      'benefitsSection': <String, dynamic>{
        'text': dua.benefitsSection.text,
        'images': dua.benefitsSection.images.map((img) => img.id).toList(),
      },
      'reference': dua.reference == null
          ? null
          : <String, dynamic>{
              'source': dua.reference!.source,
              'reference': dua.reference!.reference,
              'collection': dua.reference!.collection,
              'authenticityInfo': dua.reference!.authenticityInfo,
            },
      'createdAt': dua.createdAt.toUtc().toIso8601String(),
      'updatedAt': dua.updatedAt.toUtc().toIso8601String(),
    };
  }

  Future<({Archive archive, Map<String, dynamic> manifest})>
  _readAndDecodeArchive(String zipPath) async {
    final file = File(zipPath);
    if (!await file.exists()) {
      throw BackupException('Backup file not found at $zipPath');
    }

    final List<int> bytes;
    try {
      bytes = await file.readAsBytes();
    } catch (e, st) {
      throw BackupException(
        'Failed to read backup file: $e',
        cause: e,
        stackTrace: st,
      );
    }

    final Archive archive;
    try {
      archive = ZipDecoder().decodeBytes(bytes, verify: true);
    } catch (e, st) {
      throw BackupException(
        'Invalid or corrupt ZIP archive: $e',
        cause: e,
        stackTrace: st,
      );
    }

    final manifestFile = archive.findFile(_manifestFileName);
    if (manifestFile == null) {
      throw const BackupException(
        'Invalid backup archive: missing manifest.json.',
      );
    }

    final Map<String, dynamic> manifest;
    try {
      final manifestStr = utf8.decode(manifestFile.content as List<int>);
      final decoded = jsonDecode(manifestStr);
      if (decoded is! Map<String, dynamic>) {
        throw const FormatException('manifest.json root must be a JSON object');
      }
      manifest = decoded;
    } catch (e, st) {
      throw BackupException(
        'Invalid manifest.json in backup archive: $e',
        cause: e,
        stackTrace: st,
      );
    }

    return (archive: archive, manifest: manifest);
  }

  int _readInt(dynamic value, String fieldName) {
    if (value is int) return value;
    throw BackupException('Invalid or missing integer field: $fieldName');
  }

  DateTime _readDateTime(dynamic value, String fieldName) {
    if (value is String) {
      final parsed = DateTime.tryParse(value);
      if (parsed != null) return parsed;
    }
    throw BackupException('Invalid or missing DateTime field: $fieldName');
  }

  List<dynamic> _readList(dynamic value, String fieldName) {
    if (value is List<dynamic>) return value;
    throw BackupException('Invalid or missing list field: $fieldName');
  }
}
