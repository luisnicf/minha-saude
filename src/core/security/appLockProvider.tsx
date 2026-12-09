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
import { appLockService, type AppLockSettings } from './appLockService';

interface AppLockContextValue {
  settings: AppLockSettings;
  isLocked: boolean;
  loading: boolean;
  lockNow: () => void;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometric: () => Promise<boolean>;
  configurePin: (pin: string) => Promise<void>;
  disablePin: () => Promise<void>;
  toggleBiometric: (enabled: boolean) => Promise<void>;
  updateAutoLockSeconds: (seconds: number) => Promise<void>;
  refreshSecuritySettings: () => Promise<void>;
}

const AppLockContext = createContext<AppLockContextValue | null>(null);

export function AppLockProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppLockSettings>({
    hasPin: false,
    biometricEnabled: false,
    autoLockSeconds: 0,
  });
  const [isLocked, setIsLocked] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const backgroundAtRef = useRef<number | null>(null);

  const refreshSecuritySettings = useCallback(async () => {
    setLoading(true);
    try {
      const current = await appLockService.getSettings();
      setSettings(current);
      setIsLocked(current.hasPin);
    } catch (error) {
      console.error('Erro ao carregar configurações de bloqueio:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshSecuritySettings();
  }, [refreshSecuritySettings]);

  const handleBackgroundTransition = useCallback(() => {
    if (!settings.hasPin) return;
    if (settings.autoLockSeconds === 0) {
      setIsLocked(true);
      backgroundAtRef.current = null;
    } else {
      backgroundAtRef.current = Date.now();
    }
  }, [settings.hasPin, settings.autoLockSeconds]);

  const handleForegroundTransition = useCallback(() => {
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

  const unlockWithPin = useCallback(async (pin: string): Promise<boolean> => {
    const ok = await appLockService.verifyPin(pin);
    if (ok) {
      setIsLocked(false);
    }
    return ok;
  }, []);

  const unlockWithBiometric = useCallback(async (): Promise<boolean> => {
    if (!settings.biometricEnabled) return false;
    const ok = await appLockService.authenticateBiometric();
    if (ok) {
      setIsLocked(false);
    }
    return ok;
  }, [settings.biometricEnabled]);

  const configurePin = useCallback(async (pin: string) => {
    await appLockService.setPin(pin);
    const updated = await appLockService.getSettings();
    setSettings(updated);
    setIsLocked(false);
  }, []);

  const disablePin = useCallback(async () => {
    await appLockService.clearPin();
    const updated = await appLockService.getSettings();
    setSettings(updated);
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
    setSettings(updated);
  }, []);

  const value = useMemo<AppLockContextValue>(
    () => ({
      settings,
      isLocked,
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
      isLocked,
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

export function useAppLock(): AppLockContextValue {
  const ctx = useContext(AppLockContext);
  if (!ctx) {
    throw new Error('useAppLock deve ser usado dentro de AppLockProvider');
  }
  return ctx;
}