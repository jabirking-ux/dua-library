import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as Crypto from "expo-crypto";
import { DuaImage, DuaSectionType } from "../../features/duas/types/dua";
import { StorageError, ValidationError } from "../errors/AppError";
import { APP_CONSTANTS } from "../../shared/constants/appConstants";

export interface ImportImageParams {
  sourceUri: string;
  duaId: string;
  section: DuaSectionType;
  displayOrder: number;
}

export interface ImportImagesParams {
  sourceUris: string[];
  duaId: string;
  section: DuaSectionType;
  startingOrder?: number;
}

export interface DuplicateStoredImageParams {
  source: DuaImage;
  targetDuaId: string;
}

export interface ImageStorageService {
  importImage(params: ImportImageParams): Promise<DuaImage>;
  importImages(params: ImportImagesParams): Promise<DuaImage[]>;
  duplicateStoredImage(params: DuplicateStoredImageParams): Promise<DuaImage>;
  deleteStoredImage(
    image: Pick<DuaImage, "originalUri" | "thumbnailUri">,
  ): Promise<void>;
  imageExists(originalUri: string): Promise<boolean>;
  cleanupOrphanedFiles(referencedUris: Set<string>): Promise<number>;
}

const MIME_TYPE_MAP: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
  heif: "image/heif",
};

function getDocumentDirectory(): string {
  const docDir = FileSystem.documentDirectory;
  if (!docDir) {
    throw new StorageError("FileSystem.documentDirectory is unavailable");
  }
  return docDir.endsWith("/") ? docDir : `${docDir}/`;
}

function extractExtension(uri: string): string {
  const withoutQuery = uri.split("?")[0] ?? "";
  const cleanUri = withoutQuery.split("#")[0] ?? "";
  const lastSegment = cleanUri.split("/").pop() ?? "";
  const dotIndex = lastSegment.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === lastSegment.length - 1) {
    return "";
  }
  return lastSegment.slice(dotIndex + 1).toLowerCase();
}

function validateExtension(ext: string): void {
  const supported = APP_CONSTANTS.supportedImageExtensions as readonly string[];
  if (!ext || !supported.includes(ext)) {
    throw new ValidationError(
      `Unsupported image extension "${ext || "none"}". Supported: ${supported.join(", ")}`,
    );
  }
}

function getMimeType(ext: string): string {
  return MIME_TYPE_MAP[ext] ?? "application/octet-stream";
}

async function ensureDirectoryExists(dirUri: string): Promise<void> {
  const info = await FileSystem.getInfoAsync(dirUri);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(dirUri, { intermediates: true });
  }
}

async function computeSha256(fileUri: string): Promise<string> {
  try {
    const base64Content = await FileSystem.readAsStringAsync(fileUri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      base64Content,
    );
  } catch (error) {
    throw new StorageError(
      `Failed to compute SHA-256 checksum for ${fileUri}`,
      error,
    );
  }
}

async function generateThumbnail(
  sourceUri: string,
  targetThumbnailUri: string,
): Promise<{
  thumbnailUri: string | null;
  width: number | null;
  height: number | null;
}> {
  try {
    const result = await ImageManipulator.manipulateAsync(
      sourceUri,
      [{ resize: { width: APP_CONSTANTS.thumbnailMaxDimension } }],
      {
        compress: APP_CONSTANTS.thumbnailQuality,
        format: ImageManipulator.SaveFormat.JPEG,
      },
    );

    await FileSystem.copyAsync({
      from: result.uri,
      to: targetThumbnailUri,
    });

    return {
      thumbnailUri: targetThumbnailUri,
      width: result.width ?? null,
      height: result.height ?? null,
    };
  } catch {
    // Gracefully degrade if thumbnail generation fails (e.g. corrupted or unsupported format)
    return {
      thumbnailUri: null,
      width: null,
      height: null,
    };
  }
}

function buildOriginalDir(
  docDir: string,
  duaId: string,
  section: DuaSectionType,
): string {
  return `${docDir}${APP_CONSTANTS.imagesRootDirName}/${APP_CONSTANTS.originalsDirName}/${duaId}/${section}/`;
}

function buildThumbnailDir(
  docDir: string,
  duaId: string,
  section: DuaSectionType,
): string {
  return `${docDir}${APP_CONSTANTS.imagesRootDirName}/${APP_CONSTANTS.thumbnailsDirName}/${duaId}/${section}/`;
}

async function collectFilesRecursively(dirUri: string): Promise<string[]> {
  const info = await FileSystem.getInfoAsync(dirUri);
  if (!info.exists) {
    return [];
  }

  const entries = await FileSystem.readDirectoryAsync(dirUri);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = dirUri.endsWith("/")
      ? `${dirUri}${entry}`
      : `${dirUri}/${entry}`;
    const entryInfo = await FileSystem.getInfoAsync(fullPath);
    if (!entryInfo.exists) {
      continue;
    }
    if (entryInfo.isDirectory) {
      const nested = await collectFilesRecursively(fullPath);
      files.push(...nested);
    } else {
      files.push(fullPath);
    }
  }

  return files;
}

