import * as FileSystem from 'expo-file-system';
import JSZip from 'jszip';

import { BackupError } from '@/core/errors/AppError';
import type {
  Category,
  Dua,
  DuaImage,
  Tag,
} from '@/features/duas/types/dua';
import { APP_CONSTANTS } from '@/shared/constants/appConstants';

export interface BackupManifest {
  formatVersion: number;
  createdAt: string;
  categories: Category[];
  tags: Tag[];
  duas: Dua[];
}

export interface BackupInspectionResult {
  formatVersion: number;
  createdAt: string;
  duaCount: number;
  categoryCount: number;
  tagCount: number;
  imageCount: number;
  duplicateDuaIds: string[];
  duplicateCount: number;
  newDuaCount: number;
}

export interface ExportBackupResult {
  destinationZipUri: string;
  duaCount: number;
  categoryCount: number;
  tagCount: number;
  imageCount: number;
}

export interface RestoreBackupResult {
  mode: 'merge' | 'replace';
  restoredDuaCount: number;
  skippedDuaCount: number;
  restoredCategoryCount: number;
  restoredTagCount: number;
  restoredImageCount: number;
}

export interface BackupRepository {
  getAllDuas(): Promise<Dua[]>;
  getAllCategories(): Promise<Category[]>;
  getAllTags(): Promise<Tag[]>;
  mergeBackupData(data: {
    categories: Category[];
    tags: Tag[];
    duas: Dua[];
  }): Promise<void>;
  replaceBackupData(data: {
    categories: Category[];
    tags: Tag[];
    duas: Dua[];
  }): Promise<void>;
}

export interface ZipBackupServiceDependencies {
  repository: BackupRepository;
  originalsDirUri?: string;
  computeSha256?: (base64Data: string) => Promise<string>;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

function getImageExtension(image: DuaImage): string {
  const uriMatch = /\.([a-zA-Z0-9]+)(?:\?.*)?$/.exec(image.originalUri);
  if (uriMatch?.[1]) {
    const ext = uriMatch[1].toLowerCase();
    if (
      (APP_CONSTANTS.supportedImageExtensions as readonly string[]).includes(
        ext,
      )
    ) {
      return ext;
    }
  }

  const mimeExt = MIME_TO_EXT[image.mimeType.toLowerCase()];
  if (mimeExt) {
    return mimeExt;
  }

  return 'jpg';
}

function collectDuaImages(dua: Dua): DuaImage[] {
  return [
    ...dua.duaSection.images,
    ...dua.meaningSection.images,
    ...dua.benefitsSection.images,
  ];
}

function validateManifest(raw: unknown): BackupManifest {
  if (typeof raw !== 'object' || raw === null) {
    throw new BackupError('Invalid manifest.json: expected a JSON object.');
  }

  const obj = raw as Record<string, unknown>;

  if (typeof obj.formatVersion !== 'number') {
    throw new BackupError(
      'Invalid manifest.json: missing or invalid formatVersion.',
    );
  }

  if (obj.formatVersion !== APP_CONSTANTS.backupFormatVersion) {
    throw new BackupError(
      `Incompatible backup formatVersion ${obj.formatVersion}. Expected ${APP_CONSTANTS.backupFormatVersion}.`,
    );
  }

  if (typeof obj.createdAt !== 'string') {
    throw new BackupError('Invalid manifest.json: missing createdAt.');
  }

  if (
    !Array.isArray(obj.categories) ||
    !Array.isArray(obj.tags) ||
    !Array.isArray(obj.duas)
  ) {
    throw new BackupError(
      'Invalid manifest.json: categories, tags, and duas must be arrays.',
    );
  }

  return {
    formatVersion: obj.formatVersion,
    createdAt: obj.createdAt,
    categories: obj.categories as Category[],
    tags: obj.tags as Tag[],
    duas: obj.duas as Dua[],
  };
}

export class ZipBackupService {
  private readonly repository: BackupRepository;
  private readonly originalsDirUri: string;
  private readonly computeSha256?: (base64Data: string) => Promise<string>;

  constructor(deps: ZipBackupServiceDependencies) {
    this.repository = deps.repository;
    const baseDocDir = FileSystem.documentDirectory ?? 'file:///documents/';
    this.originalsDirUri =
      deps.originalsDirUri ??
      `${baseDocDir}${APP_CONSTANTS.imagesRootDirName}/${APP_CONSTANTS.originalsDirName}/`;
    this.computeSha256 = deps.computeSha256;
  }

