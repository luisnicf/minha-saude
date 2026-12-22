import { afterEach, describe, expect, it, vi } from 'vitest';
import initSqlJs from 'sql.js';

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: 'node_modules/sql.js/dist/sql-wasm.wasm',
}));

import {
  DatabaseService,
  isQuotaExceededError,
  loadWebDbBytes,
  saveWebDbBytes,
  WebStorageError,
} from './connection';
import { DEFAULT_PROFILE_ID, MIGRATIONS } from './migrations';

interface FakeIdbBehavior {
  openError?: Error;
  storedValue?: unknown;
  readError?: Error;
  writeError?: Error;
  abortError?: Error;
}

function installFakeIndexedDb(behavior: FakeIdbBehavior) {
  let currentValue = behavior.storedValue;
  let currentRevision: number | undefined;

  const fakeIdb = {
    open() {
      const req: Record<string, unknown> = {
        result: null,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        if (behavior.openError) {
          req.error = behavior.openError;
          if (typeof req.onerror === 'function') (req.onerror as () => void)();
          return;
        }

        const fakeDb = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => undefined,
          transaction(_store: string, mode: string) {
            let pending = 0;
            let aborted = false;
            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              abort() {
                aborted = true;
                queueMicrotask(() => {
                  if (typeof tx.onabort === 'function') {
                    (tx.onabort as () => void)();
                  }
                });
              },
              objectStore() {
                return {
                  get(key: string) {
                    pending += 1;
                    const getReq: Record<string, unknown> = {
                      result: undefined,
                      error: null,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      if (behavior.readError) {
                        getReq.error = behavior.readError;
                        if (typeof getReq.onerror === 'function') {
                          (getReq.onerror as () => void)();
                        }
                        return;
                      }
                      getReq.result =
                        key === 'minha_saude_db'
                          ? currentValue
                          : key === 'minha_saude_db:revision'
                            ? currentRevision
                            : undefined;
                      if (typeof getReq.onsuccess === 'function') {
                        (getReq.onsuccess as () => void)();
                      }
                      pending -= 1;
                      if (pending === 0 && !aborted) {
                        if (typeof tx.oncomplete === 'function') {
                          (tx.oncomplete as () => void)();
                        }
                      }
                    });
                    return getReq;
                  },
                  put(val: unknown, key: string) {
                    pending += 1;
                    const putReq: Record<string, unknown> = {
                      error: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      if (behavior.writeError) {
                        putReq.error = behavior.writeError;
                        tx.error = behavior.writeError;
                        if (typeof putReq.onerror === 'function') {
                          (putReq.onerror as () => void)();
                        }
                        if (typeof tx.onerror === 'function') {
                          (tx.onerror as () => void)();
                        }
                        return;
                      }
                      if (behavior.abortError || aborted) {
                        tx.error = behavior.abortError;
                        if (typeof tx.onabort === 'function') {
                          (tx.onabort as () => void)();
                        }
                        return;
                      }
                      if (mode === 'readwrite') {
                        if (key === 'minha_saude_db') currentValue = val;
                        if (key === 'minha_saude_db:revision') {
                          currentRevision = Number(val);
                        }
                      }
                      pending -= 1;
                      if (pending === 0 && typeof tx.oncomplete === 'function') {
                        (tx.oncomplete as () => void)();
                      }
                    });
                    return putReq;
                  },
                };
              },
            };
            return tx;
          },
        };

        req.result = fakeDb;
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
      });

      return req;
    },
  };

  Object.defineProperty(globalThis, 'indexedDB', {
    value: fakeIdb,
    configurable: true,
    writable: true,
  });

  return {
    getStored: () => currentValue,
    getRevision: () => currentRevision,
    setWriteError: (error?: Error) => {
      if (error) behavior.writeError = error;
      else delete behavior.writeError;
    },
  };
}

