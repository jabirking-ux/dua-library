import 'package:drift/native.dart';
import 'package:dua_library/core/database/app_database.dart';
import 'package:dua_library/features/duas/data/drift_dua_repository.dart';
import 'package:dua_library/features/duas/domain/entities/dua.dart';
import 'package:dua_library/features/duas/domain/entities/dua_section.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  late AppDatabase db;
  late DriftDuaRepository repo;

  setUp(() {
    db = AppDatabase(NativeDatabase.memory());
    repo = DriftDuaRepository(db);
  });

  tearDown(() async {
    await db.close();
  });

  DuaImage makeImage({
    required String id,
    required String duaId,
    required DuaSectionType section,
    int order = 0,
    String? originalPath,
  }) {
    final now = DateTime.utc(2026, 1, 1);
    return DuaImage(
      id: id,
      duaId: duaId,
      section: section,
      originalPath: originalPath ?? 'images/${section.storageKey}/$id.png',
      thumbnailPath: 'thumbs/${section.storageKey}/$id.png',
      displayOrder: order,
      mimeType: 'image/png',
      fileSizeBytes: 1024,
      width: 800,
      height: 600,
      checksumSha256: 'sha256-$id',
      createdAt: now,
    );
  }

  Dua makeDua({
    required String id,
    required String title,
    Category? category,
    List<Tag> tags = const [],
    bool isFavorite = false,
    String meaningText = '',
    String benefitsText = '',
    List<DuaImage> duaImages = const [],
    List<DuaImage> meaningImages = const [],
    List<DuaImage> benefitsImages = const [],
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    final c = createdAt ?? DateTime.utc(2026, 1, 1);
    final u = updatedAt ?? c;
    return Dua(
      id: id,
      title: title,
      category: category,
      tags: tags,
      isFavorite: isFavorite,
      duaSection: DuaImageSection(images: duaImages),
      meaningSection: DuaMixedSection(text: meaningText, images: meaningImages),
      benefitsSection: DuaMixedSection(
        text: benefitsText,
        images: benefitsImages,
      ),
      createdAt: c,
      updatedAt: u,
    );
  }

  group('Three-section model & CRUD', () {
    test('persists Dua (images only), Meaning (text + images), Benefits (text + images)', () async {
      final dua = makeDua(
        id: 'dua-1',
        title: 'Morning Supplication',
        meaningText: 'O Allah, by Your grace we reach the morning.',
        benefitsText: 'Brings barakah at the start of the day.',
        duaImages: [
          makeImage(id: 'img-1', duaId: 'dua-1', section: DuaSectionType.dua),
        ],
        meaningImages: [
          makeImage(
            id: 'img-2',
            duaId: 'dua-1',
            section: DuaSectionType.meaning,
          ),
        ],
        benefitsImages: [
          makeImage(
            id: 'img-3',
            duaId: 'dua-1',
            section: DuaSectionType.benefits,
          ),
        ],
      );

      final created = await repo.createDua(dua);
      expect(created.id, 'dua-1');
      expect(created.duaSection.images.length, 1);
      expect(created.meaningSection.text, contains('grace'));
      expect(created.meaningSection.images.length, 1);
      expect(created.benefitsSection.text, contains('barakah'));
      expect(created.benefitsSection.images.length, 1);
    });

    test('updateDua, toggleFavorite, and deleteDua', () async {
      await repo.createDua(makeDua(id: 'dua-1', title: 'Initial'));

      final toggled = await repo.toggleFavorite('dua-1');
      expect(toggled.isFavorite, isTrue);

      final updated = await repo.updateDua(
        toggled.copyWith(
          title: 'Updated Title',
          meaningSection: const DuaMixedSection(text: 'Updated meaning'),
        ),
      );
      expect(updated.title, 'Updated Title');
      expect(updated.meaningSection.text, 'Updated meaning');

      await repo.deleteDua('dua-1');
      expect(await repo.getDuaById('dua-1'), isNull);
    });

    test(
      'duplicateDua clones metadata, text, and images with new IDs',
      () async {
        final cat = await repo.createCategory('Daily');
        final tag = await repo.createTag('Morning');
        final source = makeDua(
          id: 'dua-src',
          title: 'Travel Dua',
          category: cat,
          tags: [tag],
          isFavorite: true,
          meaningText: 'Glory to Him who subjected this to us.',
          benefitsText: 'Protection during travel.',
          duaImages: [
            makeImage(
              id: 'img-a',
              duaId: 'dua-src',
              section: DuaSectionType.dua,
            ),
          ],
        );
        await repo.createDua(source);

        final copy = await repo.duplicateDua('dua-src');
        expect(copy.id, isNot('dua-src'));
        expect(copy.title, 'Travel Dua (Copy)');
        expect(copy.isFavorite, isFalse);
        expect(copy.category?.id, cat.id);
        expect(copy.tags.map((t) => t.id), [tag.id]);
        expect(copy.meaningSection.text, source.meaningSection.text);
        expect(copy.benefitsSection.text, source.benefitsSection.text);
        expect(copy.duaSection.images.length, 1);
        expect(copy.duaSection.images.first.id, isNot('img-a'));
        expect(copy.duaSection.images.first.duaId, copy.id);
      },
    );
  });

  group('Category & Tag foreign key behavior', () {
    test(
      'deleting a category sets Dua.category to null without deleting Dua',
      () async {
        final cat = await repo.createCategory('Protection');
        await repo.createDua(
          makeDua(id: 'dua-1', title: 'Ayat', category: cat),
        );

        await repo.deleteCategory(cat.id);

        final fetched = await repo.getDuaById('dua-1');
        expect(fetched, isNotNull);
        expect(fetched!.category, isNull);
      },
    );

    test(
      'deleting a tag removes DuaTag association without deleting Dua',
      () async {
        final tag = await repo.createTag('Evening');
        await repo.createDua(
          makeDua(id: 'dua-1', title: 'Evening Dua', tags: [tag]),
        );

        await repo.deleteTag(tag.id);

        final fetched = await repo.getDuaById('dua-1');
        expect(fetched, isNotNull);
        expect(fetched!.tags, isEmpty);
      },
    );
  });

  group('Search, Filtering, Sorting & Pagination', () {
    test('searchQuery matches title, meaning, benefits, category, tag — NEVER image paths', () async {
      final cat = await repo.createCategory('Sleep');
      final tag = await repo.createTag('Sunnah');
      await repo.createDua(
        makeDua(
          id: 'dua-1',
          title: 'Before Sleeping',
          category: cat,
          tags: [tag],
          meaningText: 'In Your name I die and live.',
          benefitsText: 'Peaceful rest.',
          duaImages: [
            makeImage(
              id: 'img-secret',
              duaId: 'dua-1',
              section: DuaSectionType.dua,
              originalPath: 'images/dua/secret_image_token.png',
            ),
          ],
        ),
      );

      expect(
        (await repo.getDuas(const DuaFilter(searchQuery: 'sleeping'))).length,
        1,
      );
      expect(
        (await repo.getDuas(const DuaFilter(searchQuery: 'die and live')))
            .length,
        1,
      );
      expect(
        (await repo.getDuas(const DuaFilter(searchQuery: 'peaceful'))).length,
        1,
      );
      expect(
        (await repo.getDuas(const DuaFilter(searchQuery: 'sleep'))).length,
        1,
      );
      expect(
        (await repo.getDuas(const DuaFilter(searchQuery: 'sunnah'))).length,
        1,
      );

      // Must NEVER match image path
      expect(
        (await repo.getDuas(
          const DuaFilter(searchQuery: 'secret_image_token'),
        )),
        isEmpty,
      );
    });

    test('sorting and pagination work accurately', () async {
      await repo.createDua(
        makeDua(
          id: 'd1',
          title: 'Zeta',
          createdAt: DateTime.utc(2026, 1, 1),
          updatedAt: DateTime.utc(2026, 1, 3),
        ),
      );
      await repo.createDua(
        makeDua(
          id: 'd2',
          title: 'Alpha',
          createdAt: DateTime.utc(2026, 1, 2),
          updatedAt: DateTime.utc(2026, 1, 1),
        ),
      );
      await repo.createDua(
        makeDua(
          id: 'd3',
          title: 'Beta',
          createdAt: DateTime.utc(2026, 1, 3),
          updatedAt: DateTime.utc(2026, 1, 2),
        ),
      );

      final alpha = await repo.getDuas(
        const DuaFilter(sortOrder: DuaSortOrder.alphabetical),
      );
      expect(alpha.map((d) => d.id), ['d2', 'd3', 'd1']);

      final recentAdd = await repo.getDuas(
        const DuaFilter(sortOrder: DuaSortOrder.recentlyAdded),
      );
      expect(recentAdd.map((d) => d.id), ['d3', 'd2', 'd1']);

      final page2 = await repo.getDuas(
        const DuaFilter(
          sortOrder: DuaSortOrder.alphabetical,
          limit: 1,
          offset: 1,
        ),
      );
      expect(page2.map((d) => d.id), ['d3']);
      expect(await repo.countDuas(const DuaFilter()), 3);
    });
  });

  group('Image operations', () {
    test('addImagesToSection, reorderSectionImages, removeImage, getAllReferencedImagePaths', () async {
      await repo.createDua(makeDua(id: 'dua-1', title: 'Test'));

      await repo.addImagesToSection(
        duaId: 'dua-1',
        section: DuaSectionType.dua,
        images: [
          makeImage(
            id: 'i1',
            duaId: 'dua-1',
            section: DuaSectionType.dua,
            order: 0,
          ),
          makeImage(
            id: 'i2',
            duaId: 'dua-1',
            section: DuaSectionType.dua,
            order: 1,
          ),
        ],
      );

      await repo.reorderSectionImages(
        duaId: 'dua-1',
        section: DuaSectionType.dua,
        orderedImageIds: ['i2', 'i1'],
      );

      var fetched = await repo.getDuaById('dua-1');
      expect(fetched!.duaSection.images.map((i) => i.id), ['i2', 'i1']);

      final paths = await repo.getAllReferencedImagePaths();
      expect(paths.length, 4); // 2 originals + 2 thumbnails

      await repo.removeImage('i1');
      fetched = await repo.getDuaById('dua-1');
      expect(fetched!.duaSection.images.map((i) => i.id), ['i2']);
    });
  });
}