  async exportLibrary(destinationZipUri: string): Promise<ExportBackupResult> {
    try {
      const [categories, tags, duas] = await Promise.all([
        this.repository.getAllCategories(),
        this.repository.getAllTags(),
        this.repository.getAllDuas(),
      ]);

      const manifest: BackupManifest = {
        formatVersion: APP_CONSTANTS.backupFormatVersion,
        createdAt: new Date().toISOString(),
        categories,
        tags,
        duas,
      };

      const zip = new JSZip();
      zip.file('manifest.json', JSON.stringify(manifest, null, 2));

      const imagesFolder = zip.folder('images');
      if (!imagesFolder) {
        throw new BackupError('Failed to create images folder in ZIP archive.');
      }

      const seenImageIds = new Set<string>();
      let imageCount = 0;

      for (const dua of duas) {
        const images = collectDuaImages(dua);
        for (const image of images) {
          if (seenImageIds.has(image.id)) {
            continue;
          }
          seenImageIds.add(image.id);

          const base64Data = await FileSystem.readAsStringAsync(
            image.originalUri,
            {
              encoding: FileSystem.EncodingType.Base64,
            },
          );

          const ext = getImageExtension(image);
          imagesFolder.file(`${image.id}.${ext}`, base64Data, {
            base64: true,
          });
          imageCount += 1;
        }
      }

      const zipBase64 = await zip.generateAsync({ type: 'base64' });
      await FileSystem.writeAsStringAsync(destinationZipUri, zipBase64, {
        encoding: FileSystem.EncodingType.Base64,
      });

      return {
        destinationZipUri,
        duaCount: duas.length,
        categoryCount: categories.length,
        tagCount: tags.length,
        imageCount,
      };
    } catch (error) {
      if (error instanceof BackupError) {
        throw error;
      }
      throw new BackupError(
        `Failed to export library backup: ${error instanceof Error ? error.message : String(error)}`,
        error,
      );
    }
  }

  async inspectBackup(zipUri: string): Promise<BackupInspectionResult> {
    const { manifest } = await this.loadAndValidateZip(zipUri);
    const existingDuas = await this.repository.getAllDuas();
    const existingDuaIds = new Set(existingDuas.map((d) => d.id));

    const duplicateDuaIds = manifest.duas
      .filter((d) => existingDuaIds.has(d.id))
      .map((d) => d.id);

    const uniqueImageIds = new Set<string>();
    for (const dua of manifest.duas) {
      for (const img of collectDuaImages(dua)) {
        uniqueImageIds.add(img.id);
      }
    }

    return {
      formatVersion: manifest.formatVersion,
      createdAt: manifest.createdAt,
      duaCount: manifest.duas.length,
      categoryCount: manifest.categories.length,
      tagCount: manifest.tags.length,
      imageCount: uniqueImageIds.size,
      duplicateDuaIds,
      duplicateCount: duplicateDuaIds.length,
      newDuaCount: manifest.duas.length - duplicateDuaIds.length,
    };
  }

