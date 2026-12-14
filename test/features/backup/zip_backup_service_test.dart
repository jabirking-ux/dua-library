import 'dart:convert';
import 'dart:io';

import 'package:archive/archive_io.dart';
import 'package:crypto/crypto.dart';
import 'package:dua_library/core/constants/app_constants.dart';
import 'package:dua_library/core/errors/app_exception.dart';
import 'package:dua_library/core/storage/image_storage_service.dart';
import 'package:dua_library/features/backup/data/zip_backup_service.dart';
import 'package:dua_library/features/backup/domain/backup_service.dart';
import 'package:dua_library/features/duas/domain/entities/dua.dart';
import 'package:dua_library/features/duas/domain/entities/dua_section.dart';
import 'package:dua_library/features/duas/domain/repositories/dua_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:path/path.dart' as p;

class InMemoryDuaRepository implements DuaRepository {
  final Map<String, Dua> duas = <String, Dua>{};
  final Map<String, Category> categories = <String, Category>{};
  final Map<String, Tag> tags = <String, Tag>{};
  int _counter = 0;

  @override
  Future<List<Dua>> getDuas(DuaFilter filter) async => duas.values.toList();

  @override
  Future<int> countDuas(DuaFilter filter) async => duas.length;

  @override
  Future<Dua?> getDuaById(String id) async => duas[id];

  @override
  Future<Dua> createDua(Dua dua) async {
    duas[dua.id] = dua;
    return dua;
  }

  @override
  Future<Dua> updateDua(Dua dua) async {
    duas[dua.id] = dua;
    return dua;
  }

  @override
  Future<void> deleteDua(String id) async {
    duas.remove(id);
  }

  @override
  Future<Dua> duplicateDua(String sourceId) async => throw UnimplementedError();

  @override
  Future<Dua> toggleFavorite(String id) async => throw UnimplementedError();

  @override
  Future<void> addImagesToSection({
    required String duaId,
    required DuaSectionType section,
    required List<DuaImage> images,
  }) async {}

  @override
  Future<void> reorderSectionImages({
    required String duaId,
    required DuaSectionType section,
    required List<String> orderedImageIds,
  }) async {}

  @override
  Future<void> removeImage(String imageId) async {}

  @override
  Future<List<String>> getAllReferencedImagePaths() async => const <String>[];

  @override
  Future<List<Category>> getCategories() async => categories.values.toList();

  @override
  Future<Category> createCategory(String name) async {
    final now = DateTime.now().toUtc();
    final cat = Category(
      id: 'cat-${++_counter}',
      name: name,
      createdAt: now,
      updatedAt: now,
    );
    categories[cat.id] = cat;
    return cat;
  }

  @override
  Future<Category> renameCategory(String id, String newName) async =>
      throw UnimplementedError();

  @override
  Future<void> deleteCategory(String id) async {
    categories.remove(id);
  }

  @override
  Future<List<Tag>> getTags() async => tags.values.toList();

  @override
  Future<Tag> createTag(String name) async {
    final tag = Tag(
      id: 'tag-${++_counter}',
      name: name,
      createdAt: DateTime.now().toUtc(),
    );
    tags[tag.id] = tag;
    return tag;
  }

  @override
  Future<void> deleteTag(String id) async {
    tags.remove(id);
  }
}

class TempImageStorageService implements ImageStorageService {
  TempImageStorageService(this.rootDir);

  final Directory rootDir;
  int _counter = 0;

  @override
  Future<DuaImage> importImage({
    required String sourceFilePath,
    required String duaId,
    required DuaSectionType section,
    required int displayOrder,
  }) async {
    final source = File(sourceFilePath);
    final bytes = await source.readAsBytes();
    final id = 'img-${++_counter}';
    final ext = p.extension(sourceFilePath);
    final dest = File(p.join(rootDir.path, '$id$ext'));
    await dest.parent.create(recursive: true);
    await dest.writeAsBytes(bytes, flush: true);

    return DuaImage(
      id: id,
      duaId: duaId,
      section: section,
      originalPath: dest.path,
      displayOrder: displayOrder,
      mimeType: 'image/png',
      fileSizeBytes: bytes.length,
      checksumSha256: sha256.convert(bytes).toString(),
      createdAt: DateTime.now().toUtc(),
    );
  }

  @override
  Future<List<DuaImage>> importImages({
    required List<String> sourceFilePaths,
    required String duaId,
    required DuaSectionType section,
    required int startingOrder,
  }) async => throw UnimplementedError();

  @override
  Future<DuaImage> duplicateStoredImage({
    required DuaImage source,
    required String targetDuaId,
  }) async => throw UnimplementedError();

  @override
  Future<void> deleteStoredImage(DuaImage image) async {}

  @override
  Future<bool> imageExists(String originalPath) async =>
      File(originalPath).exists();

  @override
  Future<int> cleanupOrphanedFiles(Set<String> referencedPaths) async => 0;
}

