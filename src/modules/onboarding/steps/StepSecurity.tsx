import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Fingerprint,
  Info,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useAppLock } from '../../../core/security/appLockProvider';
import { isValidSixDigitPin } from '../../../core/security/appLockService';
import type { Profile } from '../../profile/types';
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
      setErrorMsg('Digite um PIN com exatamente 6 dígitos numéricos.');
      return;
    }
    if (pin !== confirmPin) {
      setErrorMsg('A confirmação do PIN não coincide.');
      return;
    }

    setSavingPin(true);
    try {
      await configurePin(pin);
      setPin('');
      setConfirmPin('');
      setInfoMsg(
        'PIN de 6 dígitos configurado com sucesso. Agora você pode ativar a biometria (opcional) ou abrir seu prontuário.'
      );
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o PIN de segurança.'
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
        'Defina e salve seu PIN de 6 dígitos obrigatório antes de acessar o prontuário.'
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
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-sage text-primary">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg text-on-surface">
            {pinOnlyMode
              ? 'Proteja seu prontuário com PIN obrigatório'
              : 'Etapa 3: Segurança do prontuário'}
          </h2>
          <p className="text-xs text-on-surface-variant">
            {pinOnlyMode
              ? 'Seus dados clínicos já estão salvos. Defina um PIN de 6 dígitos para proteger o acesso nas próximas aberturas.'
              : 'O PIN de 6 dígitos é obrigatório para concluir o cadastro e proteger o acesso ao seu prontuário.'}
          </p>
        </div>
      </div>

      {/* Explicação transparente sobre proteção dos dados */}
      <div className="space-y-2 rounded-2xl bg-tint-sage/60 p-4 text-xs text-on-surface shadow-soft">
        <div className="flex items-center gap-2 font-semibold text-primary">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Como seus dados são protegidos</span>
        </div>
        <ul className="list-disc space-y-1 pl-4 text-on-surface-variant">
          <li>
            <strong>100% offline e local:</strong> seus dados ficam apenas neste
            dispositivo, sem conta em nuvem ou envio a servidores externos.
          </li>
          <li>
            <strong>PIN com proteção PBKDF2-SHA256:</strong> o PIN nunca é salvo
            em texto claro e conta com bloqueio progressivo contra tentativas
            incorretas.
          </li>
          <li>
            <strong>Recuperação segura:</strong> em caso de esquecimento do PIN,
            ele não pode ser redefinido sem apagar os dados bloqueados ou
            restaurar um backup verificado (exigindo a senha AES-GCM quando o
            backup for criptografado).
          </li>
        </ul>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral px-3.5 py-2.5 text-xs font-medium text-coral"
        >
          {errorMsg}
        </div>
      )}

      {infoMsg && (
        <div
          role="status"
          className="rounded-xl bg-tint-sage px-3.5 py-2.5 text-xs font-medium text-primary"
        >
          {infoMsg}
        </div>
      )}

      {/* Sub-etapa 1: Configurar PIN de 6 dígitos obrigatório */}
      {!settings.hasPin ? (
        <form
          onSubmit={(e) => void handleSaveMandatoryPin(e)}
          className="space-y-3.5 rounded-2xl bg-surface-container-low p-4 shadow-soft"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Crie seu PIN obrigatório de 6 dígitos</span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-on-surface">
                PIN (6 números) *
              </span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={pin}
                onChange={(e) =>
                  setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="••••••"
                className="w-full rounded-xl bg-background px-3.5 py-2.5 text-center font-mono text-base tracking-[0.35em] text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-on-surface">
                Confirmar PIN *
              </span>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={confirmPin}
                onChange={(e) =>
                  setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                }
                placeholder="••••••"
                className="w-full rounded-xl bg-background px-3.5 py-2.5 text-center font-mono text-base tracking-[0.35em] text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={savingPin || pin.length !== 6 || confirmPin.length !== 6}
            className="min-h-[46px] w-full rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
          >
            {savingPin ? 'Salvando PIN...' : 'Salvar PIN de 6 dígitos'}
          </button>
        </form>
      ) : (
        <div className="space-y-4">
          {/* Confirmação de PIN ativo */}
          <div className="flex items-center gap-3 rounded-2xl bg-surface-container-low p-4 shadow-soft">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-tint-sage text-primary">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-on-surface">
                PIN de 6 dígitos configurado
              </p>
              <p className="text-xs text-on-surface-variant">
                Seu prontuário pedirá este PIN nas próximas aberturas e sempre o
                manterá como alternativa à biometria.
              </p>
            </div>
          </div>

          {/* Biometria OPCIONAL (oferecida após o PIN) */}
          <div className="space-y-3 rounded-2xl bg-surface-container-low p-4 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-tint-lavender text-secondary">
                  <Fingerprint className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-sm font-semibold text-on-surface">
                    Desbloqueio por biometria (opcional)
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {biometricAvailable
                      ? 'Use sua digital ou reconhecimento facial para agilizar a abertura. O PIN de 6 dígitos continuará sempre disponível.'
                      : (biometricUnavailableReason ??
                        'Biometria nativa indisponível neste dispositivo. Você acessará com seu PIN de 6 dígitos.')}
                  </p>
                </div>
              </div>

              {biometricAvailable && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.biometricEnabled}
                  disabled={togglingBio}
                  onClick={() => void handleToggleBiometric()}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
                    settings.biometricEnabled
                      ? 'bg-primary'
                      : 'bg-surface-container-highest'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-background shadow-soft transition-transform ${
                      settings.biometricEnabled
                        ? 'translate-x-6'
                        : 'translate-x-1'
                    }`}
                  />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-2 pt-1">
        {!pinOnlyMode && onBack && (
          <button
            type="button"
            disabled={finishing || savingPin}
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar</span>
          </button>
        )}

        <button
          type="button"
          disabled={!settings.hasPin || finishing || savingPin}
          onClick={() => void handleFinishOnboarding()}
          className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          <span>
            {finishing
              ? 'Abrindo prontuário...'
              : 'Concluir e acessar meu prontuário'}
          </span>
        </button>
      </div>
    </div>
  );
}