  async restoreBackup(
    zipUri: string,
    mode: 'merge' | 'replace',
  ): Promise<RestoreBackupResult> {
    const { zip, manifest } = await this.loadAndValidateZip(zipUri);

    const existingDuas = await this.repository.getAllDuas();
    const existingDuaIds = new Set(existingDuas.map((d) => d.id));

    const duasToRestore =
      mode === 'merge'
        ? manifest.duas.filter((d) => !existingDuaIds.has(d.id))
        : manifest.duas;

    const skippedDuaCount = manifest.duas.length - duasToRestore.length;

    // 1. Validate image integrity in memory BEFORE writing any files or committing
    const validatedImages = new Map<
      string,
      { ext: string; base64Data: string; targetUri: string }
    >();

    for (const dua of duasToRestore) {
      for (const image of collectDuaImages(dua)) {
        if (validatedImages.has(image.id)) {
          continue;
        }

        const ext = getImageExtension(image);
        const archivePath = `images/${image.id}.${ext}`;
        const zipEntry = zip.file(archivePath);

        if (!zipEntry) {
          throw new BackupError(
            `Backup integrity check failed: missing image ${archivePath}.`,
          );
        }

        const base64Data = await zipEntry.async('base64');
        if (!base64Data || base64Data.length === 0) {
          throw new BackupError(
            `Backup integrity check failed: empty image data for ${archivePath}.`,
          );
        }

        if (this.computeSha256 && image.checksumSha256) {
          const actualHash = await this.computeSha256(base64Data);
          if (actualHash !== image.checksumSha256) {
            throw new BackupError(
              `Backup integrity check failed: checksum mismatch for ${archivePath}.`,
            );
          }
        }

        const targetUri = `${this.originalsDirUri}${image.id}.${ext}`;
        validatedImages.set(image.id, { ext, base64Data, targetUri });
      }
    }

    // 2. Write validated images to disk, tracking written URIs for rollback on failure
    const writtenUris: string[] = [];
    try {
      if (validatedImages.size > 0) {
        await FileSystem.makeDirectoryAsync(this.originalsDirUri, {
          intermediates: true,
        });
      }

      for (const [, entry] of validatedImages) {
        await FileSystem.writeAsStringAsync(entry.targetUri, entry.base64Data, {
          encoding: FileSystem.EncodingType.Base64,
        });
        writtenUris.push(entry.targetUri);
      }

      // Rewrite image originalUri to restored local path
      const remappedDuas: Dua[] = duasToRestore.map((dua) => ({
        ...dua,
        duaSection: {
          images: dua.duaSection.images.map((img) => ({
            ...img,
            originalUri:
              validatedImages.get(img.id)?.targetUri ?? img.originalUri,
          })),
        },
        meaningSection: {
          ...dua.meaningSection,
          images: dua.meaningSection.images.map((img) => ({
            ...img,
            originalUri:
              validatedImages.get(img.id)?.targetUri ?? img.originalUri,
          })),
        },
        benefitsSection: {
          ...dua.benefitsSection,
          images: dua.benefitsSection.images.map((img) => ({
            ...img,
            originalUri:
              validatedImages.get(img.id)?.targetUri ?? img.originalUri,
          })),
        },
      }));

      // 3. Commit to repository
      if (mode === 'merge') {
        await this.repository.mergeBackupData({
          categories: manifest.categories,
          tags: manifest.tags,
          duas: remappedDuas,
        });
      } else {
        await this.repository.replaceBackupData({
          categories: manifest.categories,
          tags: manifest.tags,
          duas: remappedDuas,
        });
      }

      return {
        mode,
        restoredDuaCount: remappedDuas.length,
        skippedDuaCount,
        restoredCategoryCount: manifest.categories.length,
        restoredTagCount: manifest.tags.length,
        restoredImageCount: validatedImages.size,
      };
    } catch (error) {
      // Rollback any newly written image files so no partial state remains
      for (const uri of writtenUris) {
        await FileSystem.deleteAsync(uri, { idempotent: true }).catch(
          () => undefined,
        );
      }

      if (error instanceof BackupError) {
        throw error;
      }
      throw new BackupError(
        `Failed to restore backup: ${error instanceof Error ? error.message : String(error)}`,
        error,
      );
    }
  }

  private async loadAndValidateZip(
    zipUri: string,
  ): Promise<{ zip: JSZip; manifest: BackupManifest }> {
    let zipBase64: string;
    try {
      zipBase64 = await FileSystem.readAsStringAsync(zipUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
    } catch (error) {
      throw new BackupError(
        `Unable to read backup archive at ${zipUri}.`,
        error,
      );
    }

    let zip: JSZip;
    try {
      zip = await JSZip.loadAsync(zipBase64, { base64: true });
    } catch (error) {
      throw new BackupError('Corrupt or invalid ZIP archive.', error);
    }

    const manifestFile = zip.file('manifest.json');
    if (!manifestFile) {
      throw new BackupError('Invalid backup archive: missing manifest.json.');
    }

    let parsedManifest: unknown;
    try {
      const manifestText = await manifestFile.async('string');
      parsedManifest = JSON.parse(manifestText);
    } catch (error) {
      throw new BackupError(
        'Invalid backup archive: manifest.json is not valid JSON.',
        error,
      );
    }

    const manifest = validateManifest(parsedManifest);
    return { zip, manifest };
  }
}

export function createZipBackupService(
  deps: ZipBackupServiceDependencies,
): ZipBackupService {
  return new ZipBackupService(deps);
}