void main() {
  late Directory tempDir;
  late InMemoryDuaRepository repo;
  late TempImageStorageService imageStorage;
  late ZipBackupService service;

  setUp(() async {
    tempDir = await Directory.systemTemp.createTemp('zip_backup_test_');
    repo = InMemoryDuaRepository();
    imageStorage = TempImageStorageService(
      Directory(p.join(tempDir.path, 'images')),
    );
    service = ZipBackupService(
      repository: repo,
      imageStorage: imageStorage,
      tempDirectoryProvider: () => tempDir,
    );
  });

  tearDown(() async {
    if (await tempDir.exists()) {
      await tempDir.delete(recursive: true);
    }
  });

  Future<Dua> seedDua({
    required String id,
    required String title,
    Category? category,
    List<Tag> tags = const <Tag>[],
  }) async {
    final sampleImg = File(p.join(tempDir.path, 'src_$id.png'));
    await sampleImg.writeAsBytes(<int>[137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);
    final storedImg = await imageStorage.importImage(
      sourceFilePath: sampleImg.path,
      duaId: id,
      section: DuaSectionType.dua,
      displayOrder: 0,
    );
    final now = DateTime.now().toUtc();
    final dua = Dua(
      id: id,
      title: title,
      category: category,
      tags: tags,
      duaSection: DuaImageSection(images: <DuaImage>[storedImg]),
      meaningSection: const DuaMixedSection(text: 'Meaning text'),
      benefitsSection: const DuaMixedSection(text: 'Benefits text'),
      reference: const DuaReference(source: 'Hisn al-Muslim'),
      createdAt: now,
      updatedAt: now,
    );
    await repo.createDua(dua);
    return dua;
  }

  test(
    'exportLibrary and inspectBackup produce valid ZIP and preview',
    () async {
      final cat = await repo.createCategory('Morning');
      final tag = await repo.createTag('Daily');
      await seedDua(
        id: 'dua-1',
        title: 'Morning Dua',
        category: cat,
        tags: <Tag>[tag],
      );

      final zipPath = p.join(tempDir.path, 'backup.zip');
      final exportResult = await service.exportLibrary(
        destinationZipPath: zipPath,
      );

      expect(exportResult.success, isTrue);
      expect(exportResult.duasProcessed, 1);
      expect(exportResult.imagesProcessed, 1);
      expect(File(zipPath).existsSync(), isTrue);

      final preview = await service.inspectBackup(zipPath: zipPath);
      expect(preview.isCompatible, isTrue);
      expect(preview.formatVersion, AppConstants.backupFormatVersion);
      expect(preview.duaCount, 1);
      expect(preview.categoryCount, 1);
      expect(preview.tagCount, 1);
      expect(preview.imageCount, 1);
      expect(preview.duplicateDuaCount, 1);
    },
  );

  test(
    'restoreBackup merge mode skips existing Duas and adds new ones',
    () async {
      final cat = await repo.createCategory('Morning');
      await seedDua(id: 'dua-1', title: 'Dua 1', category: cat);
      await seedDua(id: 'dua-2', title: 'Dua 2', category: cat);

      final zipPath = p.join(tempDir.path, 'backup.zip');
      await service.exportLibrary(destinationZipPath: zipPath);

      // Remove dua-2 from repo so only dua-1 remains as a duplicate.
      await repo.deleteDua('dua-2');
      expect(repo.duas.length, 1);

      final result = await service.restoreBackup(
        zipPath: zipPath,
        mode: RestoreMode.merge,
      );

      expect(result.success, isTrue);
      expect(result.duasProcessed, 1);
      expect(result.duasSkipped, 1);
      expect(repo.duas.length, 2);
      expect(repo.duas.containsKey('dua-1'), isTrue);
      expect(repo.duas.containsKey('dua-2'), isTrue);
    },
  );

  test('restoreBackup replace mode replaces entire library', () async {
    await seedDua(id: 'dua-1', title: 'Backup Dua');
    final zipPath = p.join(tempDir.path, 'backup.zip');
    await service.exportLibrary(destinationZipPath: zipPath);

    // Mutate repo to have a different Dua.
    await repo.deleteDua('dua-1');
    await seedDua(id: 'dua-old', title: 'Old Dua');

    final result = await service.restoreBackup(
      zipPath: zipPath,
      mode: RestoreMode.replace,
    );

    expect(result.success, isTrue);
    expect(result.duasProcessed, 1);
    expect(repo.duas.containsKey('dua-old'), isFalse);
    expect(repo.duas.containsKey('dua-1'), isTrue);
  });

  test(
    'rejects corrupt ZIP and incompatible formatVersion without mutating',
    () async {
      await seedDua(id: 'dua-existing', title: 'Existing');

      final corruptZip = File(p.join(tempDir.path, 'corrupt.zip'));
      await corruptZip.writeAsBytes(<int>[1, 2, 3, 4, 5]);

      await expectLater(
        service.inspectBackup(zipPath: corruptZip.path),
        throwsA(isA<BackupException>()),
      );

      // Incompatible version
      final archive = Archive();
      final badManifest = utf8.encode(
        jsonEncode(<String, dynamic>{
          'formatVersion': 999,
          'createdAt': DateTime.now().toUtc().toIso8601String(),
          'categories': <dynamic>[],
          'tags': <dynamic>[],
          'duas': <dynamic>[],
          'images': <dynamic>[],
        }),
      );
      archive.addFile(
        ArchiveFile('manifest.json', badManifest.length, badManifest),
      );
      final badZipPath = p.join(tempDir.path, 'bad_version.zip');
      await File(badZipPath).writeAsBytes(ZipEncoder().encode(archive)!);

      final preview = await service.inspectBackup(zipPath: badZipPath);
      expect(preview.isCompatible, isFalse);

      await expectLater(
        service.restoreBackup(zipPath: badZipPath, mode: RestoreMode.replace),
        throwsA(isA<BackupException>()),
      );
      expect(repo.duas.containsKey('dua-existing'), isTrue);
    },
  );
}
