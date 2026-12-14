import 'dua_section.dart';

/// Optional religious reference metadata for a Dua.
/// Never auto-generated; strictly user-entered.
class DuaReference {
  const DuaReference({
    this.source,
    this.reference,
    this.collection,
    this.authenticityInfo,
  });

  final String? source;
  final String? reference;
  final String? collection;
  final String? authenticityInfo;

  bool get isEmpty =>
      (source == null || source!.trim().isEmpty) &&
      (reference == null || reference!.trim().isEmpty) &&
      (collection == null || collection!.trim().isEmpty) &&
      (authenticityInfo == null || authenticityInfo!.trim().isEmpty);

  DuaReference copyWith({
    String? source,
    String? reference,
    String? collection,
    String? authenticityInfo,
  }) {
    return DuaReference(
      source: source ?? this.source,
      reference: reference ?? this.reference,
      collection: collection ?? this.collection,
      authenticityInfo: authenticityInfo ?? this.authenticityInfo,
    );
  }
}

/// User-defined category for organizing Duas.
class Category {
  const Category({
    required this.id,
    required this.name,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String name;
  final DateTime createdAt;
  final DateTime updatedAt;

  Category copyWith({
    String? id,
    String? name,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return Category(
      id: id ?? this.id,
      name: name ?? this.name,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}

/// User-defined tag for cross-cutting Dua organization.
class Tag {
  const Tag({
    required this.id,
    required this.name,
    required this.createdAt,
  });

  final String id;
  final String name;
  final DateTime createdAt;

  Tag copyWith({
    String? id,
    String? name,
    DateTime? createdAt,
  }) {
    return Tag(
      id: id ?? this.id,
      name: name ?? this.name,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}

/// Core Dua aggregate with the exact three-section content model:
/// 1. [duaSection] — The Dua (images ONLY)
/// 2. [meaningSection] — The Meaning (images + typed text)
/// 3. [benefitsSection] — The Benefits (images + typed text)
class Dua {
  const Dua({
    required this.id,
    required this.title,
    this.notes,
    this.category,
    this.tags = const <Tag>[],
    this.isFavorite = false,
    required this.duaSection,
    required this.meaningSection,
    required this.benefitsSection,
    this.reference,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String title;
  final String? notes;
  final Category? category;
  final List<Tag> tags;
  final bool isFavorite;

  /// Section 1: The Dua (images ONLY).
  final DuaImageSection duaSection;

  /// Section 2: The Meaning (images + typed text).
  final DuaMixedSection meaningSection;

  /// Section 3: The Benefits (images + typed text).
  final DuaMixedSection benefitsSection;

  final DuaReference? reference;
  final DateTime createdAt;
  final DateTime updatedAt;

  Dua copyWith({
    String? id,
    String? title,
    String? notes,
    Category? category,
    bool clearCategory = false,
    List<Tag>? tags,
    bool? isFavorite,
    DuaImageSection? duaSection,
    DuaMixedSection? meaningSection,
    DuaMixedSection? benefitsSection,
    DuaReference? reference,
    DateTime? createdAt,
    DateTime? updatedAt,
  }) {
    return Dua(
      id: id ?? this.id,
      title: title ?? this.title,
      notes: notes ?? this.notes,
      category: clearCategory ? null : (category ?? this.category),
      tags: tags ?? this.tags,
      isFavorite: isFavorite ?? this.isFavorite,
      duaSection: duaSection ?? this.duaSection,
      meaningSection: meaningSection ?? this.meaningSection,
      benefitsSection: benefitsSection ?? this.benefitsSection,
      reference: reference ?? this.reference,
      createdAt: createdAt ?? this.createdAt,
      updatedAt: updatedAt ?? this.updatedAt,
    );
  }
}

/// Supported sort orders for Dua queries.
enum DuaSortOrder {
  recentlyAdded,
  recentlyUpdated,
  alphabetical,
}

/// Query filter for listing and searching Duas.
class DuaFilter {
  const DuaFilter({
    this.searchQuery,
    this.categoryId,
    this.tagIds = const <String>[],
    this.favoritesOnly = false,
    this.sortOrder = DuaSortOrder.recentlyUpdated,
    this.limit = 25,
    this.offset = 0,
  });

  final String? searchQuery;
  final String? categoryId;
  final List<String> tagIds;
  final bool favoritesOnly;
  final DuaSortOrder sortOrder;
  final int limit;
  final int offset;

  DuaFilter copyWith({
    String? searchQuery,
    String? categoryId,
    bool clearCategory = false,
    List<String>? tagIds,
    bool? favoritesOnly,
    DuaSortOrder? sortOrder,
    int? limit,
    int? offset,
  }) {
    return DuaFilter(
      searchQuery: searchQuery ?? this.searchQuery,
      categoryId: clearCategory ? null : (categoryId ?? this.categoryId),
      tagIds: tagIds ?? this.tagIds,
      favoritesOnly: favoritesOnly ?? this.favoritesOnly,
      sortOrder: sortOrder ?? this.sortOrder,
      limit: limit ?? this.limit,
      offset: offset ?? this.offset,
    );
  }
}
