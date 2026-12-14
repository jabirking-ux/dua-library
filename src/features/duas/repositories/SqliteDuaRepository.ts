import type { SQLiteBindValue, SQLiteDatabase } from "expo-sqlite";
import {
  DatabaseError,
  NotFoundError,
  ValidationError,
} from "../../../core/errors/AppError";
import { APP_CONSTANTS } from "../../../shared/constants/appConstants";
import type {
  Category,
  Dua,
  DuaFilter,
  DuaImage,
  DuaReference,
  DuaSectionType,
  DuaSortOrder,
  Tag,
} from "../types/dua";
import {
  isValidDuaSection,
  validateDuaInput,
} from "../validation/duaValidation";
import type {
  CreateDuaInput,
  DuaRepository,
  NewDuaImageInput,
  UpdateDuaInput,
} from "./DuaRepository";

interface DuaRow {
  id: string;
  title: string;
  notes: string | null;
  category_id: string | null;
  category_name: string | null;
  category_created_at: string | null;
  category_updated_at: string | null;
  is_favorite: number;
  meaning_text: string;
  benefits_text: string;
  reference_source: string | null;
  reference_text: string | null;
  reference_collection: string | null;
  reference_authenticity: string | null;
  created_at: string;
  updated_at: string;
}

interface DuaImageRow {
  id: string;
  dua_id: string;
  section: DuaSectionType;
  original_uri: string;
  thumbnail_uri: string | null;
  display_order: number;
  mime_type: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  checksum_sha256: string;
  created_at: string;
}

interface TagRow {
  id: string;
  name: string;
  created_at: string;
}

