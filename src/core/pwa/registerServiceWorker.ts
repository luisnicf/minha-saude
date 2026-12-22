import { Capacitor } from '@capacitor/core';

type UpdateListener = (waitingWorker: ServiceWorker) => void;

let registrationInitialized = false;
let activeRegistration: ServiceWorkerRegistration | null = null;
let waitingWorkerRef: ServiceWorker | null = null;
let reloadScheduled = false;
const updateListeners = new Set<UpdateListener>();

export function resolveServiceWorkerPaths(baseUrl?: string): {
  scope: string;
  swUrl: string;
} {
  const raw = baseUrl && baseUrl.trim().length > 0 ? baseUrl.trim() : '/';
  const scope = raw.endsWith('/') ? raw : `${raw}/`;
  return { scope, swUrl: `${scope}sw.js` };
}

export function onServiceWorkerUpdate(listener: UpdateListener): () => void {
  updateListeners.add(listener);
  if (waitingWorkerRef) {
    listener(waitingWorkerRef);
  }
  return () => {
    updateListeners.delete(listener);
  };
}

function notifyWaitingWorker(worker: ServiceWorker): void {
  waitingWorkerRef = worker;
  for (const listener of updateListeners) {
    listener(worker);
  }
}

/**
 * Aplica de forma controlada uma atualização pendente do Service Worker,
 * enviando SKIP_WAITING ao worker em espera para ativar na próxima troca de controlador.
 */
export function applyPendingServiceWorkerUpdate(): boolean {
  if (!waitingWorkerRef) return false;
  waitingWorkerRef.postMessage({ type: 'SKIP_WAITING' });
  return true;
}

export function resetServiceWorkerStateForTests(): void {
  registrationInitialized = false;
  activeRegistration = null;
  waitingWorkerRef = null;
  reloadScheduled = false;
  updateListeners.clear();
}

export function registerOfflineServiceWorker(options?: {
  baseUrl?: string;
  isProd?: boolean;
  isNative?: boolean;
}): void {
  if (registrationInitialized) return;
  if (typeof window === 'undefined') return;
  const isProd = options?.isProd ?? import.meta.env.PROD;
  const isNative = options?.isNative ?? Capacitor.isNativePlatform();
  if (!isProd || isNative) return;
  if (!('serviceWorker' in navigator)) return;

  registrationInitialized = true;
  const { scope, swUrl } = resolveServiceWorkerPaths(
    options?.baseUrl ?? import.meta.env.BASE_URL
  );

  const wireRegistration = (registration: ServiceWorkerRegistration) => {
    activeRegistration = registration;

    if (registration.waiting && navigator.serviceWorker.controller) {
      notifyWaitingWorker(registration.waiting);
    }

    registration.addEventListener('updatefound', () => {
      const installing = registration.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (
          installing.state === 'installed' &&
          navigator.serviceWorker.controller
        ) {
          notifyWaitingWorker(installing);
        }
      });
    });
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadScheduled) return;
    reloadScheduled = true;
    window.location.reload();
  });

  // Verifica atualizações ao retornar para a aba quando online (sem lançar erro offline)
  document.addEventListener('visibilitychange', () => {
    if (
      document.visibilityState === 'visible' &&
      activeRegistration &&
      navigator.onLine !== false
    ) {
      void activeRegistration.update().catch(() => undefined);
    }
  });

  const doRegister = () => {
    void navigator.serviceWorker
      .register(swUrl, { scope })
      .then(wireRegistration)
      .catch((error) => {
        console.warn(
          'Não foi possível registrar o Service Worker offline:',
          error
        );
      });
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}
