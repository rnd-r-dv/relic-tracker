import { openDB, type IDBPDatabase } from 'idb';

export const DB_NAME = 'relicfighter';
// 2: adds the `roster` store. Both features share this one connection —
// opening a second would block on the version upgrade and deadlock.
const DB_VERSION = 2;

export const BATTLES = 'battles';
export const QUARANTINE = 'quarantine';
export const META = 'meta';
export const ROSTER = 'roster';

let dbPromise: Promise<IDBPDatabase> | null = null;

export function db(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(BATTLES)) database.createObjectStore(BATTLES, { keyPath: 'id' });
        if (!database.objectStoreNames.contains(QUARANTINE)) database.createObjectStore(QUARANTINE, { keyPath: 'id' });
        if (!database.objectStoreNames.contains(META)) database.createObjectStore(META);
        if (!database.objectStoreNames.contains(ROSTER)) database.createObjectStore(ROSTER);
      },
    }).then((database) => {
      // Close on external delete/upgrade attempts (e.g. `deleteDB` in tests) so
      // they can proceed instead of blocking forever on this open connection.
      database.onversionchange = () => {
        database.close();
        dbPromise = null;
      };
      return database;
    }).catch((error: unknown) => {
      // Don't cache a failed open — a transient failure (quota, browser storage
      // restrictions, etc.) must not permanently poison every later call.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}