function installFakeWebLocks() {
  const queues = new Map<string, Promise<void>>();
  const locks = {
    request<T>(
      name: string,
      options: { mode: 'shared' | 'exclusive' },
      callback: (lock: unknown) => Promise<T>
    ): Promise<T> {
      const previous = queues.get(name) ?? Promise.resolve();
      let release!: () => void;
      const current = new Promise<void>((resolve) => {
        release = resolve;
      });
      const queued = previous.then(() => current);
      queues.set(name, queued);
      return previous
        .then(() => callback({ name, mode: options.mode }))
        .finally(() => {
          release();
          if (queues.get(name) === queued) queues.delete(name);
        });
    },
  };
  Object.defineProperty(globalThis, 'navigator', {
    value: { locks },
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', {
    value: undefined,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    value: undefined,
    configurable: true,
    writable: true,
  });
});

describe('Persistência Web (IndexedDB / sql.js) — Sprint 2A', () => {
  it('detecta corretamente QuotaExceededError em diferentes formatos de erro', () => {
    const domQuota = new Error('Storage limit exceeded');
    domQuota.name = 'QuotaExceededError';
    expect(isQuotaExceededError(domQuota)).toBe(true);
    expect(isQuotaExceededError({ code: 22 })).toBe(true);
    expect(isQuotaExceededError(new Error('disk quota reached'))).toBe(true);
    expect(isQuotaExceededError(new Error('network error'))).toBe(false);
  });

  it('grava e lê bytes válidos no IndexedDB preservando integridade', async () => {
    const store = installFakeIndexedDb({});
    const payload = new Uint8Array([83, 81, 76, 105, 116, 101]);

    await saveWebDbBytes(payload);
    expect(store.getStored()).toEqual(payload);

    const loaded = await loadWebDbBytes();
    expect(loaded).toEqual(payload);
  });

  it('NUNCA silencia QuotaExceededError em saveWebDbBytes', async () => {
    const quotaErr = new Error('Quota exceeded');
    quotaErr.name = 'QuotaExceededError';
    installFakeIndexedDb({ writeError: quotaErr });

    await expect(saveWebDbBytes(new Uint8Array([1, 2, 3]))).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof WebStorageError && err.code === 'QUOTA_EXCEEDED'
    );
  });

  it('propaga falha de transação abortada em saveWebDbBytes', async () => {
    installFakeIndexedDb({ abortError: new Error('Transaction aborted') });

    await expect(saveWebDbBytes(new Uint8Array([1, 2, 3]))).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof WebStorageError && err.code === 'IDB_WRITE_FAILED'
    );
  });

  it('propaga IDB_UNAVAILABLE quando IndexedDB está bloqueado ao abrir', async () => {
    installFakeIndexedDb({ openError: new Error('Blocked by privacy mode') });

    await expect(loadWebDbBytes()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof WebStorageError && err.code === 'IDB_UNAVAILABLE'
    );
  });

  it('rejeita com DB_CORRUPTED se o valor salvo no IndexedDB for inválido ou vazio', async () => {
    installFakeIndexedDb({ storedValue: new Uint8Array([]) });

    await expect(loadWebDbBytes()).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof WebStorageError && err.code === 'DB_CORRUPTED'
    );
  });

  it('serializa leituras concorrentes até a transação terminar', async () => {
    installFakeIndexedDb({});
    const database = new DatabaseService();
    await database.initialize();
    await database.run(
      'CREATE TABLE queue_probe (id INTEGER PRIMARY KEY NOT NULL);'
    );

    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    let releaseTransaction!: () => void;
    const transactionGate = new Promise<void>((resolve) => {
      releaseTransaction = resolve;
    });

    const transaction = database.transaction(async (tx) => {
      await tx.run('INSERT INTO queue_probe (id) VALUES (1);');
      markStarted();
      await transactionGate;
      await tx.run('INSERT INTO queue_probe (id) VALUES (2);');
    });
    await started;

    let queryFinished = false;
    const read = database
      .query<{ total: number }>(
        'SELECT COUNT(*) AS total FROM queue_probe;'
      )
      .then((rows) => {
        queryFinished = true;
        return rows;
      });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(queryFinished).toBe(false);

    releaseTransaction();
    await transaction;
    expect(await read).toEqual([{ total: 2 }]);
  });

  it('restaura banco em memória se a persistência falhar após executar SQL', async () => {
    const store = installFakeIndexedDb({});
    const database = new DatabaseService();
    await database.initialize();
    await database.run(
      'CREATE TABLE persistence_probe (id INTEGER PRIMARY KEY NOT NULL);'
    );
    const persistedBefore = store.getStored();
    expect(persistedBefore).toBeInstanceOf(Uint8Array);

    const quotaError = new Error('Quota exceeded');
    quotaError.name = 'QuotaExceededError';
    store.setWriteError(quotaError);

    await expect(
      database.run('INSERT INTO persistence_probe (id) VALUES (1);')
    ).rejects.toMatchObject({ code: 'QUOTA_EXCEEDED' });

    store.setWriteError();
    expect(
      await database.query<{ total: number }>(
        'SELECT COUNT(*) AS total FROM persistence_probe;'
      )
    ).toEqual([{ total: 0 }]);
    expect(store.getStored()).toEqual(persistedBefore);
  });

  it('restaura estado anterior quando a persistência da transação falha', async () => {
    const store = installFakeIndexedDb({});
    const database = new DatabaseService();
    await database.initialize();
    await database.run(
      'CREATE TABLE transaction_persistence_probe (id INTEGER PRIMARY KEY NOT NULL);'
    );
    const persistedBefore = store.getStored();

    const writeError = new Error('IndexedDB write failed');
    store.setWriteError(writeError);
    await expect(
      database.transaction(async (tx) => {
        await tx.run(
          'INSERT INTO transaction_persistence_probe (id) VALUES (1);'
        );
      })
    ).rejects.toMatchObject({ code: 'IDB_WRITE_FAILED' });

    store.setWriteError();
    expect(
      await database.query<{ total: number }>(
        'SELECT COUNT(*) AS total FROM transaction_persistence_probe;'
      )
    ).toEqual([{ total: 0 }]);
    expect(store.getStored()).toEqual(persistedBefore);
  });

  it('coordena duas instâncias e mantém leitura e snapshot consistentes durante uma gravação', async () => {
    installFakeIndexedDb({});
    installFakeWebLocks();
    const firstTab = new DatabaseService();
    await firstTab.initialize();
    await firstTab.run(
      'CREATE TABLE multi_tab_probe (id INTEGER PRIMARY KEY NOT NULL);'
    );
    const secondTab = new DatabaseService();
    await secondTab.initialize();

    let markStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      markStarted = resolve;
    });
    let releaseWrite!: () => void;
    const writeGate = new Promise<void>((resolve) => {
      releaseWrite = resolve;
    });
    const firstWrite = firstTab.transaction(async (tx) => {
      await tx.run('INSERT INTO multi_tab_probe (id) VALUES (1);');
      markStarted();
      await writeGate;
    });
    await started;

    let readFinished = false;
    const read = secondTab
      .readSnapshot(async (tx) => {
        const rows = await tx.query<{ total: number }>(
          'SELECT COUNT(*) AS total FROM multi_tab_probe;'
        );
        readFinished = true;
        return rows;
      });
    const secondWrite = secondTab.transaction(async (tx) => {
      await tx.run('INSERT INTO multi_tab_probe (id) VALUES (2);');
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(readFinished).toBe(false);
    releaseWrite();
    await firstWrite;
    expect(await read).toEqual([{ total: 1 }]);
    await secondWrite;
    expect(
      await firstTab.query<{ total: number }>(
        'SELECT COUNT(*) AS total FROM multi_tab_probe;'
      )
    ).toEqual([{ total: 2 }]);
  });

  it('fallback sem Web Locks rejeita revisão obsoleta sem sobrescrever dados', async () => {
    const store = installFakeIndexedDb({});
    const firstRevision = await saveWebDbBytes(new Uint8Array([1, 2, 3]), 0);
    expect(firstRevision).toBe(1);

    await expect(
      saveWebDbBytes(new Uint8Array([9, 9, 9]), 0)
    ).rejects.toMatchObject({ code: 'CONCURRENT_WRITE' });
    expect(store.getStored()).toEqual(new Uint8Array([1, 2, 3]));
    expect(store.getRevision()).toBe(1);
  });

  it('inicializa duas instâncias em paralelo sem reaplicar migrations', async () => {
    installFakeIndexedDb({});
    installFakeWebLocks();
    const SQL = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
    const legacyDb = new SQL.Database();
    for (const statement of MIGRATIONS[0].statements) {
      legacyDb.exec(statement);
    }
    legacyDb.exec(`
      CREATE TABLE schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);
    legacyDb.run(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, ?, ?);',
      [MIGRATIONS[0].name, '2026-01-01T00:00:00.000Z']
    );
    legacyDb.run(
      `INSERT INTO doctors (
        id, name, created_at, updated_at
      ) VALUES ('legacy-doctor', 'Médica legada', '2026-01-01', '2026-01-01');`
    );
    await saveWebDbBytes(legacyDb.export());
    legacyDb.close();

    const firstTab = new DatabaseService();
    const secondTab = new DatabaseService();
    await Promise.all([firstTab.initialize(), secondTab.initialize()]);

    const migrations = await firstTab.query<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version;'
    );
    expect(migrations.map((row) => Number(row.version))).toEqual(
      MIGRATIONS.map((migration) => migration.version)
    );
    expect(
      await secondTab.query('PRAGMA foreign_key_check;')
    ).toEqual([]);
    expect(
      await secondTab.query<{ profile_id: string; name: string }>(
        'SELECT profile_id, name FROM doctors WHERE id = ?;',
        ['legacy-doctor']
      )
    ).toEqual([{ profile_id: DEFAULT_PROFILE_ID, name: 'Médica legada' }]);
  });

  it('conclui migrations concorrentes sem Web Locks usando revisão otimista', async () => {
    installFakeIndexedDb({});
    const SQL = await initSqlJs({
      locateFile: () => 'node_modules/sql.js/dist/sql-wasm.wasm',
    });
    const legacyDb = new SQL.Database();
    for (const statement of MIGRATIONS[0].statements) {
      legacyDb.exec(statement);
    }
    legacyDb.exec(`
      CREATE TABLE schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);
    legacyDb.run(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (1, ?, ?);',
      [MIGRATIONS[0].name, '2026-01-01T00:00:00.000Z']
    );
    legacyDb.run(
      `INSERT INTO doctors (
        id, name, created_at, updated_at
      ) VALUES ('legacy-doctor', 'Médica legada', '2026-01-01', '2026-01-01');`
    );
    await saveWebDbBytes(legacyDb.export());
    legacyDb.close();

    const firstTab = new DatabaseService();
    const secondTab = new DatabaseService();
    await Promise.all([firstTab.initialize(), secondTab.initialize()]);

    const migrations = await firstTab.query<{ version: number }>(
      'SELECT version FROM schema_migrations ORDER BY version;'
    );
    expect(migrations.map((row) => Number(row.version))).toEqual(
      MIGRATIONS.map((migration) => migration.version)
    );
    expect(await secondTab.query('PRAGMA foreign_key_check;')).toEqual([]);
    expect(
      await secondTab.query<{ profile_id: string; name: string }>(
        'SELECT profile_id, name FROM doctors WHERE id = ?;',
        ['legacy-doctor']
      )
    ).toEqual([{ profile_id: DEFAULT_PROFILE_ID, name: 'Médica legada' }]);
  });
});
