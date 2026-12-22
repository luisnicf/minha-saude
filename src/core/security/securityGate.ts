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
 * Lê as configurações de segurança sem nunca lançar exceção. Qualquer falha
 * resulta em `status: 'error'`, que o portão trata como acesso NEGADO.
 */
export async function readSecuritySnapshot(
  reader: SecurityReader
): Promise<SecuritySnapshot> {
  try {
    const [current, bio] = await Promise.all([
      reader.getSettings(),
      reader.checkBiometricAvailability(),
    ]);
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
      status: 'error',
      message:
        error instanceof Error
          ? error.message
          : 'Falha desconhecida ao ler as configurações de segurança.',
    };
  }
}
