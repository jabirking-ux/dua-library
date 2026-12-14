import 'package:drift/native.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import 'dart:io';

import '../../core/database/app_database.dart';
import '../../core/storage/image_storage_service.dart';
import '../../core/storage/local_image_storage_service.dart';
import '../../features/backup/data/zip_backup_service.dart';
import '../../features/backup/domain/backup_service.dart';
import '../../features/duas/data/drift_dua_repository.dart';
import '../../features/duas/domain/entities/dua.dart';
import '../../features/duas/domain/repositories/dua_repository.dart';

/// Provides the Drift SQLite database instance.
final appDatabaseProvider = Provider<AppDatabase>((ref) {
  final db = AppDatabase(
    LazyDatabase(() async {
      final dir = await getApplicationDocumentsDirectory();
      final file = File(p.join(dir.path, 'dua_library.sqlite'));
      return NativeDatabase.createInBackground(file);
    }),
  );
  ref.onDispose(db.close);
  return db;
});

/// Provides the persistent local image storage service.
final imageStorageServiceProvider = Provider<ImageStorageService>((ref) {
  return LocalImageStorageService();
});

/// Provides the Dua repository.
final duaRepositoryProvider = Provider<DuaRepository>((ref) {
  return DriftDuaRepository(ref.watch(appDatabaseProvider));
});

/// Provides the ZIP backup and restore service.
final backupServiceProvider = Provider<BackupService>((ref) {
  return ZipBackupService(
    repository: ref.watch(duaRepositoryProvider),
    imageStorage: ref.watch(imageStorageServiceProvider),
  );
});

/// Current library filter state.
final duaFilterProvider = StateProvider<DuaFilter>((ref) {
  return const DuaFilter();
});

/// Filtered list of Duas.
final duaListProvider = FutureProvider<List<Dua>>((ref) async {
  final repo = ref.watch(duaRepositoryProvider);
  final filter = ref.watch(duaFilterProvider);
  return repo.getDuas(filter);
});

/// All categories.
final categoriesProvider = FutureProvider<List<Category>>((ref) async {
  return ref.watch(duaRepositoryProvider).getCategories();
});

/// All tags.
final tagsProvider = FutureProvider<List<Tag>>((ref) async {
  return ref.watch(duaRepositoryProvider).getTags();
});

/// Single Dua by ID.
final duaDetailProvider = FutureProvider.family<Dua?, String>((ref, id) async {
  return ref.watch(duaRepositoryProvider).getDuaById(id);
});
