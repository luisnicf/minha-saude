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

export type WebStorageErrorCode =
  | 'QUOTA_EXCEEDED'
  | 'IDB_UNAVAILABLE'
  | 'IDB_WRITE_FAILED'
  | 'IDB_READ_FAILED'
  | 'DB_CORRUPTED';

export type PersistentStorageStatus =
  | 'unknown'
  | 'granted'
  | 'denied'
  | 'unavailable';

export interface StorageManagerLike {
  persisted?: () => Promise<boolean>;
  persist?: () => Promise<boolean>;
}

let persistentStorageStatus: PersistentStorageStatus = 'unknown';

export function getWebPersistentStorageStatus(): PersistentStorageStatus {
  return persistentStorageStatus;
}

export function resetWebPersistentStorageStatusForTests(): void {
  persistentStorageStatus = 'unknown';
}

/**
 * Solicita armazenamento persistente (navigator.storage.persist) na Web,
 * verificando antes se já foi concedido (persisted()) e evitando chamadas repetidas.
 * Nunca lança erro nem interrompe a inicialização do banco.
 */
export async function requestWebPersistentStorage(
  storageManager?: StorageManagerLike | null,
  options?: { isNative?: boolean }
): Promise<PersistentStorageStatus> {
  const isNative = options?.isNative ?? Capacitor.isNativePlatform();
  if (isNative) {
    return 'unavailable';
  }
  if (persistentStorageStatus !== 'unknown') {
    return persistentStorageStatus;
  }

  const manager =
    storageManager !== undefined
      ? storageManager
      : typeof navigator !== 'undefined'
        ? (navigator.storage as StorageManagerLike | undefined)
        : undefined;

  if (!manager || typeof manager.persist !== 'function') {
    persistentStorageStatus = 'unavailable';
    return persistentStorageStatus;
  }

  try {
    if (typeof manager.persisted === 'function') {
      const alreadyPersisted = await manager.persisted();
      if (alreadyPersisted) {
        persistentStorageStatus = 'granted';
        return persistentStorageStatus;
      }
    }
    const granted = await manager.persist();
    persistentStorageStatus = granted ? 'granted' : 'denied';
    return persistentStorageStatus;
  } catch {
    persistentStorageStatus = 'denied';
    return persistentStorageStatus;
  }
}

export class WebStorageError extends Error {
  public readonly code: WebStorageErrorCode;
  public readonly originalError?: unknown;

  constructor(
    code: WebStorageErrorCode,
    message: string,
    originalError?: unknown
  ) {
    super(message);
    this.name = 'WebStorageError';
    this.code = code;
    this.originalError = originalError;
  }
}

export function isQuotaExceededError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: unknown; code?: unknown; message?: unknown };
  const name = typeof err.name === 'string' ? err.name : '';
  const message = typeof err.message === 'string' ? err.message.toLowerCase() : '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014 ||
    message.includes('quota') ||
    message.includes('storage full')
  );
}

function isHeadlessTestWithoutIndexedDb(): boolean {
  return (
    typeof indexedDB === 'undefined' &&
    (typeof window === 'undefined' || import.meta.env.MODE === 'test')
  );
}

function openWebIndexedDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(
      new WebStorageError(
        'IDB_UNAVAILABLE',
        'O armazenamento local (IndexedDB) está indisponível neste navegador. Verifique se o modo privado restrito está ativo ou tente outro navegador.'
      )
    );
  }

  return new Promise((resolve, reject) => {
    let req: IDBOpenDBRequest;
    try {
      req = indexedDB.open(IDB_NAME, 1);
    } catch (error) {
      reject(
        new WebStorageError(
          'IDB_UNAVAILABLE',
          'Não foi possível acessar o armazenamento local (IndexedDB) deste navegador.',
          error
        )
      );
      return;
    }

    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      const err = req.error;
      reject(
        new WebStorageError(
          isQuotaExceededError(err) ? 'QUOTA_EXCEEDED' : 'IDB_UNAVAILABLE',
          isQuotaExceededError(err)
            ? 'Sem espaço disponível no navegador para abrir o armazenamento local.'
            : 'O armazenamento local (IndexedDB) está bloqueado ou indisponível neste navegador.',
          err
        )
      );
    };
    req.onblocked = () => {
      reject(
        new WebStorageError(
          'IDB_UNAVAILABLE',
          'O armazenamento local está bloqueado por outra aba aberta do Minha Saúde. Feche outras abas e tente novamente.'
        )
      );
    };
  });
}

