/// Identifies which of the three non-negotiable sections an image belongs to.
enum DuaSectionType {
  /// Section 1: The Dua (Images ONLY — never typed text).
  dua('dua'),

  /// Section 2: The Meaning (Images + typed text).
  meaning('meaning'),

  /// Section 3: The Benefits (Images + typed text).
  benefits('benefits');

  const DuaSectionType(this.storageKey);

  final String storageKey;

  static DuaSectionType fromStorageKey(String key) {
    return DuaSectionType.values.firstWhere(
      (e) => e.storageKey == key,
      orElse: () => throw ArgumentError.value(key, 'key', 'Unknown section'),
    );
  }
}

/// Persistent image record belonging to one of the three Dua sections.
class DuaImage {
  const DuaImage({
    required this.id,
    required this.duaId,
    required this.section,
    required this.originalPath,
    this.thumbnailPath,
    required this.displayOrder,
    required this.mimeType,
    required this.fileSizeBytes,
    this.width,
    this.height,
    required this.checksumSha256,
    required this.createdAt,
  });

  final String id;
  final String duaId;
  final DuaSectionType section;
  final String originalPath;
  final String? thumbnailPath;
  final int displayOrder;
  final String mimeType;
  final int fileSizeBytes;
  final int? width;
  final int? height;
  final String checksumSha256;
  final DateTime createdAt;

  DuaImage copyWith({
    String? id,
    String? duaId,
    DuaSectionType? section,
    String? originalPath,
    String? thumbnailPath,
    int? displayOrder,
    String? mimeType,
    int? fileSizeBytes,
    int? width,
    int? height,
    String? checksumSha256,
    DateTime? createdAt,
  }) {
    return DuaImage(
      id: id ?? this.id,
      duaId: duaId ?? this.duaId,
      section: section ?? this.section,
      originalPath: originalPath ?? this.originalPath,
      thumbnailPath: thumbnailPath ?? this.thumbnailPath,
      displayOrder: displayOrder ?? this.displayOrder,
      mimeType: mimeType ?? this.mimeType,
      fileSizeBytes: fileSizeBytes ?? this.fileSizeBytes,
      width: width ?? this.width,
      height: height ?? this.height,
      checksumSha256: checksumSha256 ?? this.checksumSha256,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}

/// Section 1: The Dua.
///
/// Enforces at the type level that The Dua contains images ONLY and NEVER
/// contains typed text, transliteration, or pronunciation fields.
class DuaImageSection {
  const DuaImageSection({this.images = const <DuaImage>[]});

  final List<DuaImage> images;

  bool get isEmpty => images.isEmpty;
  bool get isNotEmpty => images.isNotEmpty;

  DuaImageSection copyWith({List<DuaImage>? images}) {
    return DuaImageSection(images: images ?? this.images);
  }
}

/// Section 2 (The Meaning) and Section 3 (The Benefits).
///
/// Supports both multiple uploaded images and manually typed text
/// simultaneously.
class DuaMixedSection {
  const DuaMixedSection({
    this.text = '',
    this.images = const <DuaImage>[],
  });

  final String text;
  final List<DuaImage> images;

  bool get isEmpty => text.trim().isEmpty && images.isEmpty;
  bool get isNotEmpty => !isEmpty;

  DuaMixedSection copyWith({
    String? text,
    List<DuaImage>? images,
  }) {
    return DuaMixedSection(
      text: text ?? this.text,
      images: images ?? this.images,
    );
  }
}
