import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { createOfflineServiceWorkerSource } from '../../../vite.config';

interface WorkerEvent {
  waitUntil: (promise: Promise<unknown>) => void;
  respondWith: (promise: Promise<Response>) => void;
  data?: { type?: string };
  source?: { postMessage: (message: unknown) => void };
  request?: Request;
  promise?: Promise<unknown>;
  response?: Promise<Response>;
}

function createWorkerHarness(options?: {
  active?: boolean;
  failPrecache?: boolean;
  lockAvailable?: boolean;
  lockBusy?: boolean;
}) {
  const handlers = new Map<string, (event: WorkerEvent) => void>();
  const cacheData = new Map<string, Map<string, Response>>();
  const deleteCache = vi.fn(async (name: string) => cacheData.delete(name));
  const fetchMock = vi.fn(async () => new Response('network shell'));
  const skipWaiting = vi.fn(async () => undefined);
  const claim = vi.fn(async () => undefined);
  const cacheName = 'minha-saude-shell-v2';
  const indexUrl = 'https://example.test/app/index.html';
  const heldLocks = new Set<string>();
  const locks = options?.lockAvailable === false
    ? undefined
    : {
        request: vi.fn(
          async (
            name: string,
            _options: { ifAvailable?: boolean },
            callback: (lock: { name: string } | null) => unknown
          ) => {
            if (options?.lockBusy || heldLocks.has(name)) {
              return callback(null);
            }
            heldLocks.add(name);
            try {
              return await callback({ name });
            } finally {
              heldLocks.delete(name);
            }
          }
        ),
      };

  const caches = {
    open: vi.fn(async (name: string) => {
      let entries = cacheData.get(name);
      if (!entries) {
        entries = new Map();
        cacheData.set(name, entries);
      }
      const store = entries;
      return {
        addAll: vi.fn(async (urls: string[]) => {
          if (options?.failPrecache) throw new Error('asset unavailable');
          for (const url of urls) store.set(url, new Response(`cached:${url}`));
        }),
        match: vi.fn(async (request: string | Request) => {
          const key = typeof request === 'string' ? request : request.url;
          return store.get(key);
        }),
      };
    }),
    keys: vi.fn(async () => [...cacheData.keys()]),
    delete: deleteCache,
  };
  const self = {
    addEventListener: (name: string, handler: (event: WorkerEvent) => void) => {
      handlers.set(name, handler);
    },
    registration: {
      scope: 'https://example.test/app/',
      active: options?.active === false ? null : {},
    },
    navigator: { locks },
    location: { origin: 'https://example.test' },
    skipWaiting,
    clients: { claim },
  };

  const source = createOfflineServiceWorkerSource(cacheName, ['./index.html', './assets/app.js']);
  runInNewContext(source, { self, caches, fetch: fetchMock, URL, Response, Promise });

  const dispatch = async (
    name: string,
    extra: Partial<WorkerEvent> = {},
    waitForEvent = true
  ) => {
    let event!: WorkerEvent;
    event = {
      waitUntil(promise) {
        event.promise = promise;
      },
      respondWith(promise) {
        event.response = promise;
      },
      ...extra,
    };
    handlers.get(name)?.(event);
    if (waitForEvent && event.promise) await event.promise;
    return event;
  };

  return {
    cacheData,
    cacheName,
    caches,
    claim,
    deleteCache,
    dispatch,
    fetchMock,
    indexUrl,
    self,
    skipWaiting,
  };
}

