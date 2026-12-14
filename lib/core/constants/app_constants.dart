/// Application-wide constants.
abstract final class AppConstants {
  static const String appName = 'Dua Library';
  static const int databaseSchemaVersion = 1;
  static const int backupFormatVersion = 1;

  static const int defaultPageSize = 25;
  static const int thumbnailMaxDimension = 400;
  static const int thumbnailJpegQuality = 85;

  static const List<String> supportedImageExtensions = <String>[
    'jpg',
    'jpeg',
    'png',
    'webp',
    'heic',
    'heif',
  ];

  static const String imagesRootDirName = 'dua_images';
  static const String originalsDirName = 'originals';
  static const String thumbnailsDirName = 'thumbnails';
}
