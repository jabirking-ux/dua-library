import { invoke } from '@tauri-apps/api/core';
import { DuaRepository, NewDuaImageInput } from '@/features/duas/repositories/DuaRepository';
import {
  Category,
  Dua,
  DuaFilter,
  DuaImage,
  DuaSectionType,
  Tag,
} from '@/features/duas/types/dua';

/**
 * Tauri-backed DuaRepository that delegates all SQLite operations
 * to the Rust backend via `@tauri-apps/api/core`.
 */
export class TauriDuaRepository implements DuaRepository {
  async listDuas(filter: DuaFilter): Promise<Dua[]> {
    return invoke<Dua[]>('list_duas_cmd', { filter });
  }

  async countDuas(filter: DuaFilter): Promise<number> {
    const items = await this.listDuas({ ...filter, limit: 100000, offset: 0 });
    return items.length;
  }

  async getDuaById(id: string): Promise<Dua | null> {
    return invoke<Dua | null>('get_dua_by_id_cmd', { id });
  }

  async createDua(dua: Dua): Promise<Dua> {
    return invoke<Dua>('save_dua_cmd', { dua });
  }

  async updateDua(id: string, dua: Dua): Promise<Dua> {
    return invoke<Dua>('save_dua_cmd', { dua: { ...dua, id } });
  }

  async deleteDua(id: string): Promise<void> {
    await invoke<void>('delete_dua_cmd', { id });
  }

  async duplicateDua(sourceId: string): Promise<Dua> {
    const source = await this.getDuaById(sourceId);
    if (!source) {
      throw new Error(`Dua not found: ${sourceId}`);
    }
    const now = new Date().toISOString();
    const newId = `dua_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const copy: Dua = {
      ...source,
      id: newId,
      title: `${source.title} (Copy)`,
      isFavorite: false,
      createdAt: now,
      updatedAt: now,
    };
    return this.createDua(copy);
  }

  async toggleFavorite(id: string): Promise<Dua> {
    return invoke<Dua>('toggle_favorite_cmd', { id });
  }

  async addImagesToSection(
    duaId: string,
    section: DuaSectionType,
    images: NewDuaImageInput[],
  ): Promise<DuaImage[]> {
    const dua = await this.getDuaById(duaId);
    if (!dua) return [];
    const now = new Date().toISOString();
    const created: DuaImage[] = images.map((img, idx) => ({
      ...img,
      id: `img_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 8)}`,
      duaId,
      section,
      createdAt: now,
    }));
    if (section === 'dua') {
      dua.duaSection.images.push(...created);
    } else if (section === 'meaning') {
      dua.meaningSection.images.push(...created);
    } else {
      dua.benefitsSection.images.push(...created);
    }
    await this.updateDua(duaId, dua);
    return created;
  }

  async reorderSectionImages(
    duaId: string,
    section: DuaSectionType,
    orderedImageIds: string[],
  ): Promise<void> {
    const dua = await this.getDuaById(duaId);
    if (!dua) return;
    const reorder = (imgs: DuaImage[]) => {
      const map = new Map(imgs.map((img) => [img.id, img]));
      return orderedImageIds
        .map((id, idx) => {
          const img = map.get(id);
          return img ? { ...img, displayOrder: idx } : null;
        })
        .filter((x): x is DuaImage => x !== null);
    };
    if (section === 'dua') {
      dua.duaSection.images = reorder(dua.duaSection.images);
    } else if (section === 'meaning') {
      dua.meaningSection.images = reorder(dua.meaningSection.images);
    } else {
      dua.benefitsSection.images = reorder(dua.benefitsSection.images);
    }
    await this.updateDua(duaId, dua);
  }

  async removeImage(imageId: string): Promise<void> {
    const all = await this.listDuas({ limit: 100000, offset: 0 });
    for (const dua of all) {
      const before =
        dua.duaSection.images.length +
        dua.meaningSection.images.length +
        dua.benefitsSection.images.length;
      dua.duaSection.images = dua.duaSection.images.filter((i) => i.id !== imageId);
      dua.meaningSection.images = dua.meaningSection.images.filter((i) => i.id !== imageId);
      dua.benefitsSection.images = dua.benefitsSection.images.filter((i) => i.id !== imageId);
      const after =
        dua.duaSection.images.length +
        dua.meaningSection.images.length +
        dua.benefitsSection.images.length;
      if (after !== before) {
        await this.updateDua(dua.id, dua);
        break;
      }
    }
  }

  async getAllReferencedImageUris(): Promise<string[]> {
    const all = await this.listDuas({ limit: 100000, offset: 0 });
    const uris: string[] = [];
    for (const dua of all) {
      for (const img of [
        ...dua.duaSection.images,
        ...dua.meaningSection.images,
        ...dua.benefitsSection.images,
      ]) {
        uris.push(img.originalUri);
      }
    }
    return uris;
  }

  async listCategories(): Promise<Category[]> {
    return invoke<Category[]>('list_categories_cmd');
  }

  async createCategory(name: string): Promise<Category> {
    return invoke<Category>('create_category_cmd', { name });
  }

  async updateCategory(id: string, newName: string): Promise<Category> {
    await invoke<void>('update_category_cmd', { id, newName });
    const all = await this.listCategories();
    const found = all.find((c) => c.id === id);
    if (!found) throw new Error(`Category not found: ${id}`);
    return found;
  }

  async deleteCategory(id: string): Promise<void> {
    await invoke<void>('delete_category_cmd', { id });
  }

  async listTags(): Promise<Tag[]> {
    return invoke<Tag[]>('list_tags_cmd');
  }

  async createTag(name: string): Promise<Tag> {
    return invoke<Tag>('create_tag_cmd', { name });
  }

  async deleteTag(id: string): Promise<void> {
    await invoke<void>('delete_tag_cmd', { id });
  }
}
