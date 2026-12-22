import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { AppLockSettings } from './appLockService';
import {
  createAutoBiometricCoordinator,
  createExclusiveGuard,
  persistAccessPreferenceSafely,
} from './accessFlow';
import {
  MAX_SUPPRESSION_MS,
  createAutoLockSuppression,
} from './autoLockSuppression';
import { readSecuritySnapshot, resolveSecurityGate } from './securityGate';
import {
  decideInactivityAction,
  executeSafeUnlockSequence,
} from './unlockFlow';

const WITH_PIN: AppLockSettings = {
  hasPin: true,
  biometricEnabled: false,
  autoLockSeconds: 60,
};

const BIO_OK = { available: true, reason: null };

describe('Fase 4.1 — Portão de segurança fail-closed (C1)', () => {
  it('falha em getSettings() mantém o conteúdo protegido (nunca "open")', async () => {
    const snapshot = await readSecuritySnapshot({
      getSettings: async () => {
        throw new Error('SQLITE_IOERR');
      },
      checkBiometricAvailability: async () => BIO_OK,
    });

    expect(snapshot.status).toBe('error');
    // A falha prevalece independentemente do PIN ou do estado de bloqueio.
    for (const hasPin of [true, false]) {
      for (const isLocked of [true, false]) {
        expect(
          resolveSecurityGate({
            initializing: false,
            loadError: snapshot.status === 'error',
            isLocked,
            hasPin,
          })
        ).toBe('error');
      }
    }
  });

  it('falha isolada na biometria a desativa, registra o motivo e mantém o fluxo por senha', async () => {
    const reason = 'plugin indisponível';
    const snapshot = await readSecuritySnapshot({
      getSettings: async () => WITH_PIN,
      checkBiometricAvailability: async () => {
        throw new Error(reason);
      },
    });

    expect(snapshot).toMatchObject({
      status: 'ready',
      settings: { ...WITH_PIN, biometricEnabled: false },
      biometricAvailable: false,
      biometricUnavailableReason: reason,
    });

    expect(
      resolveSecurityGate({
        initializing: false,
        loadError: snapshot.status === 'error',
        isLocked: true,
        hasPin: WITH_PIN.hasPin,
      })
    ).toBe('locked');
    expect(
      resolveSecurityGate({
        initializing: false,
        loadError: snapshot.status === 'error',
        isLocked: false,
        hasPin: WITH_PIN.hasPin,
      })
    ).toBe('open');
  });

  it('erro de inicialização não libera: initializing → error nunca passa por "open"', () => {
    const seen = [
      { initializing: true, loadError: false, isLocked: true, hasPin: false },
      { initializing: false, loadError: true, isLocked: true, hasPin: false },
    ].map(resolveSecurityGate);
    expect(seen).toEqual(['initializing', 'error']);
    expect(seen).not.toContain('open');
  });

  it('recupera após falha transitória e só libera após autenticação', async () => {
    let calls = 0;
    const reader = {
      getSettings: async (): Promise<AppLockSettings> => {
        calls += 1;
        if (calls === 1) throw new Error('falha transitória');
        return WITH_PIN;
      },
      checkBiometricAvailability: async () => BIO_OK,
    };

    const timeline: string[] = [];

    const first = await readSecuritySnapshot(reader);
    timeline.push(
      resolveSecurityGate({
        initializing: false,
        loadError: first.status === 'error',
        isLocked: true,
        hasPin: false,
      })
    );

    // "Tentar novamente"
    const second = await readSecuritySnapshot(reader);
    expect(second.status).toBe('ready');
    const hasPin = second.status === 'ready' && second.settings.hasPin;
    timeline.push(
      resolveSecurityGate({
        initializing: false,
        loadError: false,
        isLocked: true,
        hasPin,
      })
    );

    // Desbloqueio efetivo
    timeline.push(
      resolveSecurityGate({
        initializing: false,
        loadError: false,
        isLocked: false,
        hasPin,
      })
    );

    expect(timeline).toEqual(['error', 'locked', 'open']);
    expect(calls).toBe(2);
  });

  it('sem senha configurada (confirmado) o app abre; com senha, só após desbloqueio', () => {
    expect(
      resolveSecurityGate({ initializing: false, loadError: false, isLocked: false, hasPin: false })
    ).toBe('open');
    expect(
      resolveSecurityGate({ initializing: false, loadError: false, isLocked: true, hasPin: true })
    ).toBe('locked');
  });

  it('App.tsx só monta ProfileProvider/rotas depois de tratar error, initializing e locked', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
    const gateFn = src.slice(src.indexOf('function AppLockGate'));
    const iError = gateFn.indexOf("gate === 'error'");
    const iInit = gateFn.indexOf("gate === 'initializing'");
    const iLocked = gateFn.indexOf("gate === 'locked'");
    const iProfile = gateFn.indexOf('<ProfileProvider>');
    expect(iError).toBeGreaterThan(-1);
    expect(iInit).toBeGreaterThan(iError);
    expect(iLocked).toBeGreaterThan(iInit);
    expect(iProfile).toBeGreaterThan(iLocked);
    // Sem o antigo teste inseguro baseado só em settings.hasPin.
    expect(gateFn).not.toContain('if (isLocked && settings.hasPin)');
  });
});

