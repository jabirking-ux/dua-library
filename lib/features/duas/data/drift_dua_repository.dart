import 'package:drift/drift.dart';
import 'package:uuid/uuid.dart';

import '../../../core/database/app_database.dart';
import '../domain/entities/dua.dart';
import '../domain/entities/dua_section.dart';
import '../domain/repositories/dua_repository.dart';

/// Drift-backed implementation of [DuaRepository].
class DriftDuaRepository implements DuaRepository {
  DriftDuaRepository(this._db, {Uuid? uuid}) : _uuid = uuid ?? const Uuid();

  final AppDatabase _db;
  final Uuid _uuid;

  @override
  Future<List<Dua>> getDuas(DuaFilter filter) async {
    final matchingIds = await _queryFilteredDuaIds(
      filter,
      applyPagination: true,
    );
    if (matchingIds.isEmpty) {
      return const <Dua>[];
    }
    return _hydrateDuasByIds(matchingIds);
  }

  @override
  Future<int> countDuas(DuaFilter filter) async {
    final matchingIds = await _queryFilteredDuaIds(
      filter,
      applyPagination: false,
    );
    return matchingIds.length;
  }

  @override
  Future<Dua?> getDuaById(String id) async {
    final row = await (_db.select(_db.duas)
          ..where((t) => t.id.equals(id)))
        .getSingleOrNull();
    if (row == null) {
      return null;
    }
    final hydrated = await _hydrateDuasByIds(<String>[id]);
    return hydrated.isEmpty ? null : hydrated.first;
  }

  @override
  Future<Dua> createDua(Dua dua) async {
    return _db.transaction(() async {
      await _db.into(_db.duas).insert(_toDuaCompanion(dua));
      await _replaceDuaTags(dua.id, dua.tags);
      await _replaceAllDuaImages(dua);
      return (await getDuaById(dua.id))!;
    });
  }

  @override
  Future<Dua> updateDua(Dua dua) async {
    return _db.transaction(() async {
      await (_db.update(_db.duas)..where((t) => t.id.equals(dua.id)))
          .write(_toDuaCompanion(dua));
      await _replaceDuaTags(dua.id, dua.tags);
      await _replaceAllDuaImages(dua);
      return (await getDuaById(dua.id))!;
    });
  }

  @override
  Future<void> deleteDua(String id) async {
    await (_db.delete(_db.duas)..where((t) => t.id.equals(id))).go();
  }

  @override
  Future<Dua> duplicateDua(String sourceId) async {
    final source = await getDuaById(sourceId);
    if (source == null) {
      throw StateError('Cannot duplicate Dua: "$sourceId" not found.');
    }

    final now = DateTime.now().toUtc();
    final newDuaId = _uuid.v4();

    List<DuaImage> cloneImages(List<DuaImage> images) {
      return images
          .map(
            (img) => img.copyWith(
              id: _uuid.v4(),
              duaId: newDuaId,
              createdAt: now,
            ),
          )
          .toList();
    }

    final duplicated = Dua(
      id: newDuaId,
      title: '${source.title} (Copy)',
      notes: source.notes,
      category: source.category,
      tags: source.tags,
      isFavorite: false,
      duaSection: DuaImageSection(
        images: cloneImages(source.duaSection.images),
      ),
      meaningSection: DuaMixedSection(
        text: source.meaningSection.text,
        images: cloneImages(source.meaningSection.images),
      ),
      benefitsSection: DuaMixedSection(
        text: source.benefitsSection.text,
        images: cloneImages(source.benefitsSection.images),
      ),
      reference: source.reference,
      createdAt: now,
      updatedAt: now,
    );

    return createDua(duplicated);
  }

  @override
  Future<Dua> toggleFavorite(String id) async {
    final existing = await getDuaById(id);
    if (existing == null) {
      throw StateError('Cannot toggle favorite: Dua "$id" not found.');
    }

    final now = DateTime.now().toUtc();
    await (_db.update(_db.duas)..where((t) => t.id.equals(id))).write(
      DuasCompanion(
        isFavorite: Value(!existing.isFavorite),
        updatedAt: Value(now),
      ),
    );
    return (await getDuaById(id))!;
  }

