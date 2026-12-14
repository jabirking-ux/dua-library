import { create } from "zustand";
import { TauriDuaRepository } from "@/core/tauri/tauriDuaRepository";
import { SqliteDuaRepository } from "@/features/duas/repositories/SqliteDuaRepository";
import { DuaRepository } from "@/features/duas/repositories/DuaRepository";
import { Category, Dua, DuaFilter, Tag } from "@/features/duas/types/dua";

interface DuaStoreState {
  duas: Dua[];
  categories: Category[];
  tags: Tag[];
  filter: DuaFilter;
  isLoading: boolean;
  error: string | null;
  repository: DuaRepository | null;

  initialize: () => Promise<void>;
  refreshDuas: () => Promise<void>;
  setFilter: (partial: Partial<DuaFilter>) => Promise<void>;
  getDuaById: (id: string) => Promise<Dua | null>;
  createDua: (dua: Dua) => Promise<Dua>;
  updateDua: (dua: Dua) => Promise<Dua>;
  deleteDua: (id: string) => Promise<void>;
  duplicateDua: (id: string) => Promise<Dua>;
  toggleFavorite: (id: string) => Promise<void>;
  createCategory: (name: string) => Promise<Category>;
  renameCategory: (id: string, newName: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  createTag: (name: string) => Promise<Tag>;
  deleteTag: (id: string) => Promise<void>;
}

export const useDuaStore = create<DuaStoreState>((set, get) => ({
  duas: [],
  categories: [],
  tags: [],
  filter: { sortOrder: "recentlyUpdated", limit: 25, offset: 0 },
  isLoading: false,
  error: null,
  repository: null,

  initialize: async () => {
    set({ isLoading: true, error: null });
    try {
      const isTauri =
        typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
      const repo: DuaRepository = isTauri
        ? new TauriDuaRepository()
        : new SqliteDuaRepository(
            await (await import("@/core/database/sqliteClient")).getDatabase(),
          );
      const [duas, categories, tags] = await Promise.all([
        repo.listDuas(get().filter),
        repo.listCategories(),
        repo.listTags(),
      ]);
      set({ repository: repo, duas, categories, tags, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error:
          err instanceof Error ? err.message : "Failed to initialize database",
      });
    }
  },

  refreshDuas: async () => {
    const repo = get().repository;
    if (!repo) return;
    set({ isLoading: true, error: null });
    try {
      const [duas, categories, tags] = await Promise.all([
        repo.listDuas(get().filter),
        repo.listCategories(),
        repo.listTags(),
      ]);
      set({ duas, categories, tags, isLoading: false });
    } catch (err) {
      set({
        isLoading: false,
        error: err instanceof Error ? err.message : "Failed to load Duas",
      });
    }
  },

  setFilter: async (partial) => {
    const nextFilter = { ...get().filter, ...partial };
    set({ filter: nextFilter });
    await get().refreshDuas();
  },

  getDuaById: async (id) => {
    const repo = get().repository;
    if (!repo) return null;
    return repo.getDuaById(id);
  },

  createDua: async (dua) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    const created = await repo.createDua(dua);
    await get().refreshDuas();
    return created;
  },

  updateDua: async (dua) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    const updated = await repo.updateDua(dua.id, dua);
    await get().refreshDuas();
    return updated;
  },

  deleteDua: async (id) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    await repo.deleteDua(id);
    await get().refreshDuas();
  },

  duplicateDua: async (id) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    const copy = await repo.duplicateDua(id);
    await get().refreshDuas();
    return copy;
  },

  toggleFavorite: async (id) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    await repo.toggleFavorite(id);
    await get().refreshDuas();
  },

  createCategory: async (name) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    const category = await repo.createCategory(name);
    await get().refreshDuas();
    return category;
  },

  renameCategory: async (id, newName) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    await repo.updateCategory(id, newName);
    await get().refreshDuas();
  },

  deleteCategory: async (id) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    await repo.deleteCategory(id);
    await get().refreshDuas();
  },

  createTag: async (name) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    const tag = await repo.createTag(name);
    await get().refreshDuas();
    return tag;
  },

  deleteTag: async (id) => {
    const repo = get().repository;
    if (!repo) throw new Error("Repository not initialized");
    await repo.deleteTag(id);
    await get().refreshDuas();
  },
}));
