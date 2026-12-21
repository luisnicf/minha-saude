import { Capacitor } from '@capacitor/core';
import {
  CapacitorSQLite,
  SQLiteConnection,
  SQLiteDBConnection,
} from '@capacitor-community/sqlite';
import initSqlJs, { Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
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
        const database = req.result;
        const tx = database.transaction(IDB_STORE, 'readonly');
        const getReq = tx.objectStore(IDB_STORE).get(DB_NAME);
        getReq.onsuccess = () => {
          const result = (getReq.result as Uint8Array) ?? null;
          database.close();
          resolve(result);
        };
        getReq.onerror = () => {
          database.close();
          resolve(null);
        };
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
        if (!req.result.objectStoreNames.contains(IDB_STORE)) {
          req.result.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        const database = req.result;
        const tx = database.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(bytes, DB_NAME);
        tx.oncomplete = () => {
          database.close();
          resolve();
        };
        tx.onerror = () => {
          database.close();
          resolve();
        };
        tx.onabort = () => {
          database.close();
          resolve();
        };
      };
      req.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export interface TransactionClient {
  query: <T = Record<string, unknown>>(
    sql: string,
    params?: unknown[]
  ) => Promise<T[]>;
  run: (sql: string, params?: unknown[]) => Promise<void>;
  exec: (sql: string) => Promise<void>;
}

class DatabaseService {
  private nativeSqlite: SQLiteConnection | null = null;
  private nativeDb: SQLiteDBConnection | null = null;
  private webDb: SqlJsDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private isNative = Capacitor.isNativePlatform();
  private transactionActive = false;
  private transactionQueue: Promise<void> = Promise.resolve();
  private persistQueue: Promise<void> = Promise.resolve();

  public async initialize(): Promise<void> {
    if (this.nativeDb || this.webDb) return;
    if (this.initPromise) return this.initPromise;

    const promise = this._connectAndMigrate()
      .catch((error) => {
        this.nativeDb = null;
        this.webDb = null;
        this.transactionActive = false;
        throw error;
      })
      .finally(() => {
        if (this.initPromise === promise) {
          this.initPromise = null;
        }
      });

    this.initPromise = promise;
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

      const isOpen = await this.nativeDb.isDBOpen();
      if (!isOpen.result) {
        await this.nativeDb.open();
      }
      await this.executeRaw('PRAGMA foreign_keys = ON;', false);
    } else {
      if (
        typeof navigator !== 'undefined' &&
        navigator.storage &&
        typeof navigator.storage.persist === 'function'
      ) {
        void navigator.storage.persist().catch(() => undefined);
      }
      const SQL = await initSqlJs({
        locateFile: () => sqlWasmUrl,
      });
      const saved = await loadWebDbBytes();
      this.webDb = saved ? new SQL.Database(saved) : new SQL.Database();
      this.webDb.exec('PRAGMA foreign_keys = ON;');
    }

    await this.runMigrations();
    await this.persistWebStore();
  }

  private resolveNativeTransactionFlag(useTransaction?: boolean): boolean {
    if (this.transactionActive) {
      return false;
    }
    return useTransaction ?? false;
  }

  private async executeRaw(sql: string, useTransaction?: boolean): Promise<void> {
    if (this.isNative) {
      const txFlag = this.resolveNativeTransactionFlag(useTransaction);
      await this.nativeDb!.execute(sql, txFlag);
    } else {
      this.webDb!.exec(sql);
    }
  }

  private async beginTransactionInternal(): Promise<void> {
    if (this.isNative) {
      await this.nativeDb!.beginTransaction();
    } else {
      this.webDb!.exec('BEGIN TRANSACTION;');
    }
    this.transactionActive = true;
  }

  private async commitTransactionInternal(): Promise<void> {
    if (this.isNative) {
      await this.nativeDb!.commitTransaction();
    } else {
      this.webDb!.exec('COMMIT;');
    }
    this.transactionActive = false;
  }

  private async rollbackTransactionInternal(): Promise<void> {
    if (!this.transactionActive) return;
    try {
      if (this.isNative) {
        const active = await this.nativeDb!.isTransactionActive();
        if (active.result) {
          await this.nativeDb!.rollbackTransaction();
        }
      } else {
        this.webDb!.exec('ROLLBACK;');
      }
    } catch {
      // Evita mascarar o erro original caso a transação já tenha sido encerrada
    } finally {
      this.transactionActive = false;
    }
  }

  private async runInExclusiveTransaction(
    work: (tx: TransactionClient) => Promise<void>
  ): Promise<void> {
    const runTask = async () => {
      if (this.transactionActive) {
        throw new Error('Transações aninhadas não são suportadas.');
      }

      await this.beginTransactionInternal();
      const tx: TransactionClient = {
        query: <T = Record<string, unknown>>(
          sql: string,
          params: unknown[] = []
        ) => this.queryRaw<T>(sql, params),
        run: (sql: string, params: unknown[] = []) =>
          this.runRaw(sql, params, false),
        exec: (sql: string) => this.executeRaw(sql, false),
      };

      try {
        await work(tx);
        await this.commitTransactionInternal();
        await this.persistWebStore();
      } catch (error) {
        await this.rollbackTransactionInternal();
        await this.persistWebStore();
        throw error;
      }
    };

    const nextInQueue = this.transactionQueue.then(runTask, runTask);
    this.transactionQueue = nextInQueue.catch(() => undefined);
    return nextInQueue;
  }

  private async runMigrations(): Promise<void> {
    await this.executeRaw(
      `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `,
      false
    );

    const appliedRows = await this.queryRaw<{ version: number }>(
      'SELECT version FROM schema_migrations;'
    );
    const appliedVersions = new Set<number>(
      appliedRows.map((row) => Number(row.version))
    );

    for (const migration of MIGRATIONS) {
      if (appliedVersions.has(migration.version)) continue;

      await this.runInExclusiveTransaction(async () => {
        for (const sql of migration.statements) {
          await this.executeRaw(sql, false);
        }
        await this.runRaw(
          'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?);',
          [migration.version, migration.name, new Date().toISOString()],
          false
        );
      });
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

  private async runRaw(
    sql: string,
    params: unknown[] = [],
    useTransaction?: boolean
  ): Promise<void> {
    const cleanParams = sanitizeParams(params);
    if (this.isNative) {
      const txFlag = this.resolveNativeTransactionFlag(useTransaction);
      await this.nativeDb!.run(sql, cleanParams, txFlag);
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
    const runTask = async () => {
      await this.runRaw(sql, params, true);
      await this.persistWebStore();
    };
    const nextInQueue = this.transactionQueue.then(runTask, runTask);
    this.transactionQueue = nextInQueue.catch(() => undefined);
    return nextInQueue;
  }

  public async transaction(
    work: (tx: TransactionClient) => Promise<void>
  ): Promise<void> {
    await this.initialize();
    return this.runInExclusiveTransaction(work);
  }

  public async execInTransaction(sql: string): Promise<void> {
    await this.initialize();
    await this.executeRaw(sql, false);
  }

  private async persistWebStore(): Promise<void> {
    if (!this.isNative && this.webDb) {
      const bytes = this.webDb.export();
      const nextPersist = this.persistQueue.then(
        () => saveWebDbBytes(bytes),
        () => saveWebDbBytes(bytes)
      );
      this.persistQueue = nextPersist.catch(() => undefined);
      await nextPersist;
    }
  }
}

export const db = new DatabaseService();