import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  appLockService,
  type AppLockSettings,
  type BiometricAuthResult,
  type PinVerifyResult,
} from './appLockService';
import { createExclusiveGuard } from './accessFlow';
import { autoLockSuppression } from './autoLockSuppression';
import { readSecuritySnapshot } from './securityGate';
import { decideInactivityAction, executeSafeUnlockSequence } from './unlockFlow';

export interface RefreshSecurityOptions {
  preserveUnlock?: boolean;
}

interface AppLockContextValue {
  settings: AppLockSettings;
  biometricAvailable: boolean;
  biometricUnavailableReason: string | null;
  isLocked: boolean;
  initializing: boolean;
  loading: boolean;
  /** Mensagem de falha ao confirmar o estado de segurança (fail-closed). */
  securityLoadError: string | null;
  retrySecurityLoad: () => Promise<void>;
  lockNow: () => void;
  unlockWithPin: (
    pin: string,
    beforeUnlock?: () => Promise<void>
  ) => Promise<PinVerifyResult>;
  unlockWithBiometric: (
    beforeUnlock?: () => Promise<void>
  ) => Promise<BiometricAuthResult>;
  configurePin: (pin: string, currentPin?: string) => Promise<void>;
  disablePin: (currentPin?: string) => Promise<void>;
  toggleBiometric: (enabled: boolean) => Promise<void>;
  updateAutoLockSeconds: (seconds: number) => Promise<void>;
  refreshSecuritySettings: (options?: RefreshSecurityOptions) => Promise<void>;
}

const AppLockContext = createContext<AppLockContextValue | null>(null);

/**
 * Suspende o bloqueio automático por tempo limitado (token com teto de duração).
 * Use `withAutoLockSuppressed` sempre que houver uma ação assíncrona delimitada.
 */
// oxlint-disable-next-line react/only-export-components
export function suppressAutoLockTemporarily(durationMs = 60_000): () => void {
  return autoLockSuppression.acquire(durationMs);
}

/** Executa a ação com supressão ativa, liberando-a em `finally` (mesmo em erro). */
// oxlint-disable-next-line react/only-export-components
export async function withAutoLockSuppressed<T>(
  action: () => Promise<T>,
  graceAfterMs = 1_500
): Promise<T> {
  return autoLockSuppression.run(action, graceAfterMs);
}