describe('Fase 4.1 — Supressão do auto-lock com tokens (A3)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('operação protegida suprime e libera ao terminar; volta ao normal', () => {
    const s = createAutoLockSuppression();
    expect(s.isSuppressed()).toBe(false);
    const release = s.acquire(30_000);
    expect(s.isSuppressed()).toBe(true);
    release();
    expect(s.isSuppressed()).toBe(false);
  });

  it('supressões concorrentes são independentes (tokens)', () => {
    const s = createAutoLockSuppression();
    const picker = s.acquire(60_000);
    const share = s.acquire(60_000);
    expect(s.activeCount()).toBe(2);

    picker();
    expect(s.isSuppressed()).toBe(true); // share ainda ativo
    picker(); // idempotente: não libera o token alheio
    expect(s.activeCount()).toBe(1);

    share();
    expect(s.isSuppressed()).toBe(false);
  });

  it('token expira sozinho (nunca fica ativo indefinidamente) e respeita teto', () => {
    const s = createAutoLockSuppression();
    s.acquire(10_000);
    s.acquire(Number.POSITIVE_INFINITY); // inválido → padrão (60 s)
    s.acquire(10 * 60_000); // acima do teto → limitado a 5 min

    vi.advanceTimersByTime(10_001);
    expect(s.activeCount()).toBe(2);
    vi.advanceTimersByTime(60_000);
    expect(s.activeCount()).toBe(1);
    vi.advanceTimersByTime(MAX_SUPPRESSION_MS);
    expect(s.isSuppressed()).toBe(false);
  });

  it('run() libera o token mesmo quando a ação falha (finally)', async () => {
    const s = createAutoLockSuppression();
    const failing = s.run(async () => {
      expect(s.isSuppressed()).toBe(true);
      throw new Error('falha no seletor');
    }, 500);

    await expect(failing).rejects.toThrow('falha no seletor');
    // Carência curta ainda ativa
    expect(s.isSuppressed()).toBe(true);
    vi.advanceTimersByTime(501);
    expect(s.isSuppressed()).toBe(false);
  });

  it('run() concorrente: a primeira a terminar não derruba a supressão da segunda', async () => {
    const s = createAutoLockSuppression();
    let finishSlow: () => void = () => undefined;
    const slow = s.run(
      () => new Promise<void>((resolveSlow) => (finishSlow = resolveSlow)),
      0
    );
    await s.run(async () => 'rápida', 0);
    expect(s.isSuppressed()).toBe(true);
    finishSlow();
    await slow;
    expect(s.isSuppressed()).toBe(false);
  });

  it('decisão de inatividade: protegido não bloqueia; sem proteção bloqueia; tempo restante é respeitado', () => {
    const base = { unlockBusy: false, autoLockSeconds: 60, lastActivityMs: 0 };

    // Operação protegida: nunca bloqueia, mesmo passados 10 min.
    expect(
      decideInactivityAction({ ...base, suppressed: true, nowMs: 600_000 })
    ).toEqual({ action: 'wait', delayMs: 60_000 });

    // Sem operação protegida: comportamento normal.
    expect(
      decideInactivityAction({ ...base, suppressed: false, nowMs: 60_000 })
    ).toEqual({ action: 'lock' });

    // Voltou ao primeiro plano antes do limite: aguarda só o restante (não 60 s cheios).
    expect(
      decideInactivityAction({ ...base, suppressed: false, nowMs: 55_000 })
    ).toEqual({ action: 'wait', delayMs: 5_000 });

    // Desbloqueio em andamento nunca bloqueia.
    expect(
      decideInactivityAction({ ...base, suppressed: false, unlockBusy: true, nowMs: 120_000 })
    ).toEqual({ action: 'wait', delayMs: 1_000 });

    // Desativado.
    expect(
      decideInactivityAction({ ...base, autoLockSeconds: 0, suppressed: false, nowMs: 9e9 }).action
    ).toBe('wait');
  });

  it('fluxo completo: operação protegida evita bloqueio e, após liberar, bloqueio volta ao normal', async () => {
    const s = createAutoLockSuppression();
    let lastActivity = 0;
    const limit = 60;
    const evaluate = (now: number) => {
      const suppressed = s.isSuppressed();
      if (suppressed) lastActivity = now;
      return decideInactivityAction({
        suppressed,
        unlockBusy: false,
        lastActivityMs: lastActivity,
        nowMs: now,
        autoLockSeconds: limit,
      }).action;
    };

    const release = s.acquire(MAX_SUPPRESSION_MS);
    expect(evaluate(90_000)).toBe('wait'); // usuário escolhendo arquivo por 90 s
    release();
    expect(evaluate(91_000)).toBe('wait'); // janela reiniciada
    expect(evaluate(90_000 + 61_000)).toBe('lock'); // normal após a operação
  });
});

