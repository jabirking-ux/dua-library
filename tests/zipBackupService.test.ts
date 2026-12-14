import * as FileSystem from "expo-file-system";
import JSZip from "jszip";

import { BackupError } from "@/core/errors/AppError";
import {
  type BackupRepository,
  createZipBackupService,
} from "@/features/backup/services/zipBackupService";
import type { Category, Dua, DuaImage, Tag } from "@/features/duas/types/dua";
import { APP_CONSTANTS } from "@/shared/constants/appConstants";

const mockFiles = new Map<string, string>();

jest.mock("expo-file-system", () => ({
  documentDirectory: "file:///documents/",
  EncodingType: {
    Base64: "base64",
    UTF8: "utf8",
  },
  readAsStringAsync: jest.fn(async (uri: string) => {
    const content = mockFiles.get(uri);
    if (content === undefined) {
      throw new Error(`File not found: ${uri}`);
    }
    return content;
  }),
  writeAsStringAsync: jest.fn(async (uri: string, content: string) => {
    mockFiles.set(uri, content);
  }),
  makeDirectoryAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async (uri: string) => {
    mockFiles.delete(uri);
  }),
}));

function makeImage(
  id: string,
  duaId: string,
  section: "dua" | "meaning" | "benefits",
  ext = "png",
): DuaImage {
  return {
    id,
    duaId,
    section,
    originalUri: `file:///documents/dua_images/originals/${id}.${ext}`,
    thumbnailUri: null,
    displayOrder: 0,
    mimeType: ext === "png" ? "image/png" : "image/jpeg",
    fileSizeBytes: 128,
    width: 100,
    height: 100,
    checksumSha256: `sha256-${id}`,
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

function makeDua(
  id: string,
  title: string,
  category?: Category,
  tags: Tag[] = [],
): Dua {
  return {
    id,
    title,
    notes: "Sample notes",
    category,
    tags,
    isFavorite: false,
    duaSection: {
      images: [makeImage(`${id}-img-dua`, id, "dua", "png")],
    },
    meaningSection: {
      text: "Sample meaning text",
      images: [makeImage(`${id}-img-meaning`, id, "meaning", "jpg")],
    },
    benefitsSection: {
      text: "Sample benefits text",
      images: [],
    },
    reference: {
      source: "Hisn al-Muslim",
      reference: "Hadith 1",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function createInMemoryRepo(initial?: {
  categories?: Category[];
  tags?: Tag[];
  duas?: Dua[];
}): BackupRepository {
  let categories = [...(initial?.categories ?? [])];
  let tags = [...(initial?.tags ?? [])];
  let duas = [...(initial?.duas ?? [])];

  return {
    getAllCategories: jest.fn(async () => [...categories]),
    getAllTags: jest.fn(async () => [...tags]),
    getAllDuas: jest.fn(async () => [...duas]),
    mergeBackupData: jest.fn(async (data) => {
      const existingCatIds = new Set(categories.map((c) => c.id));
      const existingTagIds = new Set(tags.map((t) => t.id));
      const existingDuaIds = new Set(duas.map((d) => d.id));

      categories = [
        ...categories,
        ...data.categories.filter((c) => !existingCatIds.has(c.id)),
      ];
      tags = [...tags, ...data.tags.filter((t) => !existingTagIds.has(t.id))];
      duas = [...duas, ...data.duas.filter((d) => !existingDuaIds.has(d.id))];
    }),
    replaceBackupData: jest.fn(async (data) => {
      categories = [...data.categories];
      tags = [...data.tags];
      duas = [...data.duas];
    }),
  };
}

describe("ZipBackupService", () => {
  const sampleCategory: Category = {
    id: "cat-1",
    name: "Morning",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const sampleTag: Tag = {
    id: "tag-1",
    name: "Daily",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  beforeEach(() => {
    mockFiles.clear();
    jest.clearAllMocks();
  });

  it("exports library with manifest.json and original images", async () => {
    const dua1 = makeDua("dua-1", "Morning Dua", sampleCategory, [sampleTag]);
    mockFiles.set(dua1.duaSection.images[0]!.originalUri, "aW1nLWR1YQ==");
    mockFiles.set(
      dua1.meaningSection.images[0]!.originalUri,
      "aW1nLW1lYW5pbmc=",
    );

    const repo = createInMemoryRepo({
      categories: [sampleCategory],
      tags: [sampleTag],
      duas: [dua1],
    });
    const service = createZipBackupService({ repository: repo });

    const zipUri = "file:///documents/backup.zip";
    const result = await service.exportLibrary(zipUri);

    expect(result).toEqual({
      destinationZipUri: zipUri,
      duaCount: 1,
      categoryCount: 1,
      tagCount: 1,
      imageCount: 2,
    });

    const zipBase64 = mockFiles.get(zipUri);
    expect(zipBase64).toBeDefined();

    const loadedZip = await JSZip.loadAsync(zipBase64!, { base64: true });
    const manifestText = await loadedZip.file("manifest.json")!.async("string");
    const manifest = JSON.parse(manifestText);

    expect(manifest.formatVersion).toBe(APP_CONSTANTS.backupFormatVersion);
    expect(manifest.categories).toHaveLength(1);
    expect(manifest.tags).toHaveLength(1);
    expect(manifest.duas).toHaveLength(1);
    expect(loadedZip.file("images/dua-1-img-dua.png")).not.toBeNull();
    expect(loadedZip.file("images/dua-1-img-meaning.jpg")).not.toBeNull();
  });

  it("inspects backup and detects duplicate Duas against existing repository", async () => {
    const dua1 = makeDua("dua-1", "Morning Dua", sampleCategory, [sampleTag]);
    const dua2 = makeDua("dua-2", "Evening Dua", sampleCategory, []);
    mockFiles.set(dua1.duaSection.images[0]!.originalUri, "aW1nMQ==");
    mockFiles.set(dua1.meaningSection.images[0]!.originalUri, "aW1nMg==");
    mockFiles.set(dua2.duaSection.images[0]!.originalUri, "aW1nMw==");
    mockFiles.set(dua2.meaningSection.images[0]!.originalUri, "aW1nNA==");

    const exportRepo = createInMemoryRepo({
      categories: [sampleCategory],
      tags: [sampleTag],
      duas: [dua1, dua2],
    });
    const exportService = createZipBackupService({ repository: exportRepo });
    const zipUri = "file:///documents/backup.zip";
    await exportService.exportLibrary(zipUri);

    const targetRepo = createInMemoryRepo({
      duas: [dua1],
    });
    const inspectService = createZipBackupService({ repository: targetRepo });
    const inspection = await inspectService.inspectBackup(zipUri);

    expect(inspection.formatVersion).toBe(APP_CONSTANTS.backupFormatVersion);
    expect(inspection.duaCount).toBe(2);
    expect(inspection.categoryCount).toBe(1);
    expect(inspection.tagCount).toBe(1);
    expect(inspection.imageCount).toBe(4);
    expect(inspection.duplicateDuaIds).toEqual(["dua-1"]);
    expect(inspection.duplicateCount).toBe(1);
    expect(inspection.newDuaCount).toBe(1);
  });

  it("restores backup in merge mode skipping existing Dua IDs", async () => {
    const dua1 = makeDua("dua-1", "Existing Dua", sampleCategory, [sampleTag]);
    const dua2 = makeDua("dua-2", "New Dua", sampleCategory, []);
    mockFiles.set(dua1.duaSection.images[0]!.originalUri, "aW1nMQ==");
    mockFiles.set(dua1.meaningSection.images[0]!.originalUri, "aW1nMg==");
    mockFiles.set(dua2.duaSection.images[0]!.originalUri, "aW1nMw==");
    mockFiles.set(dua2.meaningSection.images[0]!.originalUri, "aW1nNA==");

    const exportRepo = createInMemoryRepo({
      categories: [sampleCategory],
      tags: [sampleTag],
      duas: [dua1, dua2],
    });
    const zipUri = "file:///documents/backup.zip";
    await createZipBackupService({ repository: exportRepo }).exportLibrary(
      zipUri,
    );

    const targetRepo = createInMemoryRepo({
      duas: [dua1],
    });
    const restoreService = createZipBackupService({ repository: targetRepo });
    const result = await restoreService.restoreBackup(zipUri, "merge");

    expect(result).toEqual({
      mode: "merge",
      restoredDuaCount: 1,
      skippedDuaCount: 1,
      restoredCategoryCount: 1,
      restoredTagCount: 1,
      restoredImageCount: 2,
    });

    const allDuas = await targetRepo.getAllDuas();
    expect(allDuas.map((d) => d.id)).toEqual(["dua-1", "dua-2"]);
  });

  it("restores backup in replace mode replacing all existing data", async () => {
    const oldDua = makeDua("dua-old", "Old Dua");
    const newDua = makeDua("dua-new", "New Dua", sampleCategory, [sampleTag]);
    mockFiles.set(newDua.duaSection.images[0]!.originalUri, "aW1nMQ==");
    mockFiles.set(newDua.meaningSection.images[0]!.originalUri, "aW1nMg==");

    const exportRepo = createInMemoryRepo({
      categories: [sampleCategory],
      tags: [sampleTag],
      duas: [newDua],
    });
    const zipUri = "file:///documents/backup.zip";
    await createZipBackupService({ repository: exportRepo }).exportLibrary(
      zipUri,
    );

    const targetRepo = createInMemoryRepo({
      duas: [oldDua],
    });
    const restoreService = createZipBackupService({ repository: targetRepo });
    const result = await restoreService.restoreBackup(zipUri, "replace");

    expect(result.mode).toBe("replace");
    expect(result.restoredDuaCount).toBe(1);
    expect(result.skippedDuaCount).toBe(0);

    const allDuas = await targetRepo.getAllDuas();
    expect(allDuas.map((d) => d.id)).toEqual(["dua-new"]);
  });

  it("rejects corrupt ZIP, missing manifest, and incompatible formatVersion", async () => {
    const repo = createInMemoryRepo();
    const service = createZipBackupService({ repository: repo });

    // 1. Corrupt ZIP
    mockFiles.set("file:///documents/corrupt.zip", "not-a-valid-zip");
    await expect(
      service.inspectBackup("file:///documents/corrupt.zip"),
    ).rejects.toThrow(BackupError);

    // 2. Missing manifest.json
    const emptyZip = new JSZip();
    emptyZip.file("other.txt", "hello");
    mockFiles.set(
      "file:///documents/no-manifest.zip",
      await emptyZip.generateAsync({ type: "base64" }),
    );
    await expect(
      service.inspectBackup("file:///documents/no-manifest.zip"),
    ).rejects.toThrow(BackupError);

    // 3. Incompatible formatVersion
    const badVersionZip = new JSZip();
    badVersionZip.file(
      "manifest.json",
      JSON.stringify({
        formatVersion: 999,
        createdAt: "2026-01-01T00:00:00.000Z",
        categories: [],
        tags: [],
        duas: [],
      }),
    );
    mockFiles.set(
      "file:///documents/bad-version.zip",
      await badVersionZip.generateAsync({ type: "base64" }),
    );
    await expect(
      service.inspectBackup("file:///documents/bad-version.zip"),
    ).rejects.toThrow(BackupError);
  });

  it("rejects restore without partial state when image integrity check fails", async () => {
    const dua1 = makeDua("dua-1", "Dua 1");
    const zip = new JSZip();
    zip.file(
      "manifest.json",
      JSON.stringify({
        formatVersion: APP_CONSTANTS.backupFormatVersion,
        createdAt: "2026-01-01T00:00:00.000Z",
        categories: [],
        tags: [],
        duas: [dua1],
      }),
    );
    // Intentionally omit images/dua-1-img-dua.png
    const zipUri = "file:///documents/missing-image.zip";
    mockFiles.set(zipUri, await zip.generateAsync({ type: "base64" }));

    const existingDua = makeDua("dua-existing", "Existing");
    const repo = createInMemoryRepo({ duas: [existingDua] });
    const service = createZipBackupService({ repository: repo });

    await expect(service.restoreBackup(zipUri, "replace")).rejects.toThrow(
      BackupError,
    );

    expect(repo.replaceBackupData).not.toHaveBeenCalled();
    expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
    expect((await repo.getAllDuas()).map((d) => d.id)).toEqual([
      "dua-existing",
    ]);
  });
});