function sanitizeParams(params: unknown[]): SqlValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SqlValue;
  });
}

export async function loadWebDbBytes(): Promise<Uint8Array | null> {
  if (isHeadlessTestWithoutIndexedDb()) return null;

  const database = await openWebIndexedDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = database.transaction(IDB_STORE, 'readonly');
      const getReq = tx.objectStore(IDB_STORE).get(DB_NAME);
      getReq.onsuccess = () => {
        const raw = getReq.result;
        database.close();
        if (raw === undefined || raw === null) {
          resolve(null);
          return;
        }
        if (raw instanceof Uint8Array) {
          if (raw.byteLength === 0) {
            reject(
              new WebStorageError(
                'DB_CORRUPTED',
                'Os dados locais armazenados estão vazios ou corrompidos.'
              )
            );
            return;
          }
          resolve(raw);
          return;
        }
        if (raw instanceof ArrayBuffer) {
          if (raw.byteLength === 0) {
            reject(
              new WebStorageError(
                'DB_CORRUPTED',
                'Os dados locais armazenados estão vazios ou corrompidos.'
              )
            );
            return;
          }
          resolve(new Uint8Array(raw));
          return;
        }
        reject(
          new WebStorageError(
            'DB_CORRUPTED',
            'Formato inesperado encontrado no banco de dados local.'
          )
        );
      };
      getReq.onerror = () => {
        const err = getReq.error;
        database.close();
        reject(
          new WebStorageError(
            'IDB_READ_FAILED',
            'Não foi possível ler o banco de dados salvo no navegador.',
            err
          )
        );
      };
      tx.onabort = () => {
        const err = tx.error;
        database.close();
        reject(
          new WebStorageError(
            'IDB_READ_FAILED',
            'A leitura do armazenamento local foi interrompida.',
            err
          )
        );
      };
    } catch (error) {
      database.close();
      reject(
        new WebStorageError(
          'IDB_READ_FAILED',
          'Falha inesperada ao acessar o banco de dados local.',
          error
        )
      );
    }
  });
}

export async function saveWebDbBytes(bytes: Uint8Array): Promise<void> {
  if (isHeadlessTestWithoutIndexedDb()) return;

  const database = await openWebIndexedDb();
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      database.close();
      if (isQuotaExceededError(err)) {
        reject(
          new WebStorageError(
            'QUOTA_EXCEEDED',
            'Sem espaço disponível no navegador para salvar seus dados. Libere espaço ou exporte um backup em Configurações.',
            err
          )
        );
        return;
      }
      reject(
        new WebStorageError(
          'IDB_WRITE_FAILED',
          'Não foi possível gravar seus dados no armazenamento local do navegador. Tente novamente ou exporte um backup.',
          err
        )
      );
    };

    try {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      const putReq = tx.objectStore(IDB_STORE).put(bytes, DB_NAME);
      putReq.onerror = () => fail(putReq.error);
      tx.oncomplete = () => {
        if (settled) return;
        settled = true;
        database.close();
        resolve();
      };
      tx.onerror = () => fail(tx.error ?? putReq.error);
      tx.onabort = () => fail(tx.error ?? putReq.error);
    } catch (error) {
      fail(error);
    }
  });
}

