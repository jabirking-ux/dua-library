import * as FileSystem from "expo-file-system";
import * as ImageManipulator from "expo-image-manipulator";
import * as Crypto from "expo-crypto";
import { ExpoImageStorageService } from "../src/core/storage/imageStorageService";
import { StorageError, ValidationError } from "../src/core/errors/AppError";
import { DuaImage } from "../src/features/duas/types/dua";

jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///mock-doc/",
  EncodingType: {
    Base64: "base64",
    UTF8: "utf8",
  },
  getInfoAsync: jest.fn(),
  makeDirectoryAsync: jest.fn(),
  copyAsync: jest.fn(),
  readAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(),
  readDirectoryAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: {
    JPEG: "jpeg",
    PNG: "png",
  },
  manipulateAsync: jest.fn(),
}));

jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: {
    SHA256: "SHA-256",
  },
  randomUUID: jest.fn(),
  digestStringAsync: jest.fn(),
}));

const mockFileSystem = FileSystem as jest.Mocked<typeof FileSystem>;
const mockImageManipulator = ImageManipulator as jest.Mocked<
  typeof ImageManipulator
>;
const mockCrypto = Crypto as jest.Mocked<typeof Crypto>;

describe("ExpoImageStorageService", () => {
  let service: ExpoImageStorageService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ExpoImageStorageService();

    mockCrypto.randomUUID.mockReturnValue("uuid-1234");
    mockCrypto.digestStringAsync.mockResolvedValue("mock-sha256-hash");
    mockFileSystem.readAsStringAsync.mockResolvedValue("base64data");
    mockFileSystem.makeDirectoryAsync.mockResolvedValue(undefined);
    mockFileSystem.copyAsync.mockResolvedValue(undefined);
    mockFileSystem.deleteAsync.mockResolvedValue(undefined);
    mockImageManipulator.manipulateAsync.mockResolvedValue({
      uri: "file:///tmp/thumb.jpg",
      width: 400,
      height: 300,
    });
  });

  describe("importImage", () => {
    it("rejects unsupported file extensions with ValidationError", async () => {
      await expect(
        service.importImage({
          sourceUri: "file:///tmp/document.pdf",
          duaId: "dua-1",
          section: "dua",
          displayOrder: 0,
        }),
      ).rejects.toThrow(ValidationError);

      await expect(
        service.importImage({
          sourceUri: "file:///tmp/noextension",
          duaId: "dua-1",
          section: "dua",
          displayOrder: 0,
        }),
      ).rejects.toThrow(ValidationError);
    });

    it("throws StorageError when source file does not exist", async () => {
      mockFileSystem.getInfoAsync.mockResolvedValueOnce({
        exists: false,
        isDirectory: false,
        uri: "file:///tmp/missing.jpg",
      });

      await expect(
        service.importImage({
          sourceUri: "file:///tmp/missing.jpg",
          duaId: "dua-1",
          section: "dua",
          displayOrder: 0,
        }),
      ).rejects.toThrow(StorageError);
    });

    it("copies original, generates thumbnail, computes SHA-256, and returns DuaImage", async () => {
      mockFileSystem.getInfoAsync
        // sourceExists
        .mockResolvedValueOnce({
          exists: true,
          isDirectory: false,
          uri: "file:///tmp/photo.png",
          size: 2048,
          modificationTime: 0,
        })
        // originalDir
        .mockResolvedValueOnce({
          exists: false,
          isDirectory: false,
          uri: "file:///mock-doc/dua_images/originals/dua-1/meaning/",
        })
        // thumbnailDir
        .mockResolvedValueOnce({
          exists: false,
          isDirectory: false,
          uri: "file:///mock-doc/dua_images/thumbnails/dua-1/meaning/",
        })
        // copiedInfo
        .mockResolvedValueOnce({
          exists: true,
          isDirectory: false,
          uri: "file:///mock-doc/dua_images/originals/dua-1/meaning/uuid-1234.png",
          size: 2048,
          modificationTime: 0,
        });

      const result = await service.importImage({
        sourceUri: "file:///tmp/photo.png",
        duaId: "dua-1",
        section: "meaning",
        displayOrder: 2,
      });

      expect(result).toMatchObject({
        id: "uuid-1234",
        duaId: "dua-1",
        section: "meaning",
        originalUri:
          "file:///mock-doc/dua_images/originals/dua-1/meaning/uuid-1234.png",
        thumbnailUri:
          "file:///mock-doc/dua_images/thumbnails/dua-1/meaning/uuid-1234.jpg",
        displayOrder: 2,
        mimeType: "image/png",
        fileSizeBytes: 2048,
        width: 400,
        height: 300,
        checksumSha256: "mock-sha256-hash",
      });
      expect(typeof result.createdAt).toBe("string");

      expect(mockFileSystem.copyAsync).toHaveBeenCalledWith({
        from: "file:///tmp/photo.png",
        to: "file:///mock-doc/dua_images/originals/dua-1/meaning/uuid-1234.png",
      });
      expect(mockImageManipulator.manipulateAsync).toHaveBeenCalledWith(
        "file:///mock-doc/dua_images/originals/dua-1/meaning/uuid-1234.png",
        [{ resize: { width: 400 } }],
        { compress: 0.85, format: "jpeg" },
      );
    });

    it("gracefully falls back to null thumbnailUri if thumbnail generation fails", async () => {
      mockFileSystem.getInfoAsync.mockResolvedValue({
        exists: true,
        isDirectory: false,
        uri: "file:///tmp/corrupt.jpg",
        size: 512,
        modificationTime: 0,
      });
      mockImageManipulator.manipulateAsync.mockRejectedValueOnce(
        new Error("Corrupt image"),
      );

      const result = await service.importImage({
        sourceUri: "file:///tmp/corrupt.jpg",
        duaId: "dua-1",
        section: "dua",
        displayOrder: 0,
      });

      expect(result.thumbnailUri).toBeNull();
      expect(result.width).toBeNull();
      expect(result.height).toBeNull();
      expect(result.originalUri).toBe(
        "file:///mock-doc/dua_images/originals/dua-1/dua/uuid-1234.jpg",
      );
    });
  });

  describe("importImages", () => {
    it("imports multiple images with incrementing displayOrder", async () => {
      mockFileSystem.getInfoAsync.mockResolvedValue({
        exists: true,
        isDirectory: false,
        uri: "file:///tmp/img.jpg",
        size: 1000,
        modificationTime: 0,
      });
      mockCrypto.randomUUID
        .mockReturnValueOnce("uuid-1")
        .mockReturnValueOnce("uuid-2");

      const results = await service.importImages({
        sourceUris: ["file:///tmp/a.jpg", "file:///tmp/b.jpg"],
        duaId: "dua-1",
        section: "benefits",
        startingOrder: 5,
      });

      expect(results).toHaveLength(2);
      expect(results[0]?.id).toBe("uuid-1");
      expect(results[0]?.displayOrder).toBe(5);
      expect(results[1]?.id).toBe("uuid-2");
      expect(results[1]?.displayOrder).toBe(6);
    });
  });

  describe("duplicateStoredImage", () => {
    it("duplicates original and thumbnail to targetDuaId with a new UUID", async () => {
      mockCrypto.randomUUID.mockReturnValueOnce("uuid-copy");
      mockFileSystem.getInfoAsync.mockResolvedValue({
        exists: true,
        isDirectory: false,
        uri: "file:///mock-doc/file",
        size: 1000,
        modificationTime: 0,
      });

      const source: DuaImage = {
        id: "uuid-orig",
        duaId: "dua-1",
        section: "dua",
        originalUri:
          "file:///mock-doc/dua_images/originals/dua-1/dua/uuid-orig.jpg",
        thumbnailUri:
          "file:///mock-doc/dua_images/thumbnails/dua-1/dua/uuid-orig.jpg",
        displayOrder: 0,
        mimeType: "image/jpeg",
        fileSizeBytes: 1000,
        width: 400,
        height: 300,
        checksumSha256: "abc",
        createdAt: "2026-01-01T00:00:00.000Z",
      };

      const duplicated = await service.duplicateStoredImage({
        source,
        targetDuaId: "dua-2",
      });

      expect(duplicated.id).toBe("uuid-copy");
      expect(duplicated.duaId).toBe("dua-2");
      expect(duplicated.originalUri).toBe(
        "file:///mock-doc/dua_images/originals/dua-2/dua/uuid-copy.jpg",
      );
      expect(duplicated.thumbnailUri).toBe(
        "file:///mock-doc/dua_images/thumbnails/dua-2/dua/uuid-copy.jpg",
      );
    });
  });

  describe("deleteStoredImage", () => {
    it("deletes both original and thumbnail when they exist", async () => {
      mockFileSystem.getInfoAsync.mockResolvedValue({
        exists: true,
        isDirectory: false,
        uri: "file:///mock-doc/file",
        size: 100,
        modificationTime: 0,
      });

      await service.deleteStoredImage({
        originalUri: "file:///mock-doc/orig.jpg",
        thumbnailUri: "file:///mock-doc/thumb.jpg",
      });

      expect(mockFileSystem.deleteAsync).toHaveBeenCalledTimes(2);
      expect(mockFileSystem.deleteAsync).toHaveBeenCalledWith(
        "file:///mock-doc/orig.jpg",
        {
          idempotent: true,
        },
      );
      expect(mockFileSystem.deleteAsync).toHaveBeenCalledWith(
        "file:///mock-doc/thumb.jpg",
        {
          idempotent: true,
        },
      );
    });
  });

  describe("cleanupOrphanedFiles", () => {
    it("deletes unreferenced files and preserves referenced files", async () => {
      const rootDir = "file:///mock-doc/dua_images/";
      const subDir = "file:///mock-doc/dua_images/originals";
      const keepFile = "file:///mock-doc/dua_images/originals/keep.jpg";
      const orphanFile = "file:///mock-doc/dua_images/originals/orphan.jpg";

      mockFileSystem.getInfoAsync.mockImplementation(async (uri: string) => {
        if (uri === rootDir || uri === subDir) {
          return {
            exists: true,
            isDirectory: true,
            uri,
            size: 0,
            modificationTime: 0,
          };
        }
        return {
          exists: true,
          isDirectory: false,
          uri,
          size: 100,
          modificationTime: 0,
        };
      });

      mockFileSystem.readDirectoryAsync.mockImplementation(
        async (uri: string) => {
          if (uri === rootDir) {
            return ["originals"];
          }
          if (uri === subDir) {
            return ["keep.jpg", "orphan.jpg"];
          }
          return [];
        },
      );

      const deletedCount = await service.cleanupOrphanedFiles(
        new Set([keepFile]),
      );

      expect(deletedCount).toBe(1);
      expect(mockFileSystem.deleteAsync).toHaveBeenCalledTimes(1);
      expect(mockFileSystem.deleteAsync).toHaveBeenCalledWith(orphanFile, {
        idempotent: true,
      });
    });
  });
});
