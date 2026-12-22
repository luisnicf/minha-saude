import type { AppLockSettings } from './appLockService';

/**
 * Estados explícitos do portão de segurança (fail-closed).
 *
 * - initializing: leitura das configurações em andamento (nada clínico é exibido).
 * - error: não foi possível confirmar o estado de segurança (nada clínico é exibido).
 * - locked: senha configurada e aplicativo bloqueado (exibe apenas o overlay de acesso).
 * - open: estado de segurança CONFIRMADO e acesso autorizado.
 */
export type SecurityGateState = 'initializing' | 'error' | 'locked' | 'open';

export function resolveSecurityGate(input: {
  initializing: boolean;
  loadError: boolean;
  isLocked: boolean;
  hasPin: boolean;
}): SecurityGateState {
  if (input.initializing) return 'initializing';
  // Falha de leitura NUNCA equivale a "sem senha".
  if (input.loadError) return 'error';
  if (input.hasPin && input.isLocked) return 'locked';
  return 'open';
}

export type SecuritySnapshot =
  | {
      status: 'ready';
      settings: AppLockSettings;
      biometricAvailable: boolean;
      biometricUnavailableReason: string | null;
    }
  | { status: 'error'; message: string };

interface SecurityReader {
  getSettings: () => Promise<AppLockSettings>;
  checkBiometricAvailability: () => Promise<{
    available: boolean;
    reason: string | null;
  }>;
}

/**
 * Falhas ao ler as configurações resultam em `status: 'error'`. Falhas ao
 * verificar biometria apenas desativam esse método de autenticação.
 */
export async function readSecuritySnapshot(
  reader: SecurityReader
): Promise<SecuritySnapshot> {
  let current: AppLockSettings;
  try {
    current = await reader.getSettings();
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Falha desconhecida ao ler as configurações de segurança.',
    };
  }

  try {
    const bio = await reader.checkBiometricAvailability();
    return {
      status: 'ready',
      settings: {
        ...current,
        biometricEnabled: current.biometricEnabled && bio.available,
      },
      biometricAvailable: bio.available,
      biometricUnavailableReason: bio.reason,
    };
  } catch (error) {
    return {
      status: 'ready',
      settings: { ...current, biometricEnabled: false },
      biometricAvailable: false,
      biometricUnavailableReason:
        error instanceof Error && error.message
          ? error.message
          : 'Falha desconhecida ao verificar disponibilidade biométrica.',
    };
  }
}
