import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getWebPersistentStorageStatus,
  requestWebPersistentStorage,
  resetWebPersistentStorageStatusForTests,
} from '../database/connection';
import {
  applyPendingServiceWorkerUpdate,
  beginCriticalServiceWorkerOperation,
  getCriticalServiceWorkerOperationCount,
  onServiceWorkerControllerChange,
  onServiceWorkerUpdate,
  registerOfflineServiceWorker,
  resetServiceWorkerStateForTests,
  requestServiceWorkerReload,
  resolveServiceWorkerPaths,
} from './registerServiceWorker';
import {
  PALETTE_STORAGE_KEY,
  readSavedPalette,
  readSavedThemeMode,
  resolveEffectiveTheme,
  THEME_MODE_STORAGE_KEY,
  THEME_STORAGE_KEY,
} from '../../shared/theme/themeStorage';
import { resolveVendorChunkName } from '../../../vite.config';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function createTestLockManager() {
  const held = new Set<string>();
  const queues = new Map<string, Array<() => void>>();

  function grant(
    name: string,
    callback: (lock: { name: string } | null) => unknown | Promise<unknown>,
    resolve: (value: unknown) => void,
    reject: (error: unknown) => void
  ) {
    held.add(name);
    Promise.resolve()
      .then(() => callback({ name }))
      .then(resolve, reject)
      .finally(() => {
        held.delete(name);
        const next = queues.get(name)?.shift();
        if (next) next();
      });
  }

  return {
    request(
      name: string,
      optionsOrCallback:
        | { ifAvailable?: boolean }
        | ((lock: { name: string } | null) => unknown | Promise<unknown>),
      callback?: (lock: { name: string } | null) => unknown | Promise<unknown>
    ): Promise<unknown> {
      const options =
        typeof optionsOrCallback === 'function' ? undefined : optionsOrCallback;
      const run =
        typeof optionsOrCallback === 'function'
          ? optionsOrCallback
          : callback;
      if (!run) return Promise.reject(new Error('Missing lock callback'));

      return new Promise((resolve, reject) => {
        if (held.has(name)) {
          if (options?.ifAvailable) {
            void Promise.resolve().then(() => run(null)).then(resolve, reject);
            return;
          }
          const queue = queues.get(name) ?? [];
          queue.push(() => grant(name, run, resolve, reject));
          queues.set(name, queue);
          return;
        }
        grant(name, run, resolve, reject);
      });
    },
  };
}