  @override
  Future<void> addImagesToSection({
    required String duaId,
    required DuaSectionType section,
    required List<DuaImage> images,
  }) async {
    if (images.isEmpty) {
      return;
    }

    await _db.transaction(() async {
      final existingRows = await (_db.select(_db.duaImages)
            ..where(
              (t) =>
                  t.duaId.equals(duaId) &
                  t.section.equals(section.storageKey),
            )
            ..orderBy([(t) => OrderingTerm.asc(t.displayOrder)]))
          .get();

      var nextOrder = existingRows.isEmpty
          ? 0
          : existingRows.last.displayOrder + 1;

      await _db.batch((batch) {
        for (final image in images) {
          batch.insert(
            _db.duaImages,
            DuaImagesCompanion.insert(
              id: image.id,
              duaId: duaId,
              section: section.storageKey,
              originalPath: image.originalPath,
              thumbnailPath: Value(image.thumbnailPath),
              displayOrder: nextOrder++,
              mimeType: image.mimeType,
              fileSizeBytes: image.fileSizeBytes,
              width: Value(image.width),
              height: Value(image.height),
              checksumSha256: image.checksumSha256,
              createdAt: image.createdAt,
            ),
          );
        }
      });

      await (_db.update(_db.duas)..where((t) => t.id.equals(duaId))).write(
        DuasCompanion(updatedAt: Value(DateTime.now().toUtc())),
      );
    });
  }

  @override
  Future<void> reorderSectionImages({
    required String duaId,
    required DuaSectionType section,
    required List<String> orderedImageIds,
  }) async {
    await _db.transaction(() async {
      for (var i = 0; i < orderedImageIds.length; i++) {
        await (_db.update(_db.duaImages)
              ..where(
                (t) =>
                    t.id.equals(orderedImageIds[i]) &
                    t.duaId.equals(duaId) &
                    t.section.equals(section.storageKey),
              ))
            .write(DuaImagesCompanion(displayOrder: Value(i)));
      }
      await (_db.update(_db.duas)..where((t) => t.id.equals(duaId))).write(
        DuasCompanion(updatedAt: Value(DateTime.now().toUtc())),
      );
    });
  }

  @override
  Future<void> removeImage(String imageId) async {
    await (_db.delete(_db.duaImages)..where((t) => t.id.equals(imageId))).go();
  }

  @override
  Future<List<String>> getAllReferencedImagePaths() async {
    final rows = await _db.select(_db.duaImages).get();
    final paths = <String>{};
    for (final row in rows) {
      paths.add(row.originalPath);
      if (row.thumbnailPath != null && row.thumbnailPath!.isNotEmpty) {
        paths.add(row.thumbnailPath!);
      }
    }
    return paths.toList(growable: false);
  }

  @override
  Future<List<Category>> getCategories() async {
    final rows = await (_db.select(_db.categories)
          ..orderBy([(t) => OrderingTerm.asc(t.name)]))
        .get();
    return rows.map(_toCategory).toList(growable: false);
  }

  @override
  Future<Category> createCategory(String name) async {
    final trimmed = name.trim();
    final now = DateTime.now().toUtc();
    final id = _uuid.v4();
    await _db.into(_db.categories).insert(
          CategoriesCompanion.insert(
            id: id,
            name: trimmed,
            createdAt: now,
            updatedAt: now,
          ),
        );
    return Category(
      id: id,
      name: trimmed,
      createdAt: now,
      updatedAt: now,
    );
  }

  @override
  Future<Category> renameCategory(String id, String newName) async {
    final trimmed = newName.trim();
    final now = DateTime.now().toUtc();
    await (_db.update(_db.categories)..where((t) => t.id.equals(id))).write(
      CategoriesCompanion(
        name: Value(trimmed),
        updatedAt: Value(now),
      ),
    );
    final row = await (_db.select(_db.categories)
          ..where((t) => t.id.equals(id)))
        .getSingle();
    return _toCategory(row);
  }

  @override
  Future<void> deleteCategory(String id) async {
    await (_db.delete(_db.categories)..where((t) => t.id.equals(id))).go();
  }

  @override
  Future<List<Tag>> getTags() async {
    final rows = await (_db.select(_db.tags)
          ..orderBy([(t) => OrderingTerm.asc(t.name)]))
        .get();
    return rows.map(_toTag).toList(growable: false);
  }

  @override
  Future<Tag> createTag(String name) async {
    final trimmed = name.trim();
    final now = DateTime.now().toUtc();
    final id = _uuid.v4();
    await _db.into(_db.tags).insert(
          TagsCompanion.insert(
            id: id,
            name: trimmed,
            createdAt: now,
          ),
        );
    return Tag(id: id, name: trimmed, createdAt: now);
  }

  @override
  Future<void> deleteTag(String id) async {
    await (_db.delete(_db.tags)..where((t) => t.id.equals(id))).go();
  }

  // ---------------------------------------------------------------------------
  // Internal helpers
  // ---------------------------------------------------------------------------