describe('Service Worker de shell versionado', () => {
  it('precacheia o shell antes de ativar a primeira instalação', async () => {
    const worker = createWorkerHarness({ active: false });

    await worker.dispatch('install');

    expect(worker.skipWaiting).toHaveBeenCalledOnce();
    const installedShell = worker.cacheData.get(worker.cacheName);
    expect(installedShell?.has(worker.indexUrl)).toBe(true);
    expect(
      installedShell?.has('https://example.test/app/assets/app.js')
    ).toBe(true);
  });

  it('aguarda consentimento em atualização e remove apenas o cache incompleto se a instalação falhar', async () => {
    const worker = createWorkerHarness({ active: true, failPrecache: true });
    worker.cacheData.set(
      'minha-saude-shell-v1',
      new Map([['https://example.test/app/index.html', new Response('old shell')]])
    );

    await expect(worker.dispatch('install')).rejects.toThrow('asset unavailable');

    expect(worker.skipWaiting).not.toHaveBeenCalled();
    expect(worker.deleteCache).toHaveBeenCalledWith(worker.cacheName);
    expect(worker.cacheData.has('minha-saude-shell-v1')).toBe(true);
  });

  it('só ativa uma atualização pendente após a mensagem explícita de confirmação', async () => {
    const worker = createWorkerHarness({ active: true });

    expect(worker.skipWaiting).not.toHaveBeenCalled();
    const message = worker.dispatch(
      'message',
      { data: { type: 'SKIP_WAITING_WITH_LOCK' } },
      false
    );
    await Promise.resolve();
    await Promise.resolve();
    expect(worker.skipWaiting).toHaveBeenCalledOnce();
    await worker.dispatch('activate');
    await message;
  });

  it('mantém a atualização pendente quando não há coordenação ou o lock está ocupado', async () => {
    for (const options of [{ lockAvailable: false }, { lockBusy: true }]) {
      const worker = createWorkerHarness({ active: true, ...options });
      const reply = vi.fn();
      await worker.dispatch('message', {
        data: { type: 'SKIP_WAITING_WITH_LOCK' },
        source: { postMessage: reply },
      });

      expect(worker.skipWaiting).not.toHaveBeenCalled();
      expect(reply).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'UPDATE_DEFERRED' })
      );
    }
  });

  it('serializa confirmações simultâneas e recusa a segunda durante a ativação', async () => {
    const worker = createWorkerHarness({ active: true });
    const firstReply = vi.fn();
    const secondReply = vi.fn();
    const firstRequest = worker.dispatch(
      'message',
      {
        data: { type: 'SKIP_WAITING_WITH_LOCK' },
        source: { postMessage: firstReply },
      },
      false
    );
    await Promise.resolve();
    await Promise.resolve();

    await worker.dispatch('message', {
      data: { type: 'SKIP_WAITING_WITH_LOCK' },
      source: { postMessage: secondReply },
    });

    expect(worker.skipWaiting).toHaveBeenCalledOnce();
    expect(secondReply).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'UPDATE_DEFERRED',
        reason: 'critical-operation-active',
      })
    );

    await worker.dispatch('activate');
    await firstRequest;
    expect(firstReply).not.toHaveBeenCalled();
  });

  it('mantém HTML e assets do worker ativo juntos, inclusive navegação offline', async () => {
    const worker = createWorkerHarness();
    const shellCache = new Map<string, Response>();
    shellCache.set(worker.indexUrl, new Response('shell-v2'));
    worker.cacheData.set(worker.cacheName, shellCache);
    worker.fetchMock.mockRejectedValue(new Error('offline'));

    const navigation = await worker.dispatch('fetch', {
      request: {
        method: 'GET',
        mode: 'navigate',
        url: 'https://example.test/app/clinical',
      } as Request,
    });
    const response = await navigation.response;

    expect(await response?.text()).toBe('shell-v2');
    expect(worker.fetchMock).not.toHaveBeenCalled();
    expect(worker.caches.open).toHaveBeenCalledWith(worker.cacheName);
  });

  it('não serve HTML de rede quando o shell versionado não está disponível', async () => {
    const worker = createWorkerHarness();
    const navigation = await worker.dispatch('fetch', {
      request: {
        method: 'GET',
        mode: 'navigate',
        url: 'https://example.test/app/clinical',
      } as Request,
    });

    expect((await navigation.response)?.type).toBe('error');
    expect(worker.fetchMock).not.toHaveBeenCalled();
  });

  it('usa assets de uma aba antiga sem cachear operações de escrita', async () => {
    const worker = createWorkerHarness();
    const oldAssetUrl = 'https://example.test/app/assets/old-chunk.js';
    worker.cacheData.set(
      'minha-saude-shell-v1',
      new Map([[oldAssetUrl, new Response('old chunk')]])
    );

    const getEvent = await worker.dispatch('fetch', {
      request: {
        method: 'GET',
        mode: 'cors',
        url: oldAssetUrl,
      } as Request,
    });
    expect(await (await getEvent.response)?.text()).toBe('old chunk');

    const postEvent = await worker.dispatch('fetch', {
      request: {
        method: 'POST',
        mode: 'cors',
        url: 'https://example.test/app/api',
      } as Request,
    });
    expect(postEvent.response).toBeUndefined();
    expect(worker.fetchMock).not.toHaveBeenCalled();
  });
});
