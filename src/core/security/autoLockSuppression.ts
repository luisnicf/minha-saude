/**
 * Supressão temporária do bloqueio automático por inatividade.
 *
 * Usa tokens independentes (um por operação), de modo que operações concorrentes
 * (ex.: seletor de arquivos + compartilhamento) não se cancelem mutuamente.
 * Cada token possui um teto de duração, evitando supressão indefinida.
 */
export const DEFAULT_SUPPRESSION_MS = 60_000;
export const MAX_SUPPRESSION_MS = 5 * 60_000;
export const DEFAULT_GRACE_MS = 1_500;

export interface AutoLockSuppression {
  /** Abre uma supressão. Retorna função idempotente que a libera. */
  acquire: (maxDurationMs?: number) => () => void;
  /** Executa uma ação protegida; libera em finally (após carência opcional). */
  run: <T>(action: () => Promise<T>, graceAfterMs?: number) => Promise<T>;
  isSuppressed: () => boolean;
  activeCount: () => number;
}

function clampDuration(ms: number | undefined): number {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) {
    return DEFAULT_SUPPRESSION_MS;
  }
  return Math.min(ms, MAX_SUPPRESSION_MS);
}

export function createAutoLockSuppression(): AutoLockSuppression {
  let nextId = 1;
  const tokens = new Map<number, ReturnType<typeof setTimeout>>();

  const acquire = (maxDurationMs?: number): (() => void) => {
    const id = nextId;
    nextId += 1;
    const timer = setTimeout(() => {
      tokens.delete(id);
    }, clampDuration(maxDurationMs));
    tokens.set(id, timer);

    let released = false;
    return () => {
      if (released) return;
      released = true;
      const pending = tokens.get(id);
      if (pending !== undefined) {
        clearTimeout(pending);
        tokens.delete(id);
      }
    };
  };

  const run = async <T>(
    action: () => Promise<T>,
    graceAfterMs: number = DEFAULT_GRACE_MS
  ): Promise<T> => {
    const release = acquire(MAX_SUPPRESSION_MS);
    try {
      return await action();
    } finally {
      if (graceAfterMs > 0) {
        // Carência curta: o evento visibilitychange pode chegar logo após a ação.
        setTimeout(release, graceAfterMs);
      } else {
        release();
      }
    }
  };

  return {
    acquire,
    run,
    isSuppressed: () => tokens.size > 0,
    activeCount: () => tokens.size,
  };
}

export const autoLockSuppression = createAutoLockSuppression();
