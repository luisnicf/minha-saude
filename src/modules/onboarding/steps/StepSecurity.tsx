import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Fingerprint,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAppLock } from '../../../core/security/appLockProvider';
import { isValidSixDigitPin } from '../../../core/security/appLockService';
import type { Profile } from '../../profile/types';
import {
  ONBOARDING_BTN_GLASS_CLASS,
  ONBOARDING_BTN_PRIMARY_CLASS,
  OnboardingGlassCard,
} from '../components/OnboardingShell';
import { onboardingService } from '../onboardingService';

interface Props {
  profile: Profile;
  clinicalSavedPartially: boolean;
  pinOnlyMode?: boolean;
  onBack?: () => void;
  onCompleted: () => Promise<void>;
}

export function StepSecurity({
  profile,
  clinicalSavedPartially,
  pinOnlyMode = false,
  onBack,
  onCompleted,
}: Props) {
  const {
    settings,
    biometricAvailable,
    biometricUnavailableReason,
    configurePin,
    toggleBiometric,
  } = useAppLock();

  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [togglingBio, setTogglingBio] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  async function handleSaveMandatoryPin(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!isValidSixDigitPin(pin)) {
      setErrorMsg('Informe exatamente 6 dígitos numéricos para a senha.');
      return;
    }
    if (pin !== confirmPin) {
      setErrorMsg('As duas senhas não coincidem. Verifique e tente novamente.');
      return;
    }

    setSavingPin(true);
    try {
      await configurePin(pin);
      setPin('');
      setConfirmPin('');
      setInfoMsg(
        'Senha configurada com sucesso. Você já pode concluir o cadastro.'
      );
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a senha de segurança.'
      );
    } finally {
      setSavingPin(false);
    }
  }

  async function handleToggleBiometric() {
    setErrorMsg(null);
    setTogglingBio(true);
    try {
      await toggleBiometric(!settings.biometricEnabled);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível alterar a configuração de biometria.'
      );
    } finally {
      setTogglingBio(false);
    }
  }

  async function handleFinishOnboarding() {
    setErrorMsg(null);
    if (!settings.hasPin) {
      setErrorMsg(
        'Salve sua senha de 6 dígitos obrigatória antes de concluir o cadastro.'
      );
      return;
    }

    setFinishing(true);
    try {
      await onboardingService.completeOnboardingWithMandatoryPin(profile.id, {
        clinicalSavedPartially,
      });
      await onCompleted();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível concluir a configuração de segurança.'
      );
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* Título da etapa */}
      <section className="flex items-center gap-3">
        <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8A45D]/45 bg-[#F7FAF8]/90 text-[#0E6B4E]">
          <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
        </div>
        <h1 className="font-display text-xl leading-snug font-semibold tracking-tight text-[#083D2D]">
          {pinOnlyMode
            ? 'Proteja seu prontuário com senha'
            : 'Etapa 3: Segurança do prontuário'}
        </h1>
      </section>

      {/* Cartão informativo Modern Glass esverdeado */}
      <OnboardingGlassCard tinted className="flex flex-col gap-1.5 p-4">
        <div className="flex items-center gap-2">
          <Info
            className="h-[18px] w-[18px] shrink-0 text-[#0E6B4E]"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-[#083D2D]">
            Como seus dados são protegidos
          </h2>
        </div>
        <p className="text-sm leading-relaxed text-[#4A5C55]">
          100% offline e local. Protegidos com senha e recuperáveis via backup.
        </p>
        <p className="text-[11px] leading-relaxed text-[#6E7F78]">
          A senha é protegida com hash PBKDF2-SHA256 e bloqueio progressivo contra
          tentativas incorretas, sem armazenamento em nuvem.
        </p>
      </OnboardingGlassCard>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[16px] border border-[#BA1A1A]/20 bg-[#FFDAD6]/80 px-4 py-2.5 text-xs font-medium text-[#93000A]"
        >
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div
          role="status"
          className="rounded-[16px] border border-[#147A53]/25 bg-[#EFF4F1] px-4 py-2.5 text-xs font-medium text-[#083D2D]"
        >
          {infoMsg}
        </div>
      )}

      {/* Cartão de criação do PIN ou confirmação + biometria */}
      {!settings.hasPin ? (
        <OnboardingGlassCard className="p-4">
          <form
            onSubmit={(e) => void handleSaveMandatoryPin(e)}
            className="flex flex-col gap-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock
                  className="h-[18px] w-[18px] shrink-0 text-[#0E6B4E]"
                  aria-hidden="true"
                />
                <h2 className="text-sm font-semibold text-[#083D2D]">
                  Crie sua senha de 6 dígitos
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowPins((prev) => !prev)}
                aria-label={showPins ? 'Ocultar senhas' : 'Mostrar senhas'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#4A5C55] transition-colors hover:bg-[#F7FAF8] hover:text-[#083D2D]"
              >
                {showPins ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#083D2D]">
                  Senha *
                </span>
                <input
                  type={showPins ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="new-password"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setErrorMsg(null);
                  }}
                  placeholder="••••••"
                  className="min-h-[48px] w-full rounded-[16px] border border-[#DCE5DF] bg-[#F7FAF8]/85 px-3 text-center font-mono text-lg font-medium tracking-[0.25em] text-[#083D2D] placeholder:text-[#6E7F78] transition-colors duration-150 focus:border-[#005139] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005139]/20"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-[#083D2D]">
                  Confirmar senha *
                </span>
                <input
                  type={showPins ? 'text' : 'password'}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="new-password"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => {
                    setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6));
                    setErrorMsg(null);
                  }}
                  placeholder="••••••"
                  className="min-h-[48px] w-full rounded-[16px] border border-[#DCE5DF] bg-[#F7FAF8]/85 px-3 text-center font-mono text-lg font-medium tracking-[0.25em] text-[#083D2D] placeholder:text-[#6E7F78] transition-colors duration-150 focus:border-[#005139] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#005139]/20"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={savingPin}
              className={`w-full ${ONBOARDING_BTN_PRIMARY_CLASS}`}
            >
              <span>{savingPin ? 'Salvando...' : 'Salvar'}</span>
            </button>
          </form>
        </OnboardingGlassCard>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Confirmação do PIN configurado */}
          <OnboardingGlassCard className="flex items-center gap-3 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#EFF4F1] text-[#147A53]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#083D2D]">
                PIN de 6 dígitos salvo
              </p>
              <p className="text-xs text-[#4A5C55]">
                Seu prontuário está protegido e pronto para concluir.
              </p>
            </div>
          </OnboardingGlassCard>

          {/* Biometria OPCIONAL (oferecida após o PIN) */}
          <OnboardingGlassCard className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8A45D]/40 bg-[#F5EFE2]/70 text-[#0E6B4E]">
                  <Fingerprint className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-[#083D2D]">
                    Desbloqueio por biometria (opcional)
                  </h3>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#4A5C55]">
                    {biometricAvailable
                      ? 'Use digital ou reconhecimento facial para agilizar a abertura. O PIN continuará sempre disponível.'
                      : (biometricUnavailableReason ??
                        'Biometria nativa indisponível neste ambiente. O acesso será feito com seu PIN de 6 dígitos.')}
                  </p>
                </div>
              </div>

              {biometricAvailable && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.biometricEnabled}
                  aria-label="Ativar ou desativar biometria"
                  disabled={togglingBio}
                  onClick={() => void handleToggleBiometric()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150 ${
                    settings.biometricEnabled
                      ? 'bg-[#005139]'
                      : 'bg-[#DCE5DF]'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                      settings.biometricEnabled
                        ? 'translate-x-6'
                        : 'translate-x-1'
                    }`}
                  />
                </button>
              )}
            </div>
          </OnboardingGlassCard>
        </div>
      )}

      {/* Ações da etapa */}
      <div className="flex items-center gap-2.5 pt-1">
        {!pinOnlyMode && onBack && (
          <button
            type="button"
            disabled={finishing || savingPin}
            onClick={onBack}
            className={`shrink-0 min-h-[48px] ${ONBOARDING_BTN_GLASS_CLASS}`}
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar</span>
          </button>
        )}

        <button
          type="button"
          disabled={!settings.hasPin || finishing || savingPin}
          onClick={() => void handleFinishOnboarding()}
          className={`flex-1 ${ONBOARDING_BTN_PRIMARY_CLASS}`}
        >
          <ShieldCheck className="h-[18px] w-[18px]" aria-hidden="true" />
          <span>{finishing ? 'Concluindo...' : 'Concluir'}</span>
        </button>
      </div>
    </div>
  );
}
