import * as SQLite from 'expo-sqlite';
import { APP_CONSTANTS } from '@/shared/constants/appConstants';
import { runMigrations } from './migrations';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }
  const db = await SQLite.openDatabaseAsync(APP_CONSTANTS.databaseName);
  await runMigrations(db);
  dbInstance = db;
  return db;
}
