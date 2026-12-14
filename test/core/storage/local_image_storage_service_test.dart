import 'dart:io';
import 'dart:typed_data';

import 'package:crypto/crypto.dart';
import 'package:dua_library/core/constants/app_constants.dart';
import 'package:dua_library/core/errors/app_exception.dart';
import 'package:dua_library/core/storage/local_image_storage_service.dart';
import 'package:dua_library/features/duas/domain/entities/dua_section.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart' as img;
import 'package:path/path.dart' as p;

void main() {
  late Directory tempRoot;
  late Directory sourceDir;
  late LocalImageStorageService service;

  Uint8List createTestPngBytes({int width = 800, int height = 600}) {
    final image = img.Image(width: width, height: height);
    img.fill(image, color: img.ColorRgb8(24, 119, 242));
    return Uint8List.fromList(img.encodePng(image));
  }

  Future<File> writeTempSourceFile(String name, List<int> bytes) async {
    final file = File(p.join(sourceDir.path, name));
    await file.writeAsBytes(bytes, flush: true);
    return file;
  }

  setUp(() async {
    tempRoot = await Directory.systemTemp.createTemp('dua_img_storage_test_');
    sourceDir = await Directory.systemTemp.createTemp('dua_img_source_test_');
    service = LocalImageStorageService(rootDirectoryProvider: () => tempRoot);
  });

  tearDown(() async {
    if (await tempRoot.exists()) {
      await tempRoot.delete(recursive: true);
    }
    if (await sourceDir.exists()) {
      await sourceDir.delete(recursive: true);
    }
  });

  group('LocalImageStorageService', () {
    test(
      'imports a single image, preserves exact bytes, and generates thumbnail',
      () async {
        final pngBytes = createTestPngBytes(width: 800, height: 600);
        final sourceFile = await writeTempSourceFile('sample.png', pngBytes);

        final result = await service.importImage(
          sourceFilePath: sourceFile.path,
          duaId: 'dua-1',
          section: DuaSectionType.dua,
          displayOrder: 0,
        );

        expect(result.duaId, 'dua-1');
        expect(result.section, DuaSectionType.dua);
        expect(result.displayOrder, 0);
        expect(result.mimeType, 'image/png');
        expect(result.fileSizeBytes, pngBytes.length);
        expect(result.width, 800);
        expect(result.height, 600);
        expect(result.checksumSha256, sha256.convert(pngBytes).toString());

        // Original file preservation (exact byte equality)
        final storedOriginal = File(result.originalPath);
        expect(await storedOriginal.exists(), isTrue);
        expect(await storedOriginal.readAsBytes(), equals(pngBytes));

        // Thumbnail generation (max 400px)
        expect(result.thumbnailPath, isNotNull);
        final storedThumb = File(result.thumbnailPath!);
        expect(await storedThumb.exists(), isTrue);
        final thumbImage = img.decodeJpg(await storedThumb.readAsBytes());
        expect(thumbImage, isNotNull);
        expect(thumbImage!.width, AppConstants.thumbnailMaxDimension);
        expect(thumbImage.height, 300);

        expect(await service.imageExists(result.originalPath), isTrue);
      },
    );

    test(
      'imports multiple images sequentially preserving displayOrder',
      () async {
        final bytes1 = createTestPngBytes(width: 200, height: 100);
        final bytes2 = createTestPngBytes(width: 100, height: 200);
        final file1 = await writeTempSourceFile('one.png', bytes1);
        final file2 = await writeTempSourceFile('two.png', bytes2);

        final results = await service.importImages(
          sourceFilePaths: [file1.path, file2.path],
          duaId: 'dua-2',
          section: DuaSectionType.meaning,
          startingOrder: 3,
        );

        expect(results, hasLength(2));
        expect(results[0].displayOrder, 3);
        expect(results[1].displayOrder, 4);
        expect(results[0].width, 200);
        expect(results[1].height, 200);
      },
    );

    test(
      'duplicates stored image to targetDuaId with new id and paths',
      () async {
        final pngBytes = createTestPngBytes(width: 500, height: 500);
        final sourceFile = await writeTempSourceFile('dup.png', pngBytes);

        final original = await service.importImage(
          sourceFilePath: sourceFile.path,
          duaId: 'dua-src',
          section: DuaSectionType.benefits,
          displayOrder: 1,
        );

        final duplicated = await service.duplicateStoredImage(
          source: original,
          targetDuaId: 'dua-target',
        );

        expect(duplicated.id, isNot(original.id));
        expect(duplicated.duaId, 'dua-target');
        expect(duplicated.section, DuaSectionType.benefits);
        expect(duplicated.originalPath, isNot(original.originalPath));
        expect(duplicated.thumbnailPath, isNot(original.thumbnailPath));
        expect(
          await File(duplicated.originalPath).readAsBytes(),
          equals(pngBytes),
        );
        expect(await File(duplicated.thumbnailPath!).exists(), isTrue);
      },
    );

    test('deletes stored original and thumbnail safely', () async {
      final pngBytes = createTestPngBytes(width: 120, height: 120);
      final sourceFile = await writeTempSourceFile('del.png', pngBytes);

      final stored = await service.importImage(
        sourceFilePath: sourceFile.path,
        duaId: 'dua-del',
        section: DuaSectionType.dua,
        displayOrder: 0,
      );

      expect(await service.imageExists(stored.originalPath), isTrue);
      await service.deleteStoredImage(stored);

      expect(await File(stored.originalPath).exists(), isFalse);
      expect(await File(stored.thumbnailPath!).exists(), isFalse);
      expect(await service.imageExists(stored.originalPath), isFalse);

      // Deleting again should not throw.
      await service.deleteStoredImage(stored);
    });

    test('throws NotFoundException for missing source file', () async {
      await expectLater(
        () => service.importImage(
          sourceFilePath: p.join(sourceDir.path, 'non_existent.png'),
          duaId: 'dua-missing',
          section: DuaSectionType.dua,
          displayOrder: 0,
        ),
        throwsA(isA<NotFoundException>()),
      );
    });

    test('throws ValidationException for unsupported file extension', () async {
      final badFile = await writeTempSourceFile('notes.txt', [1, 2, 3]);

      await expectLater(
        () => service.importImage(
          sourceFilePath: badFile.path,
          duaId: 'dua-bad-ext',
          section: DuaSectionType.dua,
          displayOrder: 0,
        ),
        throwsA(isA<ValidationException>()),
      );
    });

    test('handles corrupted image bytes gracefully without crashing', () async {
      final corruptBytes = Uint8List.fromList([0, 1, 2, 3, 4, 5, 6, 7]);
      final corruptFile = await writeTempSourceFile(
        'corrupt.png',
        corruptBytes,
      );

      final result = await service.importImage(
        sourceFilePath: corruptFile.path,
        duaId: 'dua-corrupt',
        section: DuaSectionType.dua,
        displayOrder: 0,
      );

      expect(result.thumbnailPath, isNull);
      expect(result.width, isNull);
      expect(result.height, isNull);
      expect(
        await File(result.originalPath).readAsBytes(),
        equals(corruptBytes),
      );
    });

    test('cleans up orphaned files not in referencedPaths', () async {
      final pngBytes = createTestPngBytes(width: 100, height: 100);
      final file1 = await writeTempSourceFile('keep.png', pngBytes);
      final file2 = await writeTempSourceFile('orphan.png', pngBytes);

      final kept = await service.importImage(
        sourceFilePath: file1.path,
        duaId: 'dua-keep',
        section: DuaSectionType.dua,
        displayOrder: 0,
      );
      final orphan = await service.importImage(
        sourceFilePath: file2.path,
        duaId: 'dua-orphan',
        section: DuaSectionType.dua,
        displayOrder: 1,
      );

      final deletedCount = await service.cleanupOrphanedFiles({
        kept.originalPath,
        kept.thumbnailPath!,
      });

      expect(deletedCount, 2);
      expect(await File(kept.originalPath).exists(), isTrue);
      expect(await File(kept.thumbnailPath!).exists(), isTrue);
      expect(await File(orphan.originalPath).exists(), isFalse);
      expect(await File(orphan.thumbnailPath!).exists(), isFalse);
    });
  });
}
