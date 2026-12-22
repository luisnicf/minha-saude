/**
 * Orquestra o desbloqueio seguro garantindo que a persistência do perfil
 * e das preferências de acesso conclua ANTES de liberar o bloqueio da UI.
 * Se a persistência falhar, o bloqueio NÃO é liberado e o erro é propagado.
 */
export async function executeSafeUnlockSequence<
  T extends { ok?: boolean; success?: boolean },
>(
  authenticate: () => Promise<T>,
  beforeUnlock: (() => Promise<void>) | undefined,
  releaseLock: () => void
): Promise<T> {
  const result = await authenticate();
  const succeeded = Boolean(result.ok || result.success);
  if (!succeeded) {
    return result;
  }

  if (beforeUnlock) {
    await beforeUnlock();
  }

  releaseLock();
  return result;
}

/**
 * Avalia se o limite de inatividade configurado (em segundos) foi atingido.
 * Retorna false quando o bloqueio automático está desativado (<= 0).
 */
export function shouldLockAfterInactivity(
  lastActivityMs: number,
  nowMs: number,
  autoLockSeconds: number
): boolean {
  if (!Number.isFinite(autoLockSeconds) || autoLockSeconds <= 0) {
    return false;
  }
  const elapsedMs = nowMs - lastActivityMs;
  return elapsedMs >= autoLockSeconds * 1000;
}

export type InactivityDecision =
  | { action: 'lock' }
  | { action: 'wait'; delayMs: number };

/**
 * Decide o que fazer quando o temporizador de inatividade dispara ou quando o
 * app volta ao primeiro plano.
 * - Operação protegida em andamento (suprimido): conta como atividade e aguarda
 *   uma janela completa.
 * - Desbloqueio em andamento: nunca bloqueia; reavalia em breve.
 * - Limite atingido: bloqueia. Caso contrário aguarda apenas o tempo restante.
 */
export function decideInactivityAction(input: {
  suppressed: boolean;
  unlockBusy: boolean;
  lastActivityMs: number;
  nowMs: number;
  autoLockSeconds: number;
}): InactivityDecision {
  const windowMs = Math.max(0, input.autoLockSeconds) * 1000;
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    return { action: 'wait', delayMs: 60_000 };
  }
  if (input.suppressed) {
    return { action: 'wait', delayMs: windowMs };
  }
  if (input.unlockBusy) {
    return { action: 'wait', delayMs: 1_000 };
  }
  if (shouldLockAfterInactivity(input.lastActivityMs, input.nowMs, input.autoLockSeconds)) {
    return { action: 'lock' };
  }
  const elapsed = input.nowMs - input.lastActivityMs;
  return { action: 'wait', delayMs: Math.max(1_000, windowMs - elapsed) };
}
