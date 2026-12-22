import { Capacitor } from '@capacitor/core';

type UpdateListener = (waitingWorker: ServiceWorker) => void;
type UpdateDeferredReason =
  | 'critical-operation-active'
  | 'coordination-unavailable'
  | 'activation-failed';

const CRITICAL_OPERATION_LOCK_PREFIX = 'minha-saude:critical-service-worker:';

let registrationInitialized = false;
let activeRegistration: ServiceWorkerRegistration | null = null;
let waitingWorkerRef: ServiceWorker | null = null;
let updateApplied = false;
let updateAcceptedForThisTab = false;
let hadController = false;
let updateActivatedWithoutConsent = false;
let reloadScheduled = false;
let criticalOperationCount = 0;
let activeScope = resolveServiceWorkerPaths(import.meta.env.BASE_URL).scope;
const updateListeners = new Set<UpdateListener>();
const controllerChangeListeners = new Set<() => void>();
const criticalOperationListeners = new Set<(activeCount: number) => void>();
const updateDeferredListeners = new Set<
  (reason: UpdateDeferredReason) => void
>();

function getCriticalOperationLockName(scope = activeScope): string {
  const pathname =
    typeof location === 'undefined'
      ? scope
      : new URL(scope, location.origin).pathname;
  return `${CRITICAL_OPERATION_LOCK_PREFIX}${pathname}`;
}

function notifyCriticalOperationListeners(): void {
  for (const listener of criticalOperationListeners) {
    listener(criticalOperationCount);
  }
}

function isLockManagerAvailable(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.locks?.request === 'function'
  );
}

function reportUpdateDeferred(reason: UpdateDeferredReason): void {
  updateApplied = false;
  updateAcceptedForThisTab = false;
  for (const listener of updateDeferredListeners) {
    listener(reason);
  }
}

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

export function onServiceWorkerControllerChange(
  listener: () => void
): () => void {
  controllerChangeListeners.add(listener);
  if (updateActivatedWithoutConsent) listener();
  return () => {
    controllerChangeListeners.delete(listener);
  };
}

export function getCriticalServiceWorkerOperationCount(): number {
  return criticalOperationCount;
}

export function onCriticalServiceWorkerOperationChange(
  listener: (activeCount: number) => void
): () => void {
  criticalOperationListeners.add(listener);
  listener(criticalOperationCount);
  return () => {
    criticalOperationListeners.delete(listener);
  };
}

export function onServiceWorkerUpdateDeferred(
  listener: (reason: UpdateDeferredReason) => void
): () => void {
  updateDeferredListeners.add(listener);
  return () => {
    updateDeferredListeners.delete(listener);
  };
}

export async function beginCriticalServiceWorkerOperation(): Promise<
  () => void
> {
  criticalOperationCount += 1;
  notifyCriticalOperationListeners();

  let released = false;
  const releaseLocalOperation = () => {
    if (released) return;
    released = true;
    criticalOperationCount = Math.max(0, criticalOperationCount - 1);
    notifyCriticalOperationListeners();
  };

  if (!isLockManagerAvailable()) return releaseLocalOperation;

  let releaseLock!: () => void;
  let resolveLockAcquired!: () => void;
  let rejectLockAcquired!: (error: unknown) => void;
  let lockAcquired = false;
  const releaseSignal = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  const acquiredSignal = new Promise<void>((resolve, reject) => {
    resolveLockAcquired = resolve;
    rejectLockAcquired = reject;
  });

  let lockRequest: Promise<void>;
  try {
    lockRequest = navigator.locks
      .request(
        getCriticalOperationLockName(),
        { mode: 'exclusive' },
        async (lock) => {
          if (!lock) {
            throw new Error('Não foi possível obter o lock da operação crítica.');
          }
          lockAcquired = true;
          resolveLockAcquired();
          await releaseSignal;
        }
      )
      .catch((error: unknown) => {
        if (!lockAcquired) rejectLockAcquired(error);
        else throw error;
      });
  } catch (error) {
    releaseLocalOperation();
    throw error;
  }

  void lockRequest.catch((error: unknown) => {
    console.error('Falha ao liberar a coordenação da operação crítica:', error);
  });

  try {
    await acquiredSignal;
  } catch (error) {
    releaseLocalOperation();
    throw error;
  }

  return () => {
    if (released) return;
    releaseLocalOperation();
    releaseLock();
  };
}

