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
  onServiceWorkerUpdate,
  registerOfflineServiceWorker,
  resetServiceWorkerStateForTests,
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

      expect(applyPendingServiceWorkerUpdate()).toBe(true);
      expect(postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });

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
});
