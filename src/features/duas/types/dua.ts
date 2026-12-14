export type DuaSectionType = "dua" | "meaning" | "benefits";

export interface DuaImage {
  id: string;
  duaId: string;
  section: DuaSectionType;
  originalUri: string;
  thumbnailUri: string | null;
  displayOrder: number;
  mimeType: string;
  fileSizeBytes: number;
  width: number | null;
  height: number | null;
  checksumSha256: string;
  createdAt: string;
}

/**
 * Section 1: The Dua.
 * Strictly images ONLY — never contains typed text, transliteration, or pronunciation.
 */
export interface DuaImageSection {
  images: DuaImage[];
}

/**
 * Section 2 (The Meaning) & Section 3 (The Benefits).
 * Supports both multiple uploaded images and manually typed text simultaneously.
 */
export interface DuaMixedSection {
  text: string;
  images: DuaImage[];
}

export interface DuaReference {
  source?: string;
  reference?: string;
  collection?: string;
  authenticityInfo?: string;
}

export interface Category {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: string;
}

export interface Dua {
  id: string;
  title: string;
  notes?: string;
  category?: Category;
  tags: Tag[];
  isFavorite: boolean;
  duaSection: DuaImageSection;
  meaningSection: DuaMixedSection;
  benefitsSection: DuaMixedSection;
  reference?: DuaReference;
  createdAt: string;
  updatedAt: string;
}

export type DuaSortOrder = "recentlyAdded" | "recentlyUpdated" | "alphabetical";

export interface DuaFilter {
  searchQuery?: string;
  categoryId?: string;
  tagIds?: string[];
  favoritesOnly?: boolean;
  sortOrder?: DuaSortOrder;
  limit?: number;
  offset?: number;
}