export function AppLockProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppLockSettings>({
    hasPin: false,
    biometricEnabled: false,
    autoLockSeconds: 0,
  });
  const [biometricAvailable, setBiometricAvailable] = useState<boolean>(false);
  const [biometricUnavailableReason, setBiometricUnavailableReason] = useState<
    string | null
  >(null);
  const [isLocked, setIsLocked] = useState<boolean>(true);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [securityLoadError, setSecurityLoadError] = useState<string | null>(
    null
  );

  const [unlockGuard] = useState(() => createExclusiveGuard());
  const lastActivityAtRef = useRef<number>(0);

  const loadSecurityState = useCallback(
    async (options?: RefreshSecurityOptions) => {
      const snapshot = await readSecuritySnapshot(appLockService);

      if (snapshot.status === 'error') {
        // FAIL-CLOSED: sem confirmar o estado de segurança, nada é liberado.
        console.error(
          'Erro ao carregar configurações de bloqueio:',
          snapshot.message
        );
        setSecurityLoadError(snapshot.message);
        setIsLocked(true);
        setLoading(false);
        setInitializing(false);
        return;
      }

      setSecurityLoadError(null);
      setBiometricAvailable(snapshot.biometricAvailable);
      setBiometricUnavailableReason(snapshot.biometricUnavailableReason);
      setSettings(snapshot.settings);

      if (!snapshot.settings.hasPin) {
        setIsLocked(false);
      } else if (!options?.preserveUnlock) {
        setIsLocked(true);
      }
      setLoading(false);
      setInitializing(false);
    },
    []
  );

  const refreshSecuritySettings = useCallback(
    async (options?: RefreshSecurityOptions) => {
      setLoading(true);
      await loadSecurityState(options);
    },
    [loadSecurityState]
  );

  const retrySecurityLoad = useCallback(async () => {
    setLoading(true);
    await loadSecurityState();
  }, [loadSecurityState]);

  useEffect(() => {
    void Promise.resolve().then(() => loadSecurityState());
  }, [loadSecurityState]);

  const lockNow = useCallback(() => {
    if (settings.hasPin && !unlockGuard.isBusy()) {
      setIsLocked(true);
    }
  }, [settings.hasPin, unlockGuard]);

  // Monitoramento de inatividade configurável (Web e Android), sem duplicar timers/listeners
  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !settings.hasPin ||
      isLocked ||
      settings.autoLockSeconds <= 0
    ) {
      return;
    }

    const timeoutMs = settings.autoLockSeconds * 1000;
    lastActivityAtRef.current = Date.now();
    let timerId: number | null = null;

    const clearTimer = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
    };

    // Avalia (timer ou retorno ao primeiro plano) se deve bloquear ou reagendar.
    const evaluate = () => {
      const now = Date.now();
      const suppressed = autoLockSuppression.isSuppressed();
      if (suppressed) {
        // Operação protegida (seletor de arquivos, share, restore): conta como atividade.
        lastActivityAtRef.current = now;
      }
      const decision = decideInactivityAction({
        suppressed,
        unlockBusy: unlockGuard.isBusy(),
        lastActivityMs: lastActivityAtRef.current,
        nowMs: now,
        autoLockSeconds: settings.autoLockSeconds,
      });
      if (decision.action === 'lock') {
        clearTimer();
        setIsLocked(true);
        return;
      }
      scheduleTimer(decision.delayMs);
    };

    function scheduleTimer(delayMs: number = timeoutMs) {
      clearTimer();
      timerId = window.setTimeout(evaluate, Math.max(0, delayMs));
    }

    const handleInteraction = () => {
      lastActivityAtRef.current = Date.now();
      scheduleTimer();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        evaluate();
      }
    };

    scheduleTimer();

    const events: (keyof WindowEventMap)[] = [
      'pointerdown',
      'keydown',
      'touchstart',
    ];
    for (const evt of events) {
      window.addEventListener(evt, handleInteraction, { passive: true });
    }
    // Rolagem em contêineres internos não propaga: captura na fase de captura.
    window.addEventListener('scroll', handleInteraction, {
      passive: true,
      capture: true,
    });
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimer();
      for (const evt of events) {
        window.removeEventListener(evt, handleInteraction);
      }
      window.removeEventListener('scroll', handleInteraction, {
        capture: true,
      });
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [settings.hasPin, settings.autoLockSeconds, isLocked, unlockGuard]);

  const unlockWithPin = useCallback(
    async (
      pin: string,
      beforeUnlock?: () => Promise<void>
    ): Promise<PinVerifyResult> => {
      if (!unlockGuard.tryAcquire()) {
        return { ok: false };
      }
      try {
        return await executeSafeUnlockSequence(
          () => appLockService.verifyPinDetailed(pin),
          beforeUnlock,
          () => {
            lastActivityAtRef.current = Date.now();
            setIsLocked(false);
          }
        );
      } finally {
        unlockGuard.release();
      }
    },
    [unlockGuard]
  );

  const unlockWithBiometric = useCallback(
    async (
      beforeUnlock?: () => Promise<void>
    ): Promise<BiometricAuthResult> => {
      if (!settings.biometricEnabled || !biometricAvailable) {
        return {
          success: false,
          message:
            biometricUnavailableReason ??
            'Biometria indisponível neste aparelho. Use sua senha de 6 dígitos.',
        };
      }
      if (!unlockGuard.tryAcquire()) {
        return { success: false };
      }
      try {
        return await executeSafeUnlockSequence(
          () => appLockService.authenticateBiometric(),
          beforeUnlock,
          () => {
            lastActivityAtRef.current = Date.now();
            setIsLocked(false);
          }
        );
      } finally {
        unlockGuard.release();
      }
    },
    [
      settings.biometricEnabled,
      biometricAvailable,
      biometricUnavailableReason,
      unlockGuard,
    ]
  );

  const configurePin = useCallback(async (pin: string, currentPin?: string) => {
    await appLockService.setPin(pin, currentPin);
    const updated = await appLockService.getSettings();
    setSettings((prev) => ({
      ...updated,
      biometricEnabled: updated.biometricEnabled && prev.biometricEnabled,
    }));
    lastActivityAtRef.current = Date.now();
    setIsLocked(false);
  }, []);

  const disablePin = useCallback(async (currentPin?: string) => {
    await appLockService.clearPin(currentPin);
    const updated = await appLockService.getSettings();
    setSettings({ ...updated, biometricEnabled: false });
    setIsLocked(false);
  }, []);

  const toggleBiometric = useCallback(async (enabled: boolean) => {
    await appLockService.setBiometricEnabled(enabled);
    const updated = await appLockService.getSettings();
    setSettings(updated);
  }, []);

  const updateAutoLockSeconds = useCallback(async (seconds: number) => {
    await appLockService.setAutoLockSeconds(seconds);
    const updated = await appLockService.getSettings();
    lastActivityAtRef.current = Date.now();
    setSettings((prev) => ({
      ...updated,
      biometricEnabled: prev.biometricEnabled,
    }));
  }, []);

  const value = useMemo<AppLockContextValue>(
    () => ({
      settings,
      biometricAvailable,
      biometricUnavailableReason,
      isLocked,
      initializing,
      loading,
      securityLoadError,
      retrySecurityLoad,
      lockNow,
      unlockWithPin,
      unlockWithBiometric,
      configurePin,
      disablePin,
      toggleBiometric,
      updateAutoLockSeconds,
      refreshSecuritySettings,
    }),
    [
      settings,
      biometricAvailable,
      biometricUnavailableReason,
      isLocked,
      initializing,
      loading,
      securityLoadError,
      retrySecurityLoad,
      lockNow,
      unlockWithPin,
      unlockWithBiometric,
      configurePin,
      disablePin,
      toggleBiometric,
      updateAutoLockSeconds,
      refreshSecuritySettings,
    ]
  );

  return (
    <AppLockContext.Provider value={value}>{children}</AppLockContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export function useAppLock(): AppLockContextValue {
  const ctx = useContext(AppLockContext);
  if (!ctx) {
    throw new Error('useAppLock deve ser usado dentro de AppLockProvider');
  }
  return ctx;
}
