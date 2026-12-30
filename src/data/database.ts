export type SqlValue = string | number | null;

/** The few SQL calls the app needs, so tests can use a real SQLite in Node. */
export interface Database {
  exec(sql: string): Promise<void>;
  run(sql: string, params?: readonly SqlValue[]): Promise<void>;
  all<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>;
}

/** Add new steps at the end. Never edit a step that has shipped. */
const MIGRATIONS: readonly string[] = [
  `CREATE TABLE trips (
     id TEXT PRIMARY KEY NOT NULL,
     date TEXT NOT NULL,
     status TEXT NOT NULL CHECK (status IN ('planned', 'active', 'done')),
     data TEXT NOT NULL
   );
   CREATE INDEX trips_by_date ON trips (status, date);
   CREATE TABLE items (
     id TEXT PRIMARY KEY NOT NULL,
     name TEXT,
     is_held INTEGER NOT NULL DEFAULT 0 CHECK (is_held IN (0, 1))
   );
   CREATE TABLE measured_stops (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     kind TEXT NOT NULL,
     minutes INTEGER NOT NULL CHECK (minutes > 0)
   );
   CREATE INDEX measured_by_kind ON measured_stops (kind, id);
   CREATE TABLE settings (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);`,
  `CREATE TABLE my_kinds (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
   CREATE TABLE measured_travels (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     ride TEXT NOT NULL,
     source TEXT NOT NULL,
     ratio REAL NOT NULL CHECK (ratio > 0)
   );`,
  `CREATE TABLE saved_files (
     name TEXT PRIMARY KEY NOT NULL,
     text TEXT NOT NULL,
     version TEXT NOT NULL
   );`,
];

export async function migrate(db: Database): Promise<void> {
  const [row] = await db.all<{ user_version: number }>('PRAGMA user_version');
  const current = row?.user_version ?? 0;
  for (let version = current; version < MIGRATIONS.length; version += 1) {
    await db.exec(`BEGIN; ${MIGRATIONS[version]} PRAGMA user_version = ${version + 1}; COMMIT;`);
  }
}
