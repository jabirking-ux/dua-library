import '../entities/dua.dart';
import '../entities/dua_section.dart';

/// Contract for persistent Dua, Category, and Tag operations.
abstract interface class DuaRepository {
  // --- Duas ---
  Future<List<Dua>> getDuas(DuaFilter filter);
  Future<int> countDuas(DuaFilter filter);
  Future<Dua?> getDuaById(String id);
  Future<Dua> createDua(Dua dua);
  Future<Dua> updateDua(Dua dua);
  Future<void> deleteDua(String id);
  Future<Dua> duplicateDua(String sourceId);
  Future<Dua> toggleFavorite(String id);

  // --- Images ---
  Future<void> addImagesToSection({
    required String duaId,
    required DuaSectionType section,
    required List<DuaImage> images,
  });
  Future<void> reorderSectionImages({
    required String duaId,
    required DuaSectionType section,
    required List<String> orderedImageIds,
  });
  Future<void> removeImage(String imageId);
  Future<List<String>> getAllReferencedImagePaths();

  // --- Categories ---
  Future<List<Category>> getCategories();
  Future<Category> createCategory(String name);
  Future<Category> renameCategory(String id, String newName);
  Future<void> deleteCategory(String id);

  // --- Tags ---
  Future<List<Tag>> getTags();
  Future<Tag> createTag(String name);
  Future<void> deleteTag(String id);
}