describe('Fase 4.1 — Biometria automática e concorrência (A2)', () => {
  const ready = {
    overlayVisible: true,
    biometricUsable: true,
    prefsSettled: true,
    lockoutChecked: true,
    lockoutSeconds: 0,
    recoveryOpen: false,
  };

  it('inicialização rápida: preferências já resolvidas → inicia exatamente uma vez', () => {
    const c = createAutoBiometricCoordinator();
    expect(c.shouldStart(ready)).toBe(true);
    // Re-renders subsequentes não disparam de novo (sem execução duplicada).
    expect(c.shouldStart(ready)).toBe(false);
    expect(c.shouldStart(ready)).toBe(false);
  });

  it('inicialização lenta: aguarda preferências e bloqueio progressivo, sem timeout arbitrário', () => {
    const c = createAutoBiometricCoordinator();
    // Re-renders enquanto a leitura de preferências ainda ocorre (>220 ms no Android)
    for (let i = 0; i < 10; i += 1) {
      expect(c.shouldStart({ ...ready, prefsSettled: false })).toBe(false);
    }
    expect(c.shouldStart({ ...ready, lockoutChecked: false })).toBe(false);
    expect(c.hasStarted()).toBe(false);

    // Preferências carregadas: inicia UMA vez e não é "consumida" antes disso.
    expect(c.shouldStart(ready)).toBe(true);
    expect(c.shouldStart(ready)).toBe(false);
  });

  it('não inicia durante bloqueio progressivo ou recuperação de acesso; reset permite novo ciclo', () => {
    const c = createAutoBiometricCoordinator();
    expect(c.shouldStart({ ...ready, lockoutSeconds: 30 })).toBe(false);
    expect(c.shouldStart({ ...ready, recoveryOpen: true })).toBe(false);
    expect(c.shouldStart({ ...ready, biometricUsable: false })).toBe(false);
    expect(c.shouldStart({ ...ready, overlayVisible: false })).toBe(false);
    expect(c.shouldStart(ready)).toBe(true);

    c.reset(); // novo bloqueio
    expect(c.shouldStart(ready)).toBe(true);
  });

  it('senha e biometria concorrentes: apenas uma sequência executa por vez', async () => {
    const guard = createExclusiveGuard();
    const events: string[] = [];
    let finishBio: () => void = () => undefined;

    const attempt = async (kind: 'bio' | 'pin', work: () => Promise<void>) => {
      if (!guard.tryAcquire()) {
        events.push(`${kind}:bloqueada`);
        return false;
      }
      try {
        events.push(`${kind}:inicio`);
        await work();
        events.push(`${kind}:fim`);
        return true;
      } finally {
        guard.release();
      }
    };

    const bio = attempt('bio', () => new Promise<void>((r) => (finishBio = r)));
    const pin = await attempt('pin', async () => undefined);
    expect(pin).toBe(false);

    finishBio();
    expect(await bio).toBe(true);
    // Liberada após o término: nova tentativa funciona.
    expect(await attempt('pin', async () => undefined)).toBe(true);
    expect(events).toEqual([
      'bio:inicio',
      'pin:bloqueada',
      'bio:fim',
      'pin:inicio',
      'pin:fim',
    ]);
  });

  it('guarda é liberada quando a tentativa falha', async () => {
    const guard = createExclusiveGuard();
    await expect(
      (async () => {
        guard.tryAcquire();
        try {
          throw new Error('erro de persistência');
        } finally {
          guard.release();
        }
      })()
    ).rejects.toThrow();
    expect(guard.isBusy()).toBe(false);
  });

  it('"Lembrar de mim" preservado: preferência não lida NÃO é sobrescrita', async () => {
    const setActiveProfileId = vi.fn(async () => undefined);
    const savePreference = vi.fn(async () => undefined);

    // Preferências ainda carregando / falharam (closure obsoleto do cenário >220 ms)
    for (const prefsStatus of ['loading', 'failed'] as const) {
      await persistAccessPreferenceSafely(
        { prefsStatus, selectedProfileId: '', rememberMe: false },
        { setActiveProfileId, savePreference }
      );
    }
    expect(savePreference).not.toHaveBeenCalled();
    expect(setActiveProfileId).not.toHaveBeenCalled();

    // Falhou a leitura, mas o usuário escolheu perfil: grava só o perfil ativo.
    await persistAccessPreferenceSafely(
      { prefsStatus: 'failed', selectedProfileId: 'p2', rememberMe: false },
      { setActiveProfileId, savePreference }
    );
    expect(setActiveProfileId).toHaveBeenCalledWith('p2');
    expect(savePreference).not.toHaveBeenCalled();
  });

  it('"Lembrar de mim" carregado é salvo com o perfil correto (ou limpo quando desmarcado)', async () => {
    const setActiveProfileId = vi.fn(async () => undefined);
    const savePreference = vi.fn(async () => undefined);

    await persistAccessPreferenceSafely(
      { prefsStatus: 'loaded', selectedProfileId: 'p2', rememberMe: true },
      { setActiveProfileId, savePreference }
    );
    expect(savePreference).toHaveBeenLastCalledWith(true, 'p2');

    await persistAccessPreferenceSafely(
      { prefsStatus: 'loaded', selectedProfileId: 'p2', rememberMe: false },
      { setActiveProfileId, savePreference }
    );
    expect(savePreference).toHaveBeenLastCalledWith(false, null);
  });

  it('falha ao persistir o perfil impede liberar o bloqueio (preserva fluxo da etapa 3.1)', async () => {
    const release = vi.fn();
    const persist = () =>
      persistAccessPreferenceSafely(
        { prefsStatus: 'loaded', selectedProfileId: 'p2', rememberMe: true },
        {
          setActiveProfileId: async () => {
            throw new Error('falha de gravação');
          },
          savePreference: async () => undefined,
        }
      );

    await expect(
      executeSafeUnlockSequence(async () => ({ success: true }), persist, release)
    ).rejects.toThrow('falha de gravação');
    expect(release).not.toHaveBeenCalled();
  });

  it('AppLockOverlay não usa mais o timeout de 220 ms nem closures de preferência', () => {
    const src = readFileSync(
      resolve(process.cwd(), 'src/shared/components/AppLockOverlay.tsx'),
      'utf-8'
    );
    expect(src).not.toContain('}, 220)');
    expect(src).toContain('createAutoBiometricCoordinator');
    expect(src).toContain('persistAccessPreferenceSafely');
  });
});