  Future<List<String>> _queryFilteredDuaIds(
    DuaFilter filter, {
    required bool applyPagination,
  }) async {
    final whereClauses = <String>[];
    final variables = <Variable<Object>>[];

    if (filter.favoritesOnly) {
      whereClauses.add('d.is_favorite = 1');
    }

    if (filter.categoryId != null && filter.categoryId!.isNotEmpty) {
      whereClauses.add('d.category_id = ?');
      variables.add(Variable.withString(filter.categoryId!));
    }

    if (filter.tagIds.isNotEmpty) {
      final placeholders =
          List<String>.filled(filter.tagIds.length, '?').join(', ');
      whereClauses.add(
        'EXISTS (SELECT 1 FROM dua_tags dt '
        'WHERE dt.dua_id = d.id AND dt.tag_id IN ($placeholders))',
      );
      for (final tagId in filter.tagIds) {
        variables.add(Variable.withString(tagId));
      }
    }

    final queryText = filter.searchQuery?.trim();
    if (queryText != null && queryText.isNotEmpty) {
      // Search ONLY title, meaning_text, benefits_text, category name, and tag
      // names. NEVER search image paths or image contents.
      final pattern = '%${queryText.toLowerCase()}%';
      whereClauses.add(
        '('
        'LOWER(d.title) LIKE ? '
        'OR LOWER(d.meaning_text) LIKE ? '
        'OR LOWER(d.benefits_text) LIKE ? '
        'OR LOWER(COALESCE(c.name, \'\')) LIKE ? '
        'OR EXISTS ('
        '  SELECT 1 FROM dua_tags dt2 '
        '  INNER JOIN tags t2 ON t2.id = dt2.tag_id '
        '  WHERE dt2.dua_id = d.id AND LOWER(t2.name) LIKE ?'
        ')'
        ')',
      );
      for (var i = 0; i < 5; i++) {
        variables.add(Variable.withString(pattern));
      }
    }

    final whereSql =
        whereClauses.isEmpty ? '' : 'WHERE ${whereClauses.join(' AND ')}';

    final orderBySql = switch (filter.sortOrder) {
      DuaSortOrder.recentlyAdded => 'ORDER BY d.created_at DESC, d.id ASC',
      DuaSortOrder.recentlyUpdated => 'ORDER BY d.updated_at DESC, d.id ASC',
      DuaSortOrder.alphabetical => 'ORDER BY LOWER(d.title) ASC, d.id ASC',
    };

    final paginationSql = applyPagination ? 'LIMIT ? OFFSET ?' : '';
    if (applyPagination) {
      variables.add(Variable.withInt(filter.limit));
      variables.add(Variable.withInt(filter.offset));
    }

    final sql = '''
      SELECT d.id
      FROM duas d
      LEFT JOIN categories c ON c.id = d.category_id
      $whereSql
      $orderBySql
      $paginationSql
    ''';

    final rows = await _db.customSelect(sql, variables: variables).get();
    return rows.map((r) => r.read<String>('id')).toList(growable: false);
  }

  Future<List<Dua>> _hydrateDuasByIds(List<String> orderedIds) async {
    final duaRows = await (_db.select(_db.duas)
          ..where((t) => t.id.isIn(orderedIds)))
        .get();
    final duaMap = <String, DuaRow>{for (final r in duaRows) r.id: r};

    final categoryIds = duaRows
        .map((r) => r.categoryId)
        .whereType<String>()
        .toSet()
        .toList(growable: false);
    final categoryMap = <String, Category>{};
    if (categoryIds.isNotEmpty) {
      final catRows = await (_db.select(_db.categories)
            ..where((t) => t.id.isIn(categoryIds)))
          .get();
      for (final c in catRows) {
        categoryMap[c.id] = _toCategory(c);
      }
    }

    final duaTagRows = await (_db.select(_db.duaTags)
          ..where((t) => t.duaId.isIn(orderedIds)))
        .get();
    final tagIds = duaTagRows.map((r) => r.tagId).toSet().toList();
    final tagMap = <String, Tag>{};
    if (tagIds.isNotEmpty) {
      final tagRows = await (_db.select(_db.tags)
            ..where((t) => t.id.isIn(tagIds)))
          .get();
      for (final t in tagRows) {
        tagMap[t.id] = _toTag(t);
      }
    }
    final tagsByDua = <String, List<Tag>>{};
    for (final dt in duaTagRows) {
      final tag = tagMap[dt.tagId];
      if (tag != null) {
        tagsByDua.putIfAbsent(dt.duaId, () => <Tag>[]).add(tag);
      }
    }

    final imageRows = await (_db.select(_db.duaImages)
          ..where((t) => t.duaId.isIn(orderedIds))
          ..orderBy([(t) => OrderingTerm.asc(t.displayOrder)]))
        .get();
    final imagesByDua = <String, Map<DuaSectionType, List<DuaImage>>>{};
    for (final img in imageRows) {
      final sectionType = DuaSectionType.fromStorageKey(img.section);
      imagesByDua
          .putIfAbsent(img.duaId, () => <DuaSectionType, List<DuaImage>>{})
          .putIfAbsent(sectionType, () => <DuaImage>[])
          .add(_toDuaImage(img));
    }

    final results = <Dua>[];
    for (final id in orderedIds) {
      final row = duaMap[id];
      if (row == null) continue;

      final sectionMap = imagesByDua[id] ?? const {};
      final ref = DuaReference(
        source: row.referenceSource,
        reference: row.referenceDetail,
        collection: row.referenceCollection,
        authenticityInfo: row.referenceAuthenticity,
      );

      results.add(
        Dua(
          id: row.id,
          title: row.title,
          notes: row.notes,
          category:
              row.categoryId != null ? categoryMap[row.categoryId!] : null,
          tags: tagsByDua[id] ?? const <Tag>[],
          isFavorite: row.isFavorite,
          duaSection: DuaImageSection(
            images: sectionMap[DuaSectionType.dua] ?? const <DuaImage>[],
          ),
          meaningSection: DuaMixedSection(
            text: row.meaningText,
            images: sectionMap[DuaSectionType.meaning] ?? const <DuaImage>[],
          ),
          benefitsSection: DuaMixedSection(
            text: row.benefitsText,
            images: sectionMap[DuaSectionType.benefits] ?? const <DuaImage>[],
          ),
          reference: ref.isEmpty ? null : ref,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        ),
      );
    }

    return results;
  }

