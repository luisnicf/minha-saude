import { describe, expect, it, vi } from 'vitest';
import {
  executeSafeUnlockSequence,
  shouldLockAfterInactivity,
} from './unlockFlow';

describe('Fase 3.1 — Sequência segura de desbloqueio e bloqueio por inatividade', () => {
  it('aguarda persistência atrasada do perfil antes de liberar o bloqueio (desbloqueio por senha)', async () => {
    const events: string[] = [];

    const authenticate = vi.fn(async () => {
      events.push('auth_password_ok');
      return { ok: true };
    });

    const beforeUnlock = vi.fn(async () => {
      events.push('persist_profile_start');
      await new Promise((resolve) => setTimeout(resolve, 30));
      events.push('persist_profile_done');
    });

    const releaseLock = vi.fn(() => {
      events.push('lock_released');
    });

    const res = await executeSafeUnlockSequence(
      authenticate,
      beforeUnlock,
      releaseLock
    );

    expect(res.ok).toBe(true);
    expect(events).toEqual([
      'auth_password_ok',
      'persist_profile_start',
      'persist_profile_done',
      'lock_released',
    ]);
  });

  it('aguarda persistência do perfil antes de liberar no desbloqueio por biometria', async () => {
    const events: string[] = [];

    const authenticate = vi.fn(async () => {
      events.push('auth_biometric_ok');
      return { success: true };
    });

    const beforeUnlock = vi.fn(async () => {
      events.push('persist_profile_done');
    });

    const releaseLock = vi.fn(() => {
      events.push('lock_released');
    });

    const res = await executeSafeUnlockSequence(
      authenticate,
      beforeUnlock,
      releaseLock
    );

    expect(res.success).toBe(true);
    expect(events).toEqual([
      'auth_biometric_ok',
      'persist_profile_done',
      'lock_released',
    ]);
  });

  it('NÃO libera o bloqueio se a persistência do perfil falhar', async () => {
    const releaseLock = vi.fn();

    await expect(
      executeSafeUnlockSequence(
        async () => ({ ok: true }),
        async () => {
          throw new Error('Falha de gravação SQLite');
        },
        releaseLock
      )
    ).rejects.toThrow(/Falha de gravação SQLite/);

    expect(releaseLock).not.toHaveBeenCalled();
  });

  it('NÃO persiste perfil nem libera bloqueio quando a autenticação falha', async () => {
    const beforeUnlock = vi.fn();
    const releaseLock = vi.fn();

    const res = await executeSafeUnlockSequence(
      async () => ({ ok: false, remainingAttempts: 4 }),
      beforeUnlock,
      releaseLock
    );

    expect(res.ok).toBe(false);
    expect(beforeUnlock).not.toHaveBeenCalled();
    expect(releaseLock).not.toHaveBeenCalled();
  });

  it('avalia corretamente bloqueio por inatividade, reinício após interação, retorno de segundo plano e modo desativado', () => {
    const t0 = 1_000_000;

    // Configuração desativada (0 segundos)
    expect(shouldLockAfterInactivity(t0, t0 + 999_000, 0)).toBe(false);

    // Antes do limite de 60s
    expect(shouldLockAfterInactivity(t0, t0 + 59_999, 60)).toBe(false);

    // Ao atingir exatamente 60s
    expect(shouldLockAfterInactivity(t0, t0 + 60_000, 60)).toBe(true);

    // Após interação em t0 + 50s, contador reinicia e não bloqueia em t0 + 70s
    const afterInteraction = t0 + 50_000;
    expect(shouldLockAfterInactivity(afterInteraction, t0 + 70_000, 60)).toBe(
      false
    );

    // Retorno de aba em segundo plano após 5 minutos com limite de 60s -> bloqueia
    expect(shouldLockAfterInactivity(afterInteraction, t0 + 350_000, 60)).toBe(
      true
    );
  });
});