async function flushLockRelease(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('Fase 3.3 — PWA, Caminhos Relativos, Tema/Paleta, Persistência e Chunks', () => {
  beforeEach(() => {
    resetWebPersistentStorageStatusForTests();
    resetServiceWorkerStateForTests();
  });

  it('utiliza caminhos relativos em index.html para manifesto e ícones e resolve SW em raiz e subdiretório', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf-8');
    expect(html).toContain('href="./manifest.webmanifest"');
    expect(html).toContain('href="./icon-192.png"');
    expect(html).toContain('href="./apple-touch-icon.png"');
    expect(html).toContain('minha_saude_theme_mode');
    expect(html).toContain('minha_saude_palette');

    expect(resolveServiceWorkerPaths('/')).toEqual({
      scope: '/',
      swUrl: '/sw.js',
    });
    expect(resolveServiceWorkerPaths('/minha-saude')).toEqual({
      scope: '/minha-saude/',
      swUrl: '/minha-saude/sw.js',
    });
    expect(resolveServiceWorkerPaths('/minha-saude/')).toEqual({
      scope: '/minha-saude/',
      swUrl: '/minha-saude/sw.js',
    });
  });

  it('resolve corretamente tema claro, escuro, sistema e paletas (incluindo fallback para valores inválidos)', () => {
    expect(readSavedThemeMode(createMemoryStorage())).toBe('light');
    expect(
      readSavedThemeMode(
        createMemoryStorage({ [THEME_MODE_STORAGE_KEY]: 'dark' })
      )
    ).toBe('dark');
    expect(
      readSavedThemeMode(
        createMemoryStorage({ [THEME_MODE_STORAGE_KEY]: 'system' })
      )
    ).toBe('system');
    expect(
      readSavedThemeMode(
        createMemoryStorage({ [THEME_STORAGE_KEY]: 'dark' })
      )
    ).toBe('dark');
    expect(
      readSavedThemeMode(
        createMemoryStorage({ [THEME_MODE_STORAGE_KEY]: 'invalido' })
      )
    ).toBe('light');

    expect(resolveEffectiveTheme('light')).toBe('light');
    expect(resolveEffectiveTheme('dark')).toBe('dark');

    expect(
      readSavedPalette(createMemoryStorage({ [PALETTE_STORAGE_KEY]: 'rose' }))
    ).toBe('rose');
    expect(
      readSavedPalette(
        createMemoryStorage({ [PALETTE_STORAGE_KEY]: 'inexistente' })
      )
    ).toBe('sage');
  });

  it('solicita armazenamento persistente na Web com deduplicação, verificação prévia e tratamento seguro de falhas', async () => {
    // 1. Já concedido -> não chama persist()
    const persistSpy1 = vi.fn(async () => true);
    const persistedSpy1 = vi.fn(async () => true);
    const s1 = await requestWebPersistentStorage(
      { persisted: persistedSpy1, persist: persistSpy1 },
      { isNative: false }
    );
    expect(s1).toBe('granted');
    expect(getWebPersistentStorageStatus()).toBe('granted');
    expect(persistSpy1).not.toHaveBeenCalled();

    // Chamada repetida não consulta novamente
    const s1Again = await requestWebPersistentStorage(
      { persisted: persistedSpy1, persist: persistSpy1 },
      { isNative: false }
    );
    expect(s1Again).toBe('granted');
    expect(persistedSpy1).toHaveBeenCalledTimes(1);

    // 2. API disponível e concedida após persist()
    resetWebPersistentStorageStatusForTests();
    const persistSpy2 = vi.fn(async () => true);
    const s2 = await requestWebPersistentStorage(
      { persisted: async () => false, persist: persistSpy2 },
      { isNative: false }
    );
    expect(s2).toBe('granted');
    expect(persistSpy2).toHaveBeenCalledTimes(1);

    // 3. API indisponível
    resetWebPersistentStorageStatusForTests();
    const s3 = await requestWebPersistentStorage(null, { isNative: false });
    expect(s3).toBe('unavailable');

    // 4. Falha na solicitação não lança exceção
    resetWebPersistentStorageStatusForTests();
    const s4 = await requestWebPersistentStorage(
      {
        persisted: async () => false,
        persist: async () => {
          throw new Error('Blocked');
        },
      },
      { isNative: false }
    );
    expect(s4).toBe('denied');

    // 5. Ambiente nativo Android não executa
    resetWebPersistentStorageStatusForTests();
    const nativePersist = vi.fn(async () => true);
    const s5 = await requestWebPersistentStorage(
      { persist: nativePersist },
      { isNative: true }
    );
    expect(s5).toBe('unavailable');
    expect(nativePersist).not.toHaveBeenCalled();
  });

  it('classifica corretamente os chunks de dependências externas no vite.config.ts', () => {
    expect(resolveVendorChunkName('/app/node_modules/react/index.js')).toBe(
      'vendor-react'
    );
    expect(
      resolveVendorChunkName('/app/node_modules/react-router-dom/dist/index.js')
    ).toBe('vendor-router');
    expect(resolveVendorChunkName('/app/node_modules/date-fns/format.js')).toBe(
      'vendor-dates'
    );
    expect(
      resolveVendorChunkName('/app/node_modules/lucide-react/dist/esm/icons.js')
    ).toBe('vendor-icons');
    expect(
      resolveVendorChunkName('/app/node_modules/sql.js/dist/sql-wasm.js')
    ).toBe('vendor-sql');
    expect(resolveVendorChunkName('/app/src/App.tsx')).toBeUndefined();
  });

  it('evita registro duplicado do Service Worker e dispara SKIP_WAITING de forma controlada', async () => {
    const postMessage = vi.fn();
    const waitingWorker = { postMessage } as unknown as ServiceWorker;
    const registerMock = vi.fn(async () => ({
      waiting: waitingWorker,
      installing: null,
      addEventListener: vi.fn(),
      update: vi.fn(async () => undefined),
    }));

    const originalWindow = globalThis.window;
    const originalNavigator = globalThis.navigator;
    const originalDocument = globalThis.document;

    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          addEventListener: vi.fn(),
          location: { reload: vi.fn() },
        },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          readyState: 'complete',
          visibilityState: 'visible',
          addEventListener: vi.fn(),
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          onLine: true,
          locks: createTestLockManager(),
          serviceWorker: {
            controller: {},
            register: registerMock,
            addEventListener: vi.fn(),
          },
        },
      });

      const updateSpy = vi.fn();
      const unsubscribe = onServiceWorkerUpdate(updateSpy);

      registerOfflineServiceWorker({
        baseUrl: '/minha-saude/',
        isProd: true,
        isNative: false,
      });
      // Segunda chamada deve ser ignorada (sem duplicar registro/listeners)
      registerOfflineServiceWorker({
        baseUrl: '/minha-saude/',
        isProd: true,
        isNative: false,
      });

      await Promise.resolve();
      await Promise.resolve();

      expect(registerMock).toHaveBeenCalledTimes(1);
      expect(registerMock).toHaveBeenCalledWith('/minha-saude/sw.js', {
        scope: '/minha-saude/',
      });
      expect(updateSpy).toHaveBeenCalledWith(waitingWorker);

      expect(await applyPendingServiceWorkerUpdate()).toBe(true);
      expect(postMessage).toHaveBeenCalledWith({
        type: 'SKIP_WAITING_WITH_LOCK',
      });

      unsubscribe();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
    }
  });

  it('adia a ativação até a operação crítica terminar e exige nova ação explícita', async () => {
    const postMessage = vi.fn();
    const reload = vi.fn();
    const waitingWorker = { postMessage } as unknown as ServiceWorker;
    const registerMock = vi.fn(async () => ({
      waiting: waitingWorker,
      installing: null,
      addEventListener: vi.fn(),
      update: vi.fn(async () => undefined),
    }));
    const originals = {
      window: globalThis.window,
      navigator: globalThis.navigator,
      document: globalThis.document,
    };

    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { addEventListener: vi.fn(), location: { reload } },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          readyState: 'complete',
          visibilityState: 'visible',
          addEventListener: vi.fn(),
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          onLine: true,
          locks: createTestLockManager(),
          serviceWorker: {
            controller: {},
            register: registerMock,
            addEventListener: vi.fn(),
          },
        },
      });

      registerOfflineServiceWorker({
        baseUrl: '/minha-saude/',
        isProd: true,
        isNative: false,
      });
      await Promise.resolve();
      await Promise.resolve();

      const release = await beginCriticalServiceWorkerOperation();
      expect(getCriticalServiceWorkerOperationCount()).toBe(1);
      expect(await applyPendingServiceWorkerUpdate()).toBe(false);
      expect(postMessage).not.toHaveBeenCalled();
      expect(await requestServiceWorkerReload()).toBe(false);
      expect(reload).not.toHaveBeenCalled();

      release();
      expect(getCriticalServiceWorkerOperationCount()).toBe(0);
      await flushLockRelease();
      expect(reload).not.toHaveBeenCalled();
      expect(await applyPendingServiceWorkerUpdate()).toBe(true);
      expect(postMessage).toHaveBeenCalledWith({
        type: 'SKIP_WAITING_WITH_LOCK',
      });
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originals.window,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originals.navigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originals.document,
      });
    }
  });

  it('não recarrega por ativação feita em outra aba enquanto há operação crítica', async () => {
    const listeners = new Map<string, () => void>();
    const reload = vi.fn();
    const registerMock = vi.fn(async () => ({
      waiting: null,
      installing: null,
      addEventListener: vi.fn(),
      update: vi.fn(async () => undefined),
    }));
    const originals = {
      window: globalThis.window,
      navigator: globalThis.navigator,
      document: globalThis.document,
    };

    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { addEventListener: vi.fn(), location: { reload } },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          readyState: 'complete',
          visibilityState: 'visible',
          addEventListener: vi.fn(),
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          onLine: true,
          locks: createTestLockManager(),
          serviceWorker: {
            controller: {},
            register: registerMock,
            addEventListener: vi.fn((type: string, listener: () => void) => {
              listeners.set(type, listener);
            }),
          },
        },
      });

      registerOfflineServiceWorker({
        baseUrl: '/minha-saude/',
        isProd: true,
        isNative: false,
      });
      await Promise.resolve();
      await Promise.resolve();

      const release = await beginCriticalServiceWorkerOperation();
      listeners.get('controllerchange')?.();
      expect(reload).not.toHaveBeenCalled();
      expect(await requestServiceWorkerReload()).toBe(false);

      release();
      await flushLockRelease();
      expect(reload).not.toHaveBeenCalled();
      expect(await requestServiceWorkerReload()).toBe(true);
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originals.window,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originals.navigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originals.document,
      });
    }
  });

  it('ignora controllerchange da primeira instalação e não recarrega esta aba sem consentimento', async () => {
    const swListeners = new Map<string, () => void>();
    const reload = vi.fn();
    const registration = {
      waiting: null,
      installing: null,
      addEventListener: vi.fn(),
      update: vi.fn(async () => undefined),
    };
    const serviceWorker = {
      controller: null as object | null,
      register: vi.fn(async () => registration),
      addEventListener: vi.fn((type: string, listener: () => void) => {
        swListeners.set(type, listener);
      }),
    };
    const originals = {
      window: globalThis.window,
      navigator: globalThis.navigator,
      document: globalThis.document,
    };

    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { addEventListener: vi.fn(), location: { reload } },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          readyState: 'complete',
          visibilityState: 'visible',
          addEventListener: vi.fn(),
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          onLine: true,
          locks: createTestLockManager(),
          serviceWorker,
        },
      });

      const changed = vi.fn();
      const unsubscribe = onServiceWorkerControllerChange(changed);
      registerOfflineServiceWorker({ isProd: true, isNative: false });
      await Promise.resolve();
      await Promise.resolve();

      serviceWorker.controller = {};
      swListeners.get('controllerchange')?.();
      expect(reload).not.toHaveBeenCalled();

      serviceWorker.controller = {};
      swListeners.get('controllerchange')?.();
      expect(reload).not.toHaveBeenCalled();
      expect(changed).toHaveBeenCalledOnce();
      const lateNotice = vi.fn();
      const unsubscribeLate = onServiceWorkerControllerChange(lateNotice);
      expect(lateNotice).toHaveBeenCalledOnce();
      unsubscribe();
      unsubscribeLate();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originals.window,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originals.navigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originals.document,
      });
    }
  });

  it('aplica atualização explicitamente e limita a recarga a uma por troca de controlador', async () => {
    const swListeners = new Map<string, () => void>();
    const reload = vi.fn();
    const postMessage = vi.fn();
    const waitingWorker = { postMessage } as unknown as ServiceWorker;
    const registration = {
      waiting: waitingWorker,
      installing: null,
      addEventListener: vi.fn(),
      update: vi.fn(async () => undefined),
    };
    const serviceWorker = {
      controller: {},
      register: vi.fn(async () => registration),
      addEventListener: vi.fn((type: string, listener: () => void) => {
        swListeners.set(type, listener);
      }),
    };
    const originals = {
      window: globalThis.window,
      navigator: globalThis.navigator,
      document: globalThis.document,
    };

    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { addEventListener: vi.fn(), location: { reload } },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          readyState: 'complete',
          visibilityState: 'visible',
          addEventListener: vi.fn(),
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          onLine: true,
          locks: createTestLockManager(),
          serviceWorker,
        },
      });

      const updateNotice = vi.fn();
      const unsubscribe = onServiceWorkerUpdate(updateNotice);
      registerOfflineServiceWorker({ isProd: true, isNative: false });
      await Promise.resolve();
      await Promise.resolve();

      expect(updateNotice).toHaveBeenCalledWith(waitingWorker);
      expect(await applyPendingServiceWorkerUpdate()).toBe(true);
      expect(await applyPendingServiceWorkerUpdate()).toBe(false);
      expect(postMessage).toHaveBeenCalledOnce();

      swListeners.get('controllerchange')?.();
      swListeners.get('controllerchange')?.();
      await flushLockRelease();
      expect(reload).toHaveBeenCalledOnce();
      unsubscribe();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originals.window,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originals.navigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originals.document,
      });
    }
  });

  it('falha fechado para atualização e recarga quando Web Locks não está disponível', async () => {
    const reload = vi.fn();
    const originalWindow = globalThis.window;
    const originalNavigator = globalThis.navigator;
    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { location: { reload } },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { serviceWorker: {} },
      });

      expect(await applyPendingServiceWorkerUpdate()).toBe(false);
      expect(await requestServiceWorkerReload()).toBe(false);
      expect(reload).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator,
      });
    }
  });

  it('falha fechado se a API de locks rejeitar uma solicitação', async () => {
    const postMessage = vi.fn();
    const reload = vi.fn();
    const originalWindow = globalThis.window;
    const originalNavigator = globalThis.navigator;
    const originalDocument = globalThis.document;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: { addEventListener: vi.fn(), location: { reload } },
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: {
          readyState: 'complete',
          visibilityState: 'visible',
          addEventListener: vi.fn(),
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          locks: {
            request: vi.fn(() => Promise.reject(new Error('lock failure'))),
          },
          serviceWorker: {
            controller: {},
            register: vi.fn(async () => ({
              waiting: { postMessage } as unknown as ServiceWorker,
              installing: null,
              addEventListener: vi.fn(),
              update: vi.fn(async () => undefined),
            })),
            addEventListener: vi.fn(),
          },
        },
      });

      registerOfflineServiceWorker({ isProd: true, isNative: false });
      await Promise.resolve();
      await Promise.resolve();

      await expect(beginCriticalServiceWorkerOperation()).rejects.toThrow(
        'lock failure'
      );
      expect(getCriticalServiceWorkerOperationCount()).toBe(0);
      await expect(applyPendingServiceWorkerUpdate()).rejects.toThrow(
        'lock failure'
      );
      expect(postMessage).not.toHaveBeenCalled();
      expect(await requestServiceWorkerReload()).toBe(false);
      expect(reload).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
    }
  });

  it('coordena operações e tentativas de atualização entre instâncias independentes', async () => {
    const locks = createTestLockManager();
    const originalWindow = globalThis.window;
    const originalNavigator = globalThis.navigator;
    const originalDocument = globalThis.document;

    const reloadA = vi.fn();
    const reloadB = vi.fn();
    const createTab = (
      postMessage: ReturnType<typeof vi.fn>,
      reload: ReturnType<typeof vi.fn>
    ) => ({
      window: {
        addEventListener: vi.fn(),
        location: { reload },
      },
      document: {
        readyState: 'complete',
        visibilityState: 'visible',
        addEventListener: vi.fn(),
      },
      navigator: {
        onLine: true,
        locks,
        serviceWorker: {
          controller: {},
          register: vi.fn(async () => ({
            waiting: { postMessage } as unknown as ServiceWorker,
            installing: null,
            addEventListener: vi.fn(),
            update: vi.fn(async () => undefined),
          })),
          addEventListener: vi.fn(),
        },
      },
    });

    const postMessageA = vi.fn();
    const postMessageB = vi.fn();
    const tabA = createTab(postMessageA, reloadA);
    const tabB = createTab(postMessageB, reloadB);
    const useTab = (tab: typeof tabA) => {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: tab.window,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: tab.document,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: tab.navigator,
      });
    };

    try {
      vi.resetModules();
      const tabAModule = await import('./registerServiceWorker');
      vi.resetModules();
      const tabBModule = await import('./registerServiceWorker');

      useTab(tabA);
      tabAModule.registerOfflineServiceWorker({
        baseUrl: '/shared-app/',
        isProd: true,
        isNative: false,
      });
      useTab(tabB);
      tabBModule.registerOfflineServiceWorker({
        baseUrl: '/shared-app/',
        isProd: true,
        isNative: false,
      });
      await Promise.resolve();
      await Promise.resolve();

      useTab(tabA);
      const releaseA = await tabAModule.beginCriticalServiceWorkerOperation();
      useTab(tabB);
      expect(await tabBModule.applyPendingServiceWorkerUpdate()).toBe(false);
      expect(await tabBModule.requestServiceWorkerReload()).toBe(false);
      expect(postMessageB).not.toHaveBeenCalled();
      const secondOperation = tabBModule.beginCriticalServiceWorkerOperation();
      await Promise.resolve();
      releaseA();
      releaseA();
      const releaseBQueued = await secondOperation;
      expect(await tabBModule.applyPendingServiceWorkerUpdate()).toBe(false);
      releaseBQueued();
      releaseBQueued();
      await flushLockRelease();
      expect(await tabBModule.applyPendingServiceWorkerUpdate()).toBe(true);
      expect(postMessageB).toHaveBeenCalledOnce();

      useTab(tabB);
      const releaseB = await tabBModule.beginCriticalServiceWorkerOperation();
      useTab(tabA);
      expect(await tabAModule.applyPendingServiceWorkerUpdate()).toBe(false);
      releaseB();
      await flushLockRelease();
      expect(await tabAModule.applyPendingServiceWorkerUpdate()).toBe(true);
      expect(postMessageA).toHaveBeenCalledOnce();
      useTab(tabB);
      expect(await tabBModule.requestServiceWorkerReload()).toBe(true);
      expect(reloadB).toHaveBeenCalledOnce();
    } finally {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: originalWindow,
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: originalNavigator,
      });
      Object.defineProperty(globalThis, 'document', {
        configurable: true,
        value: originalDocument,
      });
      vi.resetModules();
    }
  });
});
