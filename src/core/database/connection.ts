import { Capacitor } from '@capacitor/core';
import {
  CapacitorSQLite,
  SQLiteConnection,
  SQLiteDBConnection,
} from '@capacitor-community/sqlite';
import initSqlJs, { Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import { MIGRATIONS } from './migrations';
const DB_NAME = 'minha_saude_db';
const IDB_NAME = 'minha_saude_web_store';
const IDB_STORE = 'sqlite_files';

function sanitizeParams(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqlValue;
  });
}

async function loadWebDbBytes(): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => {
        const tx = req.result.transaction(IDB_STORE, 'readonly');
        const getReq = tx.objectStore(IDB_STORE).get(DB_NAME);
        getReq.onsuccess = () => resolve((getReq.result as Uint8Array) ?? null);
        getReq.onerror = () => resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function saveWebDbBytes(bytes: Uint8Array): Promise<void> {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(IDB_STORE);
      };
      req.onsuccess = () => {
        const tx = req.result.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(bytes, DB_NAME);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

class DatabaseService {
  private nativeSqlite: SQLiteConnection | null = null;
  private nativeDb: SQLiteDBConnection | null = null;
  private webDb: SqlJsDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private isNative = Capacitor.isNativePlatform();

  public async initialize(): Promise<void> {
    if (this.nativeDb || this.webDb) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this._connectAndMigrate();
    return this.initPromise;
  }

  private async _connectAndMigrate(): Promise<void> {
    if (this.isNative) {
      this.nativeSqlite = new SQLiteConnection(CapacitorSQLite);
      const retCC = await this.nativeSqlite.checkConnectionsConsistency();
      const isConn = (await this.nativeSqlite.isConnection(DB_NAME, false)).result;

      if (retCC.result && isConn) {
        this.nativeDb = await this.nativeSqlite.retrieveConnection(DB_NAME, false);
      } else {
        this.nativeDb = await this.nativeSqlite.createConnection(
          DB_NAME,
          false,
          'no-encryption',
          1,
          false
        );
      }

      await this.nativeDb.open();
      await this.nativeDb.execute('PRAGMA foreign_keys = ON;');
    } else {
      const SQL = await initSqlJs({
        locateFile: () => '/assets/sql-wasm.wasm',
      });
      const saved = await loadWebDbBytes();
      this.webDb = saved ? new SQL.Database(saved) : new SQL.Database();
      this.webDb.exec('PRAGMA foreign_keys = ON;');
    }

    await this.runMigrations();
    await this.persistWebStore();
  }

  private async executeRaw(sql: string): Promise<void> {
    if (this.isNative) {
      await this.nativeDb!.execute(sql);
    } else {
      this.webDb!.exec(sql);
    }
  }

  private async runMigrations(): Promise<void> {
    await this.executeRaw(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = await this.queryRaw<{ version: number }>(
      'SELECT version FROM schema_migrations;'
    );
    const appliedVersions = new Set<number>(
      appliedRows.map((row) => Number(row.version))
    );

    for (const migration of MIGRATIONS) {
      if (appliedVersions.has(migration.version)) continue;

      await this.executeRaw('BEGIN TRANSACTION;');
      try {
        for (const sql of migration.statements) {
          await this.executeRaw(sql);
        }
        await this.runRaw(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
          [migration.version, migration.name, new Date().toISOString()]
        );
        await this.executeRaw('COMMIT;');
      } catch (error) {
        await this.executeRaw('ROLLBACK;');
        throw error;
      }
    }
  }

  private async queryRaw<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const cleanParams = sanitizeParams(params);
    if (this.isNative) {
      const res = await this.nativeDb!.query(sql, cleanParams);
      return (res.values ?? []) as T[];
    }

    const stmt = this.webDb!.prepare(sql);
    if (cleanParams.length > 0) {
      stmt.bind(cleanParams);
    }
    const rows: T[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return rows;
  }

  private async runRaw(sql: string, params: unknown[] = []): Promise<void> {
    const cleanParams = sanitizeParams(params);
    if (this.isNative) {
      await this.nativeDb!.run(sql, cleanParams);
    } else {
      this.webDb!.run(sql, cleanParams);
    }
  }

  public async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = []
  ): Promise<T[]> {
    await this.initialize();
    return this.queryRaw<T>(sql, params);
  }

  public async run(sql: string, params: unknown[] = []): Promise<void> {
    await this.initialize();
    await this.runRaw(sql, params);
    await this.persistWebStore();
  }

  public async transaction(work: () => Promise<void>): Promise<void> {
    await this.initialize();
    await this.executeRaw('BEGIN TRANSACTION;');
    try {
      await work();
      await this.executeRaw('COMMIT;');
      await this.persistWebStore();
    } catch (error) {
      await this.executeRaw('ROLLBACK;');
      throw error;
    }
  }

  private async persistWebStore(): Promise<void> {
    if (!this.isNative && this.webDb) {
      const bytes = this.webDb.export();
      await saveWebDbBytes(bytes);
    }
  }
}

export const db = new DatabaseService();