import type {
  Category,
  Dua,
  DuaFilter,
  DuaImage,
  DuaImageSection,
  DuaMixedSection,
  DuaReference,
  DuaSectionType,
  Tag,
} from "../types/dua";

export interface CreateDuaInput {
  id?: string;
  title: string;
  notes?: string;
  categoryId?: string | null;
  tagIds?: string[];
  isFavorite?: boolean;
  duaSection: DuaImageSection;
  meaningSection: DuaMixedSection;
  benefitsSection: DuaMixedSection;
  reference?: DuaReference;
}

export interface UpdateDuaInput {
  title?: string;
  notes?: string | null;
  categoryId?: string | null;
  tagIds?: string[];
  isFavorite?: boolean;
  duaSection?: DuaImageSection;
  meaningSection?: DuaMixedSection;
  benefitsSection?: DuaMixedSection;
  reference?: DuaReference | null;
}

export type NewDuaImageInput = Omit<DuaImage, "duaId" | "section">;

export interface DuaRepository {
  // Duas CRUD
  createDua(input: CreateDuaInput): Promise<Dua>;
  getDuaById(id: string): Promise<Dua | null>;
  listDuas(filter?: DuaFilter): Promise<Dua[]>;
  updateDua(id: string, input: UpdateDuaInput): Promise<Dua>;
  deleteDua(id: string): Promise<void>;
  duplicateDua(id: string): Promise<Dua>;
  toggleFavorite(id: string): Promise<Dua>;

  // Section Images
  addImagesToSection(
    duaId: string,
    section: DuaSectionType,
    images: NewDuaImageInput[],
  ): Promise<DuaImage[]>;
  reorderSectionImages(
    duaId: string,
    section: DuaSectionType,
    orderedImageIds: string[],
  ): Promise<void>;
  removeImage(imageId: string): Promise<void>;
  getAllReferencedImageUris(): Promise<string[]>;

  // Categories CRUD
  createCategory(name: string): Promise<Category>;
  listCategories(): Promise<Category[]>;
  updateCategory(id: string, name: string): Promise<Category>;
  deleteCategory(id: string): Promise<void>;

  // Tags CRUD
  createTag(name: string): Promise<Tag>;
  listTags(): Promise<Tag[]>;
  deleteTag(id: string): Promise<void>;
}
