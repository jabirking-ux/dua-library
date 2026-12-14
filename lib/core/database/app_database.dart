import 'package:drift/drift.dart';

part 'app_database.g.dart';

@DataClassName('CategoryRow')
class Categories extends Table {
  TextColumn get id => text()();
  TextColumn get name => text().unique()();
  DateTimeColumn get createdAt => dateTime()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DataClassName('TagRow')
class Tags extends Table {
  TextColumn get id => text()();
  TextColumn get name => text().unique()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DataClassName('DuaRow')
@TableIndex(name: 'idx_duas_title', columns: {#title})
@TableIndex(name: 'idx_duas_is_favorite', columns: {#isFavorite})
@TableIndex(name: 'idx_duas_updated_at', columns: {#updatedAt})
@TableIndex(name: 'idx_duas_created_at', columns: {#createdAt})
class Duas extends Table {
  TextColumn get id => text()();
  TextColumn get title => text()();
  TextColumn get notes => text().nullable()();
  TextColumn get categoryId => text()
      .nullable()
      .references(Categories, #id, onDelete: KeyAction.setNull)();
  BoolColumn get isFavorite => boolean().withDefault(const Constant(false))();

  // Section 2 (The Meaning) and Section 3 (The Benefits) typed text.
  // Section 1 (The Dua) NEVER has a text column — images ONLY.
  TextColumn get meaningText => text().withDefault(const Constant(''))();
  TextColumn get benefitsText => text().withDefault(const Constant(''))();

  TextColumn get referenceSource => text().nullable()();
  TextColumn get referenceDetail => text().nullable()();
  TextColumn get referenceCollection => text().nullable()();
  TextColumn get referenceAuthenticity => text().nullable()();

  DateTimeColumn get createdAt => dateTime()();
  DateTimeColumn get updatedAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DataClassName('DuaTagRow')
class DuaTags extends Table {
  TextColumn get duaId =>
      text().references(Duas, #id, onDelete: KeyAction.cascade)();
  TextColumn get tagId =>
      text().references(Tags, #id, onDelete: KeyAction.cascade)();

  @override
  Set<Column> get primaryKey => {duaId, tagId};
}

@DataClassName('DuaImageRow')
@TableIndex(name: 'idx_dua_images_dua_id', columns: {#duaId})
@TableIndex(name: 'idx_dua_images_section', columns: {#section})
class DuaImages extends Table {
  TextColumn get id => text()();
  TextColumn get duaId =>
      text().references(Duas, #id, onDelete: KeyAction.cascade)();
  TextColumn get section => text()();
  TextColumn get originalPath => text()();
  TextColumn get thumbnailPath => text().nullable()();
  IntColumn get displayOrder => integer()();
  TextColumn get mimeType => text()();
  IntColumn get fileSizeBytes => integer()();
  IntColumn get width => integer().nullable()();
  IntColumn get height => integer().nullable()();
  TextColumn get checksumSha256 => text()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

@DriftDatabase(
  tables: [
    Categories,
    Tags,
    Duas,
    DuaTags,
    DuaImages,
  ],
)
class AppDatabase extends _$AppDatabase {
  AppDatabase(super.e);

  @override
  int get schemaVersion => 1;

  @override
  MigrationStrategy get migration => MigrationStrategy(
        onCreate: (Migrator m) async {
          await m.createAll();
        },
        beforeOpen: (details) async {
          await customStatement('PRAGMA foreign_keys = ON');
        },
      );
}