export async function requestServiceWorkerReload(): Promise<boolean> {
  if (criticalOperationCount > 0) return false;
  if (typeof window === 'undefined') return false;
  if (!isLockManagerAvailable()) return false;
  if (reloadScheduled) return true;

  try {
    return await navigator.locks.request(
      getCriticalOperationLockName(),
      { ifAvailable: true },
      (lock) => {
        if (!lock || criticalOperationCount > 0 || reloadScheduled) {
          return false;
        }
        reloadScheduled = true;
        window.location.reload();
        return true;
      }
    );
  } catch (error) {
    console.error('Não foi possível coordenar a recarga do aplicativo:', error);
    return false;
  }
}

function notifyWaitingWorker(worker: ServiceWorker): void {
  waitingWorkerRef = worker;
  updateActivatedWithoutConsent = false;
  for (const listener of updateListeners) {
    listener(worker);
  }
}

/**
 * Aplica de forma controlada uma atualização pendente do Service Worker,
 * enviando SKIP_WAITING ao worker em espera para ativar na próxima troca de controlador.
 */
export async function applyPendingServiceWorkerUpdate(): Promise<boolean> {
  if (criticalOperationCount > 0) return false;
  if (!isLockManagerAvailable()) return false;
  if (!waitingWorkerRef || updateApplied) return false;

  try {
    const canRequestActivation = await navigator.locks.request(
      getCriticalOperationLockName(),
      { ifAvailable: true },
      (lock) => Boolean(lock)
    );
    if (
      !canRequestActivation ||
      criticalOperationCount > 0 ||
      !waitingWorkerRef ||
      updateApplied
    ) {
      return false;
    }

    updateApplied = true;
    updateAcceptedForThisTab = true;
    waitingWorkerRef.postMessage({ type: 'SKIP_WAITING_WITH_LOCK' });
    return true;
  } catch (error) {
    updateApplied = false;
    updateAcceptedForThisTab = false;
    console.error('Não foi possível solicitar a atualização do aplicativo:', error);
    throw error;
  }
}

export function resetServiceWorkerStateForTests(): void {
  registrationInitialized = false;
  activeRegistration = null;
  waitingWorkerRef = null;
  updateApplied = false;
  updateAcceptedForThisTab = false;
  hadController = false;
  updateActivatedWithoutConsent = false;
  reloadScheduled = false;
  criticalOperationCount = 0;
  activeScope = resolveServiceWorkerPaths(import.meta.env.BASE_URL).scope;
  updateListeners.clear();
  controllerChangeListeners.clear();
  criticalOperationListeners.clear();
  updateDeferredListeners.clear();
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
  hadController = Boolean(navigator.serviceWorker.controller);
  const { scope, swUrl } = resolveServiceWorkerPaths(
    options?.baseUrl ?? import.meta.env.BASE_URL
  );
  activeScope = scope;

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
    if (!hadController) {
      hadController = Boolean(navigator.serviceWorker.controller);
      return;
    }

    waitingWorkerRef = null;
    updateApplied = false;
    updateActivatedWithoutConsent =
      !updateAcceptedForThisTab || criticalOperationCount > 0;
    for (const listener of controllerChangeListeners) {
      listener();
    }

    if (updateAcceptedForThisTab && criticalOperationCount === 0) {
      void requestServiceWorkerReload();
    }
  });

  navigator.serviceWorker.addEventListener('message', (event: MessageEvent) => {
    if (
      event.data?.type === 'UPDATE_DEFERRED' &&
      event.data.scope === activeScope
    ) {
      reportUpdateDeferred(
        event.data.reason === 'coordination-unavailable' ||
          event.data.reason === 'activation-failed'
          ? event.data.reason
          : 'critical-operation-active'
      );
    }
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
