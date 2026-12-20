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
  lockNow: () => void;
  unlockWithPin: (pin: string) => Promise<PinVerifyResult>;
  unlockWithBiometric: () => Promise<BiometricAuthResult>;
  configurePin: (pin: string, currentPin?: string) => Promise<void>;
  disablePin: (currentPin?: string) => Promise<void>;
  toggleBiometric: (enabled: boolean) => Promise<void>;
  updateAutoLockSeconds: (seconds: number) => Promise<void>;
  refreshSecuritySettings: (options?: RefreshSecurityOptions) => Promise<void>;
}

const AppLockContext = createContext<AppLockContextValue | null>(null);

// Permite suprimir temporariamente o auto-bloqueio (0s) durante fluxos
// intencionais que abrem atividades externas no Android (seletor de arquivos / Share Sheet).
let autoLockSuppressedUntilMs = 0;
let activeExternalActions = 0;

// oxlint-disable-next-line react/only-export-components
export function suppressAutoLockTemporarily(durationMs = 60_000): void {
  const target = Date.now() + Math.max(1_000, Math.min(durationMs, 180_000));
  if (target > autoLockSuppressedUntilMs) {
    autoLockSuppressedUntilMs = target;
  }
}

// oxlint-disable-next-line react/only-export-components
export async function withAutoLockSuppressed<T>(
  action: () => Promise<T>,
  graceAfterMs = 1_500
): Promise<T> {
  activeExternalActions += 1;
  suppressAutoLockTemporarily(120_000);
  try {
    return await action();
  } finally {
    activeExternalActions = Math.max(0, activeExternalActions - 1);
    if (activeExternalActions === 0) {
      autoLockSuppressedUntilMs = Date.now() + graceAfterMs;
    }
  }
}

function isAutoLockSuppressedNow(): boolean {
  return activeExternalActions > 0 || Date.now() < autoLockSuppressedUntilMs;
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
  const backgroundAtRef = useRef<number | null>(null);
  const suppressedHideRef = useRef<boolean>(false);

  const loadSecurityState = useCallback(
    async (options?: RefreshSecurityOptions) => {
      try {
        const [current, bioAvailability] = await Promise.all([
          appLockService.getSettings(),
          appLockService.checkBiometricAvailability(),
        ]);

        setBiometricAvailable(bioAvailability.available);
        setBiometricUnavailableReason(bioAvailability.reason);

        const effectiveSettings: AppLockSettings = {
          ...current,
          biometricEnabled:
            current.biometricEnabled && bioAvailability.available,
        };
        setSettings(effectiveSettings);

        if (!effectiveSettings.hasPin) {
          setIsLocked(false);
        } else if (!options?.preserveUnlock) {
          setIsLocked(true);
        }
      } catch (error) {
        console.error('Erro ao carregar configurações de bloqueio:', error);
      } finally {
        setLoading(false);
        setInitializing(false);
      }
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

  useEffect(() => {
    void Promise.resolve().then(() => loadSecurityState());
  }, [loadSecurityState]);

  const handleBackgroundTransition = useCallback(() => {
    if (!settings.hasPin) return;
    if (isAutoLockSuppressedNow()) {
      suppressedHideRef.current = true;
      backgroundAtRef.current = null;
      return;
    }
    suppressedHideRef.current = false;
    if (settings.autoLockSeconds === 0) {
      setIsLocked(true);
      backgroundAtRef.current = null;
    } else {
      backgroundAtRef.current = Date.now();
    }
  }, [settings.hasPin, settings.autoLockSeconds]);

  const handleForegroundTransition = useCallback(() => {
    if (suppressedHideRef.current) {
      suppressedHideRef.current = false;
      if (activeExternalActions === 0) {
        autoLockSuppressedUntilMs = Math.min(
          autoLockSuppressedUntilMs,
          Date.now() + 1_200
        );
      }
      backgroundAtRef.current = null;
      return;
    }
    if (!settings.hasPin || settings.autoLockSeconds === 0) return;
    if (backgroundAtRef.current === null) return;

    const elapsedSeconds = (Date.now() - backgroundAtRef.current) / 1000;
    backgroundAtRef.current = null;
    if (elapsedSeconds >= settings.autoLockSeconds) {
      setIsLocked(true);
    }
  }, [settings.hasPin, settings.autoLockSeconds]);

  useEffect(() => {
    function onVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        handleBackgroundTransition();
      } else if (document.visibilityState === 'visible') {
        handleForegroundTransition();
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleBackgroundTransition, handleForegroundTransition]);

  const lockNow = useCallback(() => {
    if (settings.hasPin) {
      setIsLocked(true);
    }
  }, [settings.hasPin]);

  const unlockWithPin = useCallback(
    async (pin: string): Promise<PinVerifyResult> => {
      const res = await appLockService.verifyPinDetailed(pin);
      if (res.ok) {
        setIsLocked(false);
      }
      return res;
    },
    []
  );

  const unlockWithBiometric =
    useCallback(async (): Promise<BiometricAuthResult> => {
      if (!settings.biometricEnabled || !biometricAvailable) {
        return {
          success: false,
          message:
            biometricUnavailableReason ??
            'Biometria indisponível neste aparelho. Use seu PIN de 6 dígitos.',
        };
      }
      const result = await appLockService.authenticateBiometric();
      if (result.success) {
        setIsLocked(false);
      }
      return result;
    }, [
      settings.biometricEnabled,
      biometricAvailable,
      biometricUnavailableReason,
    ]);

  const configurePin = useCallback(async (pin: string, currentPin?: string) => {
    await appLockService.setPin(pin, currentPin);
    const updated = await appLockService.getSettings();
    setSettings((prev) => ({
      ...updated,
      biometricEnabled: updated.biometricEnabled && prev.biometricEnabled,
    }));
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