async function deleteWebDbBytes(): Promise<void> {
  if (isHeadlessTestWithoutIndexedDb()) return;
  const database = await openWebIndexedDb();
  return new Promise((resolve, reject) => {
    try {
      const tx = database.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(DB_NAME);
      tx.oncomplete = () => {
        database.close();
        resolve();
      };
      tx.onerror = () => {
        const err = tx.error;
        database.close();
        reject(
          new WebStorageError(
            'IDB_WRITE_FAILED',
            'Não foi possível limpar o registro corrompido no armazenamento local.',
            err
          )
        );
      };
      tx.onabort = () => {
        const err = tx.error;
        database.close();
        reject(
          new WebStorageError(
            'IDB_WRITE_FAILED',
            'A limpeza do armazenamento local foi interrompida.',
            err
          )
        );
      };
    } catch (error) {
      database.close();
      reject(
        new WebStorageError(
          'IDB_WRITE_FAILED',
          'Falha ao limpar o armazenamento local.',
          error
        )
      );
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

export type PersistenceErrorListener = (error: WebStorageError | null) => void;

class DatabaseService {
  private nativeSqlite: SQLiteConnection | null = null;
  private nativeDb: SQLiteDBConnection | null = null;
  private webDb: SqlJsDatabase | null = null;
  private initPromise: Promise<void> | null = null;
  private isNative = Capacitor.isNativePlatform();
  private transactionActive = false;
  private transactionQueue: Promise<void> = Promise.resolve();
  private persistQueue: Promise<void> = Promise.resolve();
  private lastPersistenceError: WebStorageError | null = null;
  private persistenceListeners = new Set<PersistenceErrorListener>();

  public onPersistenceError(listener: PersistenceErrorListener): () => void {
    this.persistenceListeners.add(listener);
    if (this.lastPersistenceError) {
      listener(this.lastPersistenceError);
    }
    return () => {
      this.persistenceListeners.delete(listener);
    };
  }

  public getLastPersistenceError(): WebStorageError | null {
    return this.lastPersistenceError;
  }

  public clearPersistenceError(): void {
    this.notifyPersistenceError(null);
  }

  private notifyPersistenceError(error: WebStorageError | null): void {
    this.lastPersistenceError = error;
    for (const listener of this.persistenceListeners) {
      listener(error);
    }
  }

  public async exportRawStoredWebDbBytes(): Promise<Uint8Array | null> {
    if (this.isNative) return null;
    try {
      return await loadWebDbBytes();
    } catch {
      return null;
    }
  }

  public async resetCorruptedWebDb(
    confirmation: 'CONFIRMAR_REDEFINICAO_BANCO_CORROMPIDO'
  ): Promise<void> {
    if (confirmation !== 'CONFIRMAR_REDEFINICAO_BANCO_CORROMPIDO') {
      throw new Error('Confirmação explícita obrigatória para redefinir o banco.');
    }
    if (this.isNative) return;
    if (this.webDb) {
      try {
        this.webDb.close();
      } catch {
        // ignora erro ao fechar instância inválida
      }
      this.webDb = null;
    }
    this.initPromise = null;
    this.transactionActive = false;
    await deleteWebDbBytes();
    this.notifyPersistenceError(null);
    await this.initialize();
  }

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
      void requestWebPersistentStorage(undefined, { isNative: false });
      const SQL = await initSqlJs({
        locateFile: () => sqlWasmUrl,
      });
      const saved = await loadWebDbBytes();
      if (saved) {
        try {
          this.webDb = new SQL.Database(saved);
          this.webDb.exec('PRAGMA quick_check;');
        } catch (error) {
          if (this.webDb) {
            try {
              this.webDb.close();
            } catch {
              // ignora falha ao fechar banco inválido
            }
            this.webDb = null;
          }
          throw new WebStorageError(
            'DB_CORRUPTED',
            'O banco de dados local salvo neste navegador parece estar corrompido. Seus bytes originais não foram apagados.',
            error
          );
        }
      } else {
        this.webDb = new SQL.Database();
      }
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
      try {
        await nextPersist;
        if (this.lastPersistenceError) {
          this.notifyPersistenceError(null);
        }
      } catch (error) {
        const storageError =
          error instanceof WebStorageError
            ? error
            : new WebStorageError(
                isQuotaExceededError(error)
                  ? 'QUOTA_EXCEEDED'
                  : 'IDB_WRITE_FAILED',
                'Não foi possível salvar os dados no armazenamento local do navegador.',
                error
              );
        this.notifyPersistenceError(storageError);
        throw storageError;
      }
    }
  }
}

export const db = new DatabaseService();