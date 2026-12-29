import { openDatabaseAsync } from 'expo-sqlite';

import type { Database } from './database';

export async function openDatabase(): Promise<Database> {
  const db = await openDatabaseAsync('lakad.db');
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;');
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => {
      await db.runAsync(sql, [...params]);
    },
    all: (sql, params = []) => db.getAllAsync(sql, [...params]),
  };
}