interface CategoryRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${random}`;
}

function mapImageRow(row: DuaImageRow): DuaImage {
  return {
    id: row.id,
    duaId: row.dua_id,
    section: row.section,
    originalUri: row.original_uri,
    thumbnailUri: row.thumbnail_uri,
    displayOrder: row.display_order,
    mimeType: row.mime_type,
    fileSizeBytes: row.file_size_bytes,
    width: row.width,
    height: row.height,
    checksumSha256: row.checksum_sha256,
    createdAt: row.created_at,
  };
}

function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTagRow(row: TagRow): Tag {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
  };
}

function buildReference(row: DuaRow): DuaReference | undefined {
  if (
    !row.reference_source &&
    !row.reference_text &&
    !row.reference_collection &&
    !row.reference_authenticity
  ) {
    return undefined;
  }
  return {
    source: row.reference_source ?? undefined,
    reference: row.reference_text ?? undefined,
    collection: row.reference_collection ?? undefined,
    authenticityInfo: row.reference_authenticity ?? undefined,
  };
}

function getOrderByClause(sortOrder?: DuaSortOrder): string {
  switch (sortOrder) {
    case "alphabetical":
      return "d.title COLLATE NOCASE ASC, d.created_at DESC";
    case "recentlyUpdated":
      return "d.updated_at DESC, d.created_at DESC";
    case "recentlyAdded":
    default:
      return "d.created_at DESC";
  }
}

export class SqliteDuaRepository implements DuaRepository {
  constructor(private readonly db: SQLiteDatabase) {}

  async createDua(input: CreateDuaInput): Promise<Dua> {
    validateDuaInput(input);

    const now = new Date().toISOString();
    const id = input.id ?? generateId("dua");

    try {
      await this.db.withTransactionAsync(async () => {
        await this.db.runAsync(
          `INSERT INTO duas (
            id, title, notes, category_id, is_favorite,
            meaning_text, benefits_text,
            reference_source, reference_text, reference_collection, reference_authenticity,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            input.title.trim(),
            input.notes ?? null,
            input.categoryId ?? null,
            input.isFavorite ? 1 : 0,
            input.meaningSection.text ?? "",
            input.benefitsSection.text ?? "",
            input.reference?.source ?? null,
            input.reference?.reference ?? null,
            input.reference?.collection ?? null,
            input.reference?.authenticityInfo ?? null,
            now,
            now,
          ],
        );

        if (input.tagIds && input.tagIds.length > 0) {
          for (const tagId of input.tagIds) {
            await this.db.runAsync(
              "INSERT OR IGNORE INTO dua_tags (dua_id, tag_id) VALUES (?, ?)",
              [id, tagId],
            );
          }
        }

        const allImages: DuaImage[] = [
          ...input.duaSection.images.map((img) => ({
            ...img,
            duaId: id,
            section: "dua" as const,
          })),
          ...input.meaningSection.images.map((img) => ({
            ...img,
            duaId: id,
            section: "meaning" as const,
          })),
          ...input.benefitsSection.images.map((img) => ({
            ...img,
            duaId: id,
            section: "benefits" as const,
          })),
        ];

        for (const img of allImages) {
          await this.insertImageRow(img);
        }
      });

      const created = await this.getDuaById(id);
      if (!created) {
        throw new DatabaseError(`Created dua "${id}" could not be retrieved`);
      }
      return created;
    } catch (error) {
      if (error instanceof ValidationError || error instanceof DatabaseError) {
        throw error;
      }
      throw new DatabaseError("Failed to create dua", error);
    }
  }

  async getDuaById(id: string): Promise<Dua | null> {
    try {
      const row = await this.db.getFirstAsync<DuaRow>(
        `SELECT
          d.*,
          c.name AS category_name,
          c.created_at AS category_created_at,
          c.updated_at AS category_updated_at
        FROM duas d
        LEFT JOIN categories c ON d.category_id = c.id
        WHERE d.id = ?`,
        [id],
      );

      if (!row) {
        return null;
      }

      return this.hydrateDua(row);
    } catch (error) {
      throw new DatabaseError(`Failed to get dua "${id}"`, error);
    }
  }

  async listDuas(filter: DuaFilter = {}): Promise<Dua[]> {
    try {
      const whereClauses: string[] = [];
      const params: SQLiteBindValue[] = [];

      if (filter.categoryId) {
        whereClauses.push("d.category_id = ?");
        params.push(filter.categoryId);
      }

      if (filter.favoritesOnly) {
        whereClauses.push("d.is_favorite = 1");
      }

      if (filter.tagIds && filter.tagIds.length > 0) {
        const placeholders = filter.tagIds.map(() => "?").join(", ");
        whereClauses.push(
          `EXISTS (SELECT 1 FROM dua_tags dt WHERE dt.dua_id = d.id AND dt.tag_id IN (${placeholders}))`,
        );
        params.push(...filter.tagIds);
      }

      // Search queries ONLY title, meaning_text, benefits_text, category name, and tag names.
      // NEVER image URIs or image contents.
      if (filter.searchQuery && filter.searchQuery.trim().length > 0) {
        const pattern = `%${filter.searchQuery.trim()}%`;
        whereClauses.push(`(
          d.title LIKE ? COLLATE NOCASE
          OR d.meaning_text LIKE ? COLLATE NOCASE
          OR d.benefits_text LIKE ? COLLATE NOCASE
          OR c.name LIKE ? COLLATE NOCASE
          OR EXISTS (
            SELECT 1 FROM dua_tags dt2
            INNER JOIN tags t2 ON t2.id = dt2.tag_id
            WHERE dt2.dua_id = d.id AND t2.name LIKE ? COLLATE NOCASE
          )
        )`);
        params.push(pattern, pattern, pattern, pattern, pattern);
      }

      const whereSql =
        whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";
      const orderBySql = getOrderByClause(filter.sortOrder);
      const limit = filter.limit ?? APP_CONSTANTS.defaultPageSize;
      const offset = filter.offset ?? 0;

      const rows = await this.db.getAllAsync<DuaRow>(
        `SELECT
          d.*,
          c.name AS category_name,
          c.created_at AS category_created_at,
          c.updated_at AS category_updated_at
        FROM duas d
        LEFT JOIN categories c ON d.category_id = c.id
        ${whereSql}
        ORDER BY ${orderBySql}
        LIMIT ? OFFSET ?`,
        [...params, limit, offset],
      );

      const duas: Dua[] = [];
      for (const row of rows) {
        duas.push(await this.hydrateDua(row));
      }
      return duas;
    } catch (error) {
      throw new DatabaseError("Failed to list duas", error);
    }
  }

  async updateDua(id: string, input: UpdateDuaInput): Promise<Dua> {
    const existing = await this.getDuaById(id);
    if (!existing) {
      throw new NotFoundError(`Dua "${id}" not found`);
    }

    const mergedForValidation = {
      title: input.title ?? existing.title,
      notes: input.notes === null ? undefined : (input.notes ?? existing.notes),
      duaSection: input.duaSection ?? existing.duaSection,
      meaningSection: input.meaningSection ?? existing.meaningSection,
      benefitsSection: input.benefitsSection ?? existing.benefitsSection,
    };
    validateDuaInput(mergedForValidation);

    const now = new Date().toISOString();

    try {
      await this.db.withTransactionAsync(async () => {
        const nextCategoryId =
          input.categoryId === undefined
            ? (existing.category?.id ?? null)
            : input.categoryId;
        const nextNotes =
          input.notes === undefined ? (existing.notes ?? null) : input.notes;
        const nextRef =
          input.reference === undefined
            ? existing.reference
            : (input.reference ?? undefined);

        await this.db.runAsync(
          `UPDATE duas SET
            title = ?,
            notes = ?,
            category_id = ?,
            is_favorite = ?,
            meaning_text = ?,
            benefits_text = ?,
            reference_source = ?,
            reference_text = ?,
            reference_collection = ?,
            reference_authenticity = ?,
            updated_at = ?
          WHERE id = ?`,
          [
            mergedForValidation.title.trim(),
            nextNotes,
            nextCategoryId,
            (input.isFavorite ?? existing.isFavorite) ? 1 : 0,
            mergedForValidation.meaningSection.text,
            mergedForValidation.benefitsSection.text,
            nextRef?.source ?? null,
            nextRef?.reference ?? null,
            nextRef?.collection ?? null,
            nextRef?.authenticityInfo ?? null,
            now,
            id,
          ],
        );

        if (input.tagIds !== undefined) {
          await this.db.runAsync("DELETE FROM dua_tags WHERE dua_id = ?", [id]);
          for (const tagId of input.tagIds) {
            await this.db.runAsync(
              "INSERT OR IGNORE INTO dua_tags (dua_id, tag_id) VALUES (?, ?)",
              [id, tagId],
            );
          }
        }

        const sectionUpdates: Array<[DuaSectionType, DuaImage[] | undefined]> =
          [
            ["dua", input.duaSection?.images],
            ["meaning", input.meaningSection?.images],
            ["benefits", input.benefitsSection?.images],
          ];

        for (const [section, images] of sectionUpdates) {
          if (images !== undefined) {
            await this.db.runAsync(
              "DELETE FROM dua_images WHERE dua_id = ? AND section = ?",
              [id, section],
            );
            for (const img of images) {
              await this.insertImageRow({ ...img, duaId: id, section });
            }
          }
        }
      });

      const updated = await this.getDuaById(id);
      if (!updated) {
        throw new DatabaseError(`Updated dua "${id}" could not be retrieved`);
      }
      return updated;
    } catch (error) {
      if (
        error instanceof ValidationError ||
        error instanceof NotFoundError ||
        error instanceof DatabaseError
      ) {
        throw error;
      }
      throw new DatabaseError(`Failed to update dua "${id}"`, error);
    }
  }

  async deleteDua(id: string): Promise<void> {
    try {
      const result = await this.db.runAsync("DELETE FROM duas WHERE id = ?", [
        id,
      ]);
      if (result.changes === 0) {
        throw new NotFoundError(`Dua "${id}" not found`);
      }
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw error;
      }
      throw new DatabaseError(`Failed to delete dua "${id}"`, error);
    }
  }

  async duplicateDua(id: string): Promise<Dua> {
    const existing = await this.getDuaById(id);
    if (!existing) {
      throw new NotFoundError(`Dua "${id}" not found`);
    }

    const cloneImages = (images: DuaImage[]): DuaImage[] =>
      images.map((img) => ({
        ...img,
        id: generateId("img"),
        createdAt: new Date().toISOString(),
      }));

    return this.createDua({
      title: `${existing.title} (Copy)`,
      notes: existing.notes,
      categoryId: existing.category?.id ?? null,
      tagIds: existing.tags.map((t) => t.id),
      isFavorite: existing.isFavorite,
      duaSection: { images: cloneImages(existing.duaSection.images) },
      meaningSection: {
        text: existing.meaningSection.text,
        images: cloneImages(existing.meaningSection.images),
      },
      benefitsSection: {
        text: existing.benefitsSection.text,
        images: cloneImages(existing.benefitsSection.images),
      },
      reference: existing.reference,
    });
  }

  async toggleFavorite(id: string): Promise<Dua> {
    const existing = await this.getDuaById(id);
    if (!existing) {
      throw new NotFoundError(`Dua "${id}" not found`);
    }

    const nextFavorite = existing.isFavorite ? 0 : 1;
    const now = new Date().toISOString();

    try {
      await this.db.runAsync(
        "UPDATE duas SET is_favorite = ?, updated_at = ? WHERE id = ?",
        [nextFavorite, now, id],
      );
      const updated = await this.getDuaById(id);
      if (!updated) {
        throw new DatabaseError(
          `Dua "${id}" could not be retrieved after toggling favorite`,
        );
      }
      return updated;
    } catch (error) {
      if (error instanceof DatabaseError) {
        throw error;
      }
      throw new DatabaseError(
        `Failed to toggle favorite for dua "${id}"`,
        error,
      );
    }
  }

  async addImagesToSection(
    duaId: string,
    section: DuaSectionType,
    images: NewDuaImageInput[],
  ): Promise<DuaImage[]> {
    if (!isValidDuaSection(section)) {
      throw new ValidationError(`Invalid section "${String(section)}"`);
    }

    const existing = await this.getDuaById(duaId);
    if (!existing) {
      throw new NotFoundError(`Dua "${duaId}" not found`);
    }

    const now = new Date().toISOString();
    const inserted: DuaImage[] = [];

    try {
      await this.db.withTransactionAsync(async () => {
        for (const img of images) {
          const fullImage: DuaImage = {
            ...img,
            id: img.id || generateId("img"),
            duaId,
            section,
            createdAt: img.createdAt || now,
          };
          await this.insertImageRow(fullImage);
          inserted.push(fullImage);
        }
        await this.db.runAsync("UPDATE duas SET updated_at = ? WHERE id = ?", [
          now,
          duaId,
        ]);
      });
      return inserted;
    } catch (error) {
      throw new DatabaseError(
        `Failed to add images to section "${section}"`,
        error,
      );
    }
  }

  async reorderSectionImages(
    duaId: string,
    section: DuaSectionType,
    orderedImageIds: string[],
  ): Promise<void> {
    if (!isValidDuaSection(section)) {
      throw new ValidationError(`Invalid section "${String(section)}"`);
    }

    const now = new Date().toISOString();

    try {
      await this.db.withTransactionAsync(async () => {
        for (let index = 0; index < orderedImageIds.length; index += 1) {
          const imageId = orderedImageIds[index];
          if (!imageId) continue;
          await this.db.runAsync(
            "UPDATE dua_images SET display_order = ? WHERE id = ? AND dua_id = ? AND section = ?",
            [index, imageId, duaId, section],
          );
        }
        await this.db.runAsync("UPDATE duas SET updated_at = ? WHERE id = ?", [
          now,
          duaId,
        ]);
      });
    } catch (error) {
      throw new DatabaseError(
        `Failed to reorder images in section "${section}"`,
        error,
      );
    }
  }

  async removeImage(imageId: string): Promise<void> {
    try {
      const result = await this.db.runAsync(
        "DELETE FROM dua_images WHERE id = ?",
        [imageId],
      );
      if (result.changes === 0) {
        throw new NotFoundError(`Image "${imageId}" not found`);
      }
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw error;
      }
      throw new DatabaseError(`Failed to remove image "${imageId}"`, error);
    }
  }

  async getAllReferencedImageUris(): Promise<string[]> {
    try {
      const rows = await this.db.getAllAsync<{
        original_uri: string;
        thumbnail_uri: string | null;
      }>("SELECT original_uri, thumbnail_uri FROM dua_images");

      const uris = new Set<string>();
      for (const row of rows) {
        if (row.original_uri) {
          uris.add(row.original_uri);
        }
        if (row.thumbnail_uri) {
          uris.add(row.thumbnail_uri);
        }
      }
      return Array.from(uris);
    } catch (error) {
      throw new DatabaseError("Failed to fetch referenced image URIs", error);
    }
  }

  async createCategory(name: string): Promise<Category> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new ValidationError("Category name is required");
    }

    const now = new Date().toISOString();
    const id = generateId("cat");

    try {
      await this.db.runAsync(
        "INSERT INTO categories (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
        [id, trimmed, now, now],
      );
      return { id, name: trimmed, createdAt: now, updatedAt: now };
    } catch (error) {
      throw new DatabaseError(`Failed to create category "${trimmed}"`, error);
    }
  }

  async listCategories(): Promise<Category[]> {
    try {
      const rows = await this.db.getAllAsync<CategoryRow>(
        "SELECT * FROM categories ORDER BY name COLLATE NOCASE ASC",
      );
      return rows.map(mapCategoryRow);
    } catch (error) {
      throw new DatabaseError("Failed to list categories", error);
    }
  }

  async updateCategory(id: string, name: string): Promise<Category> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new ValidationError("Category name is required");
    }

    const now = new Date().toISOString();
    try {
      const result = await this.db.runAsync(
        "UPDATE categories SET name = ?, updated_at = ? WHERE id = ?",
        [trimmed, now, id],
      );
      if (result.changes === 0) {
        throw new NotFoundError(`Category "${id}" not found`);
      }
      const row = await this.db.getFirstAsync<CategoryRow>(
        "SELECT * FROM categories WHERE id = ?",
        [id],
      );
      if (!row) {
        throw new NotFoundError(`Category "${id}" not found`);
      }
      return mapCategoryRow(row);
    } catch (error) {
      if (error instanceof NotFoundError || error instanceof ValidationError) {
        throw error;
      }
      throw new DatabaseError(`Failed to update category "${id}"`, error);
    }
  }

  async deleteCategory(id: string): Promise<void> {
    try {
      const result = await this.db.runAsync(
        "DELETE FROM categories WHERE id = ?",
        [id],
      );
      if (result.changes === 0) {
        throw new NotFoundError(`Category "${id}" not found`);
      }
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw error;
      }
      throw new DatabaseError(`Failed to delete category "${id}"`, error);
    }
  }

  async createTag(name: string): Promise<Tag> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new ValidationError("Tag name is required");
    }

    const now = new Date().toISOString();
    const id = generateId("tag");

    try {
      await this.db.runAsync(
        "INSERT INTO tags (id, name, created_at) VALUES (?, ?, ?)",
        [id, trimmed, now],
      );
      return { id, name: trimmed, createdAt: now };
    } catch (error) {
      throw new DatabaseError(`Failed to create tag "${trimmed}"`, error);
    }
  }

  async listTags(): Promise<Tag[]> {
    try {
      const rows = await this.db.getAllAsync<TagRow>(
        "SELECT * FROM tags ORDER BY name COLLATE NOCASE ASC",
      );
      return rows.map(mapTagRow);
    } catch (error) {
      throw new DatabaseError("Failed to list tags", error);
    }
  }

  async deleteTag(id: string): Promise<void> {
    try {
      const result = await this.db.runAsync("DELETE FROM tags WHERE id = ?", [
        id,
      ]);
      if (result.changes === 0) {
        throw new NotFoundError(`Tag "${id}" not found`);
      }
    } catch (error) {
      if (error instanceof NotFoundError) {
        throw error;
      }
      throw new DatabaseError(`Failed to delete tag "${id}"`, error);
    }
  }

  private async insertImageRow(img: DuaImage): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO dua_images (
        id, dua_id, section, original_uri, thumbnail_uri,
        display_order, mime_type, file_size_bytes, width, height,
        checksum_sha256, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        img.id,
        img.duaId,
        img.section,
        img.originalUri,
        img.thumbnailUri,
        img.displayOrder,
        img.mimeType,
        img.fileSizeBytes,
        img.width,
        img.height,
        img.checksumSha256,
        img.createdAt,
      ],
    );
  }

  private async hydrateDua(row: DuaRow): Promise<Dua> {
    const [imageRows, tagRows] = await Promise.all([
      this.db.getAllAsync<DuaImageRow>(
        "SELECT * FROM dua_images WHERE dua_id = ? ORDER BY display_order ASC, created_at ASC",
        [row.id],
      ),
      this.db.getAllAsync<TagRow>(
        `SELECT t.* FROM tags t
         INNER JOIN dua_tags dt ON dt.tag_id = t.id
         WHERE dt.dua_id = ?
         ORDER BY t.name COLLATE NOCASE ASC`,
        [row.id],
      ),
    ]);

    const images = imageRows.map(mapImageRow);

    const category: Category | undefined =
      row.category_id &&
      row.category_name &&
      row.category_created_at &&
      row.category_updated_at
        ? {
            id: row.category_id,
            name: row.category_name,
            createdAt: row.category_created_at,
            updatedAt: row.category_updated_at,
          }
        : undefined;

    return {
      id: row.id,
      title: row.title,
      notes: row.notes ?? undefined,
      category,
      tags: tagRows.map(mapTagRow),
      isFavorite: row.is_favorite === 1,
      duaSection: {
        images: images.filter((img) => img.section === "dua"),
      },
      meaningSection: {
        text: row.meaning_text,
        images: images.filter((img) => img.section === "meaning"),
      },
      benefitsSection: {
        text: row.benefits_text,
        images: images.filter((img) => img.section === "benefits"),
      },
      reference: buildReference(row),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
