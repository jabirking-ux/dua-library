export const APP_CONSTANTS = {
  appName: 'Dua Library',
  databaseName: 'dua_library.db',
  databaseSchemaVersion: 1,
  backupFormatVersion: 1,
  defaultPageSize: 25,
  thumbnailMaxDimension: 400,
  thumbnailQuality: 0.85,
  supportedImageExtensions: ['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif'] as const,
  imagesRootDirName: 'dua_images',
  originalsDirName: 'originals',
  thumbnailsDirName: 'thumbnails',
} as const;