  Future<void> _replaceDuaTags(String duaId, List<Tag> tags) async {
    await (_db.delete(_db.duaTags)..where((t) => t.duaId.equals(duaId))).go();
    if (tags.isEmpty) return;

    await _db.batch((batch) {
      for (final tag in tags) {
        batch.insert(
          _db.duaTags,
          DuaTagsCompanion.insert(duaId: duaId, tagId: tag.id),
          mode: InsertMode.insertOrIgnore,
        );
      }
    });
  }

  Future<void> _replaceAllDuaImages(Dua dua) async {
    await (_db.delete(_db.duaImages)..where((t) => t.duaId.equals(dua.id)))
        .go();

    final allImages = <DuaImage>[
      ...dua.duaSection.images,
      ...dua.meaningSection.images,
      ...dua.benefitsSection.images,
    ];
    if (allImages.isEmpty) return;

    await _db.batch((batch) {
      for (final image in allImages) {
        batch.insert(
          _db.duaImages,
          DuaImagesCompanion.insert(
            id: image.id,
            duaId: dua.id,
            section: image.section.storageKey,
            originalPath: image.originalPath,
            thumbnailPath: Value(image.thumbnailPath),
            displayOrder: image.displayOrder,
            mimeType: image.mimeType,
            fileSizeBytes: image.fileSizeBytes,
            width: Value(image.width),
            height: Value(image.height),
            checksumSha256: image.checksumSha256,
            createdAt: image.createdAt,
          ),
        );
      }
    });
  }

  DuasCompanion _toDuaCompanion(Dua dua) {
    return DuasCompanion(
      id: Value(dua.id),
      title: Value(dua.title),
      notes: Value(dua.notes),
      categoryId: Value(dua.category?.id),
      isFavorite: Value(dua.isFavorite),
      meaningText: Value(dua.meaningSection.text),
      benefitsText: Value(dua.benefitsSection.text),
      referenceSource: Value(dua.reference?.source),
      referenceDetail: Value(dua.reference?.reference),
      referenceCollection: Value(dua.reference?.collection),
      referenceAuthenticity: Value(dua.reference?.authenticityInfo),
      createdAt: Value(dua.createdAt),
      updatedAt: Value(dua.updatedAt),
    );
  }

  Category _toCategory(CategoryRow row) {
    return Category(
      id: row.id,
      name: row.name,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    );
  }

  Tag _toTag(TagRow row) {
    return Tag(
      id: row.id,
      name: row.name,
      createdAt: row.createdAt,
    );
  }

  DuaImage _toDuaImage(DuaImageRow row) {
    return DuaImage(
      id: row.id,
      duaId: row.duaId,
      section: DuaSectionType.fromStorageKey(row.section),
      originalPath: row.originalPath,
      thumbnailPath: row.thumbnailPath,
      displayOrder: row.displayOrder,
      mimeType: row.mimeType,
      fileSizeBytes: row.fileSizeBytes,
      width: row.width,
      height: row.height,
      checksumSha256: row.checksumSha256,
      createdAt: row.createdAt,
    );
  }
}
