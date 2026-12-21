import { afterEach, describe, expect, it } from 'vitest';
import {
  isQuotaExceededError,
  loadWebDbBytes,
  saveWebDbBytes,
  WebStorageError,
} from './connection';

interface FakeIdbBehavior {
  openError?: Error;
  storedValue?: unknown;
  readError?: Error;
  writeError?: Error;
  abortError?: Error;
}

function installFakeIndexedDb(behavior: FakeIdbBehavior) {
  let currentValue = behavior.storedValue;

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
            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore() {
                return {
                  get() {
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
                      getReq.result = currentValue;
                      if (typeof getReq.onsuccess === 'function') {
                        (getReq.onsuccess as () => void)();
                      }
                    });
                    return getReq;
                  },
                  put(val: unknown) {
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
                      if (behavior.abortError) {
                        tx.error = behavior.abortError;
                        if (typeof tx.onabort === 'function') {
                          (tx.onabort as () => void)();
                        }
                        return;
                      }
                      if (mode === 'readwrite') {
                        currentValue = val;
                      }
                      if (typeof tx.oncomplete === 'function') {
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
  };
}

afterEach(() => {
  Object.defineProperty(globalThis, 'indexedDB', {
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
});
