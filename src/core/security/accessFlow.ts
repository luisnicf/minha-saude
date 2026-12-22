/**
 * Guarda de execução exclusiva: impede que senha e biometria (ou duas
 * tentativas) executem a sequência de desbloqueio simultaneamente.
 */
export interface ExclusiveGuard {
  tryAcquire: () => boolean;
  release: () => void;
  isBusy: () => boolean;
}

export function createExclusiveGuard(): ExclusiveGuard {
  let busy = false;
  return {
    tryAcquire: () => {
      if (busy) return false;
      busy = true;
      return true;
    },
    release: () => {
      busy = false;
    },
    isBusy: () => busy,
  };
}

/**
 * Coordena a biometria automática: só inicia quando preferências, verificação
 * de bloqueio progressivo e demais condições estiverem resolvidas, e no máximo
 * uma vez por exibição da tela de bloqueio. Não depende de timeouts arbitrários.
 */
export interface AutoBiometricReadiness {
  overlayVisible: boolean;
  biometricUsable: boolean;
  prefsSettled: boolean;
  lockoutChecked: boolean;
  lockoutSeconds: number;
  recoveryOpen: boolean;
}

export function createAutoBiometricCoordinator() {
  let started = false;
  return {
    /** Retorna true exatamente uma vez, quando todas as condições forem atendidas. */
    shouldStart(state: AutoBiometricReadiness): boolean {
      if (started) return false;
      if (
        !state.overlayVisible ||
        !state.biometricUsable ||
        !state.prefsSettled ||
        !state.lockoutChecked ||
        state.lockoutSeconds > 0 ||
        state.recoveryOpen
      ) {
        return false;
      }
      started = true;
      return true;
    },
    reset(): void {
      started = false;
    },
    hasStarted: () => started,
  };
}

export type PreferencesStatus = 'loading' | 'loaded' | 'failed';

/**
 * Persiste perfil selecionado e preferência "Lembrar de mim" sem jamais
 * sobrescrever a preferência salva quando ela não pôde ser lida.
 */
export async function persistAccessPreferenceSafely(
  input: {
    prefsStatus: PreferencesStatus;
    selectedProfileId: string;
    rememberMe: boolean;
  },
  deps: {
    setActiveProfileId: (id: string) => Promise<void>;
    savePreference: (enabled: boolean, profileId: string | null) => Promise<void>;
  }
): Promise<void> {
  if (input.selectedProfileId) {
    await deps.setActiveProfileId(input.selectedProfileId);
  }
  if (input.prefsStatus !== 'loaded') {
    // Preferência não confirmada: preserva o valor persistido.
    return;
  }
  await deps.savePreference(
    input.rememberMe,
    input.rememberMe ? input.selectedProfileId || null : null
  );
}
