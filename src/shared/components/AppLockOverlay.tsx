import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
} from 'lucide-react';
import { useAppLock } from '../../core/security/appLockProvider';
import { appLockService } from '../../core/security/appLockService';
import { rememberMeService } from '../../core/security/rememberMeService';
import {
  createAutoBiometricCoordinator,
  createExclusiveGuard,
  persistAccessPreferenceSafely,
  type PreferencesStatus,
} from '../../core/security/accessFlow';
import { profilesRepository } from '../../modules/profile/repository';
import type { Profile } from '../../modules/profile/types';
import {
  AuthorialEcgPulse,
  BrandWordmark,
  ONBOARDING_BTN_GLASS_CLASS,
  ONBOARDING_BTN_PRIMARY_CLASS,
  OnboardingCanvas,
  OnboardingGlassCard,
} from '../../modules/onboarding/components/OnboardingShell';
import { useBodyScrollLock, useModalFocus } from './Modal';

const AccessRecoveryModal = lazy(() =>
  import('../../modules/onboarding/AccessRecoveryModal').then((m) => ({
    default: m.AccessRecoveryModal,
  }))
);

export function AppLockOverlay() {
  const {
    settings,
    biometricAvailable,
    isLocked,
    unlockWithPin,
    unlockWithBiometric,
  } = useAppLock();

  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);
  const [lockoutChecked, setLockoutChecked] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [localProfiles, setLocalProfiles] = useState<Profile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [prefsStatus, setPrefsStatus] = useState<PreferencesStatus>('loading');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const [autoBiometric] = useState(() => createAutoBiometricCoordinator());
  // Guarda síncrona: impede senha e biometria simultâneas (estado React é assíncrono).
  const [attemptGuard] = useState(() => createExclusiveGuard());

  // Valores mais recentes lidos pelos callbacks sem recriá-los (evita closures obsoletos).
  const latestRef = useRef({
    rememberMe: false,
    selectedProfileId: '',
    prefsStatus: 'loading' as PreferencesStatus,
  });
  useEffect(() => {
    latestRef.current = { rememberMe, selectedProfileId, prefsStatus };
  }, [rememberMe, selectedProfileId, prefsStatus]);

  const canUseBiometric = settings.biometricEnabled && biometricAvailable;
  const overlayVisible = isLocked && settings.hasPin;

  useBodyScrollLock(overlayVisible);
  useModalFocus(overlayVisible, dialogRef, inputRef);

  // Carrega preferência "Lembrar de mim" e perfis locais (sem armazenar senhas)
  useEffect(() => {
    if (!overlayVisible) return;
    let active = true;
    void Promise.all([
      rememberMeService.getPreference(),
      profilesRepository.listProfiles(),
      profilesRepository.getActiveProfileId(),
    ])
      .then(([pref, list, activeId]) => {
        if (!active) return;
        setRememberMe(pref.enabled);
        setLocalProfiles(list);
        const preferred =
          pref.enabled &&
          pref.profileId &&
          list.some((p) => p.id === pref.profileId)
            ? pref.profileId
            : activeId;
        setSelectedProfileId(preferred);
        setPrefsStatus('loaded');
      })
      .catch(() => {
        // Falha de leitura: a preferência persistida NÃO será sobrescrita.
        if (active) setPrefsStatus('failed');
      });
    return () => {
      active = false;
    };
  }, [overlayVisible]);

  const persistAccessPreference = useCallback(async () => {
    const latest = latestRef.current;
    await persistAccessPreferenceSafely(latest, {
      setActiveProfileId: (id) => profilesRepository.setActiveProfileId(id),
      savePreference: (enabled, profileId) =>
        rememberMeService.savePreference(enabled, profileId),
    });
  }, []);

  // Verifica bloqueio progressivo persistido ao exibir overlay
  useEffect(() => {
    if (!isLocked || !settings.hasPin) {
      autoBiometric.reset();
      return;
    }
    let active = true;
    void appLockService
      .getRemainingLockoutSeconds()
      .then((sec) => {
        if (active && sec > 0) {
          setLockoutSeconds(sec);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLockoutChecked(true);
      });
    return () => {
      active = false;
    };
  }, [isLocked, settings.hasPin, autoBiometric]);

  // Contagem regressiva do bloqueio progressivo
  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const submitPin = useCallback(
    async (candidate: string) => {
      if (lockoutSeconds > 0 || submitting) return;
      if (candidate.length !== 6) {
        setErrorMsg('Informe os 6 dígitos da senha.');
        inputRef.current?.focus();
        return;
      }
      if (!attemptGuard.tryAcquire()) return;

      setSubmitting(true);
      setErrorMsg(null);
      setStatusMsg('Verificando senha localmente...');
      try {
        const res = await unlockWithPin(candidate, persistAccessPreference);
        if (res.ok) {
          setPin('');
          setLockoutSeconds(0);
          setStatusMsg(null);
        } else {
          setPin('');
          setStatusMsg(null);
          if (res.lockoutSeconds && res.lockoutSeconds > 0) {
            setLockoutSeconds(res.lockoutSeconds);
            setErrorMsg(
              `Muitas tentativas incorretas. Aguarde ${res.lockoutSeconds}s para tentar novamente.`
            );
          } else if (
            typeof res.remainingAttempts === 'number' &&
            res.remainingAttempts > 0
          ) {
            setErrorMsg(
              `Senha incorreta. Restam ${res.remainingAttempts} tentativa(s) antes do bloqueio temporário.`
            );
          } else {
            setErrorMsg('Senha incorreta. Tente novamente.');
          }
          inputRef.current?.focus();
        }
      } catch (err) {
        setPin('');
        setStatusMsg(null);
        setErrorMsg(
          err instanceof Error
            ? `Não foi possível confirmar o perfil selecionado: ${err.message}`
            : 'Não foi possível confirmar o perfil selecionado. Tente novamente.'
        );
      } finally {
        attemptGuard.release();
        setSubmitting(false);
      }
    },
    [
      lockoutSeconds,
      submitting,
      unlockWithPin,
      persistAccessPreference,
      attemptGuard,
    ]
  );

  const handleBiometric = useCallback(async () => {
    if (!attemptGuard.tryAcquire()) return;
    setErrorMsg(null);
    setStatusMsg('Aguardando confirmação biométrica...');
    setSubmitting(true);
    try {
      const result = await unlockWithBiometric(persistAccessPreference);
      if (result.success) {
        setPin('');
        setLockoutSeconds(0);
        setStatusMsg(null);
      } else {
        setStatusMsg(null);
        setErrorMsg(
          result.message ??
            'Biometria indisponível neste momento. Use a senha de 6 dígitos.'
        );
      }
    } catch (err) {
      setStatusMsg(null);
      setErrorMsg(
        err instanceof Error
          ? `Não foi possível confirmar o perfil selecionado: ${err.message}`
          : 'Não foi possível confirmar o perfil selecionado. Tente novamente.'
      );
    } finally {
      attemptGuard.release();
      setSubmitting(false);
    }
  }, [unlockWithBiometric, persistAccessPreference, attemptGuard]);

  // Biometria automática: inicia UMA vez, somente após preferências e bloqueio
  // progressivo estarem resolvidos. Sem timeouts arbitrários e sem cancelamento
  // por re-render; a tentativa em andamento é protegida pela guarda exclusiva.
  useEffect(() => {
    const shouldStart = autoBiometric.shouldStart({
      overlayVisible,
      biometricUsable: canUseBiometric,
      prefsSettled: prefsStatus !== 'loading',
      lockoutChecked,
      lockoutSeconds,
      recoveryOpen,
    });
    if (shouldStart) {
      void Promise.resolve().then(handleBiometric);
    }
  }, [
    autoBiometric,
    overlayVisible,
    canUseBiometric,
    prefsStatus,
    lockoutChecked,
    lockoutSeconds,
    recoveryOpen,
    handleBiometric,
  ]);

  if (!overlayVisible || typeof document === 'undefined') return null;

  const isDisabled = submitting || lockoutSeconds > 0;

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Acesso ao prontuário"
      className="fixed inset-0 z-lock-overlay overflow-y-auto overscroll-contain"
    >
      <OnboardingCanvas centered>
        {/* Marca tipográfica minimalista com linha champagne */}
        <header className="mb-6 flex w-full flex-col items-center">
          <BrandWordmark variant="hero" />
        </header>

        <main className="flex w-full flex-col items-center gap-5">
          {/* Apresentação editorial + Pulso ECG minimalista */}
          <section className="flex w-full max-w-[320px] flex-col items-center gap-2 text-center">
            <h1 className="font-display text-[28px] leading-[34px] font-semibold tracking-tight text-[#083D2D] text-balance">
              Seu cuidado começa por aqui.
            </h1>
            <p className="text-[15px] leading-relaxed text-[#4A5C55]">
              Seu prontuário pessoal, seus exames e sua evolução reunidos em um
              só lugar.
            </p>
            <AuthorialEcgPulse />
          </section>

          {/* Cartão Modern Glass de Acesso */}
          <OnboardingGlassCard ariaLabel="Desbloqueio por senha ou biometria" className="p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPin(pin);
              }}
              className="flex flex-col gap-3"
            >
              {/* Seletor discreto de perfil quando houver múltiplos perfis no dispositivo */}
              {localProfiles.length > 1 && (
                <div className="space-y-1">
                  <label
                    htmlFor="lock-profile-select"
                    className="block text-xs font-semibold tracking-wide text-[#4A5C55]"
                  >
                    Perfil de acesso
                  </label>
                  <select
                    id="lock-profile-select"
                    value={selectedProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    disabled={isDisabled}
                    className="min-h-[42px] w-full rounded-[14px] border border-[#DCE5DF] bg-[#F7FAF8]/90 px-3 text-xs font-semibold text-[#083D2D] focus:border-[#005139] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005139]/20"
                  >
                    {localProfiles.map((prof) => (
                      <option key={prof.id} value={prof.id}>
                        {prof.name}
                        {prof.relationship_label
                          ? ` (${prof.relationship_label})`
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Cabeçalho Senha + 6 indicadores visuais */}
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="lock-pin-input"
                  className="text-xs font-semibold tracking-wide text-[#4A5C55]"
                >
                  Senha de acesso
                </label>
                <div
                  aria-hidden="true"
                  className="flex items-center gap-1.5"
                >
                  {[0, 1, 2, 3, 4, 5].map((idx) => {
                    const filled = idx < pin.length;
                    return (
                      <span
                        key={idx}
                        className={`h-2 w-2 rounded-full transition-colors duration-150 ${
                          filled ? 'bg-[#005139]' : 'bg-[#DCE5DF]'
                        }`}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Campo de PIN + Mostrar/Ocultar + Biometria integrada */}
              <div className="flex items-center gap-2">
                <div className="relative flex flex-1 items-center">
                  <Lock
                    className="pointer-events-none absolute left-3 h-[18px] w-[18px] text-[#005139]"
                    aria-hidden="true"
                  />
                  <input
                    ref={inputRef}
                    id="lock-pin-input"
                    type={showPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    autoComplete="current-password"
                    disabled={isDisabled}
                    value={pin}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, '').slice(0, 6);
                      setPin(digits);
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                    placeholder="••••••"
                    aria-describedby="lock-pin-description lock-pin-feedback"
                    aria-invalid={Boolean(errorMsg)}
                    aria-errormessage={errorMsg ? 'lock-pin-feedback' : undefined}
                    className="min-h-[48px] w-full rounded-[16px] border border-[#DCE5DF] bg-[#F7FAF8]/90 pl-10 pr-10 font-mono text-lg font-medium tracking-[0.22em] text-[#083D2D] placeholder:text-[#6E7F78] transition-colors duration-150 focus:border-[#005139] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005139]/20 disabled:opacity-50"
                  />
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => setShowPin((prev) => !prev)}
                    aria-label={showPin ? 'Ocultar senha' : 'Mostrar senha'}
                    className="absolute right-2 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5C55] transition-colors hover:text-[#083D2D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139]"
                  >
                    {showPin ? (
                      <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                    ) : (
                      <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {canUseBiometric && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleBiometric()}
                    aria-label="Acessar com biometria"
                    title="Acessar com biometria"
                    className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] border border-[#DCE5DF] bg-[#F7FAF8]/90 text-[#005139] transition-all duration-150 hover:border-[#C8A45D]/80 hover:bg-[#EFF4F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139] focus-visible:ring-offset-2 active:scale-95 disabled:opacity-50"
                  >
                    <Fingerprint className="h-[22px] w-[22px]" aria-hidden="true" />
                  </button>
                )}
              </div>

              <p
                id="lock-pin-description"
                className="text-[11px] text-[#4A5C55]"
              >
                Digite os 6 dígitos da senha.
              </p>
              <p
                className="sr-only"
                aria-live="polite"
                aria-atomic="true"
              >
                {pin.length} de 6 dígitos informados.
              </p>

              {/* Feedback de erro, bloqueio ou status */}
              <p
                id="lock-pin-feedback"
                role={errorMsg ? 'alert' : 'status'}
                aria-live={errorMsg ? 'assertive' : 'polite'}
                aria-atomic="true"
                className={`text-xs font-medium ${
                  errorMsg
                    ? 'text-[#BA1A1A]'
                    : lockoutSeconds > 0
                        ? 'text-[#9B6510]'
                      : 'text-[#4A5C55]'
                }`}
              >
                {errorMsg ??
                  (lockoutSeconds > 0 ? (
                    <>
                      Acesso temporariamente bloqueado.
                      <span aria-hidden="true">
                        {' '}
                        Aguarde {lockoutSeconds}s para tentar novamente.
                      </span>
                    </>
                  ) : (
                    statusMsg ?? ''
                  ))}
              </p>

              {/* Opção Lembrar de mim (memoriza apenas o perfil selecionado, preservando a autenticação) */}
              <label className="flex min-h-[36px] cursor-pointer items-center gap-2 text-xs font-medium text-[#4A5C55]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  disabled={isDisabled}
                  className="h-4 w-4 rounded border-[#DCE5DF] accent-[#005139]"
                />
                <span>Lembrar de mim neste dispositivo</span>
              </label>

              {/* Botão primário */}
              <button
                type="submit"
                disabled={isDisabled}
                className={`w-full ${ONBOARDING_BTN_PRIMARY_CLASS}`}
              >
                <span>
                  {submitting ? 'Verificando...' : 'Acessar meu prontuário'}
                </span>
                <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
              </button>

              {/* Ação secundária: Recuperação segura de acesso */}
              <button
                type="button"
                disabled={submitting}
                onClick={() => setRecoveryOpen(true)}
                className={`w-full ${ONBOARDING_BTN_GLASS_CLASS}`}
              >
                <KeyRound className="h-3.5 w-3.5 text-[#0E6B4E]" aria-hidden="true" />
                <span>Esqueci minha senha / Recuperar acesso</span>
              </button>
            </form>
          </OnboardingGlassCard>
        </main>
      </OnboardingCanvas>

      {recoveryOpen && (
        <Suspense fallback={null}>
          <AccessRecoveryModal
            open={recoveryOpen}
            onClose={() => setRecoveryOpen(false)}
          />
        </Suspense>
      )}
    </div>,
    document.body
  );
}