export class ExpoImageStorageService implements ImageStorageService {
  async importImage({
    sourceUri,
    duaId,
    section,
    displayOrder,
  }: ImportImageParams): Promise<DuaImage> {
    const ext = extractExtension(sourceUri);
    validateExtension(ext);

    const sourceInfo = await FileSystem.getInfoAsync(sourceUri);
    if (!sourceInfo.exists) {
      throw new StorageError(`Source image file does not exist: ${sourceUri}`);
    }

    const docDir = getDocumentDirectory();
    const id = Crypto.randomUUID();

    const originalDir = buildOriginalDir(docDir, duaId, section);
    const thumbnailDir = buildThumbnailDir(docDir, duaId, section);

    await ensureDirectoryExists(originalDir);
    await ensureDirectoryExists(thumbnailDir);

    const originalUri = `${originalDir}${id}.${ext}`;
    const targetThumbnailUri = `${thumbnailDir}${id}.jpg`;

    try {
      await FileSystem.copyAsync({
        from: sourceUri,
        to: originalUri,
      });
    } catch (error) {
      throw new StorageError(
        `Failed to copy image from ${sourceUri} to ${originalUri}`,
        error,
      );
    }

    const copiedInfo = await FileSystem.getInfoAsync(originalUri);
    const fileSizeBytes =
      copiedInfo.exists &&
      "size" in copiedInfo &&
      typeof copiedInfo.size === "number"
        ? copiedInfo.size
        : 0;

    const checksumSha256 = await computeSha256(originalUri);
    const { thumbnailUri, width, height } = await generateThumbnail(
      originalUri,
      targetThumbnailUri,
    );

    return {
      id,
      duaId,
      section,
      originalUri,
      thumbnailUri,
      displayOrder,
      mimeType: getMimeType(ext),
      fileSizeBytes,
      width,
      height,
      checksumSha256,
      createdAt: new Date().toISOString(),
    };
  }

  async importImages({
    sourceUris,
    duaId,
    section,
    startingOrder = 0,
  }: ImportImagesParams): Promise<DuaImage[]> {
    const imported: DuaImage[] = [];
    for (let i = 0; i < sourceUris.length; i++) {
      const sourceUri = sourceUris[i];
      if (!sourceUri) {
        continue;
      }
      const image = await this.importImage({
        sourceUri,
        duaId,
        section,
        displayOrder: startingOrder + i,
      });
      imported.push(image);
    }
    return imported;
  }

  async duplicateStoredImage({
    source,
    targetDuaId,
  }: DuplicateStoredImageParams): Promise<DuaImage> {
    const sourceExists = await this.imageExists(source.originalUri);
    if (!sourceExists) {
      throw new StorageError(
        `Cannot duplicate missing image: ${source.originalUri}`,
      );
    }

    const ext = extractExtension(source.originalUri);
    validateExtension(ext);

    const docDir = getDocumentDirectory();
    const id = Crypto.randomUUID();

    const originalDir = buildOriginalDir(docDir, targetDuaId, source.section);
    const thumbnailDir = buildThumbnailDir(docDir, targetDuaId, source.section);

    await ensureDirectoryExists(originalDir);
    await ensureDirectoryExists(thumbnailDir);

    const originalUri = `${originalDir}${id}.${ext}`;
    await FileSystem.copyAsync({
      from: source.originalUri,
      to: originalUri,
    });

    let thumbnailUri: string | null = null;
    if (source.thumbnailUri) {
      const thumbExists = await this.imageExists(source.thumbnailUri);
      if (thumbExists) {
        const targetThumbnailUri = `${thumbnailDir}${id}.jpg`;
        await FileSystem.copyAsync({
          from: source.thumbnailUri,
          to: targetThumbnailUri,
        });
        thumbnailUri = targetThumbnailUri;
      }
    }

    return {
      ...source,
      id,
      duaId: targetDuaId,
      originalUri,
      thumbnailUri,
      createdAt: new Date().toISOString(),
    };
  }

  async deleteStoredImage(
    image: Pick<DuaImage, "originalUri" | "thumbnailUri">,
  ): Promise<void> {
    const urisToDelete = [image.originalUri, image.thumbnailUri].filter(
      (uri): uri is string => Boolean(uri),
    );

    for (const uri of urisToDelete) {
      try {
        const info = await FileSystem.getInfoAsync(uri);
        if (info.exists) {
          await FileSystem.deleteAsync(uri, { idempotent: true });
        }
      } catch {
        // Ignore missing/unreadable files during deletion
      }
    }
  }

  async imageExists(originalUri: string): Promise<boolean> {
    try {
      const info = await FileSystem.getInfoAsync(originalUri);
      return info.exists;
    } catch {
      return false;
    }
  }

  async cleanupOrphanedFiles(referencedUris: Set<string>): Promise<number> {
    const docDir = getDocumentDirectory();
    const imagesRoot = `${docDir}${APP_CONSTANTS.imagesRootDirName}/`;

    const allFiles = await collectFilesRecursively(imagesRoot);
    let deletedCount = 0;

    for (const fileUri of allFiles) {
      if (!referencedUris.has(fileUri)) {
        try {
          await FileSystem.deleteAsync(fileUri, { idempotent: true });
          deletedCount++;
        } catch {
          // Continue cleaning up remaining files
        }
      }
    }

    return deletedCount;
  }
}

export const imageStorageService: ImageStorageService =
  new ExpoImageStorageService();
