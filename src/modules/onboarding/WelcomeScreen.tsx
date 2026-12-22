import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCheck,
} from 'lucide-react';
import {
  AuthorialEcgPulse,
  BrandWordmark,
  ONBOARDING_BTN_GLASS_CLASS,
  ONBOARDING_BTN_PRIMARY_CLASS,
  OnboardingCanvas,
  OnboardingGlassCard,
} from './components/OnboardingShell';
import { onboardingService } from './onboardingService';
import type { DeviceOnboardingState, LocalProfileSummary } from './types';

interface Props {
  state: DeviceOnboardingState;
  onStartNewRecord: () => void;
  onOpenRestoreBackup: () => void;
  onSelectLocalProfile: (profileId: string) => Promise<void>;
}

export function WelcomeScreen({
  state,
  onStartNewRecord,
  onOpenRestoreBackup,
  onSelectLocalProfile,
}: Props) {
  const [checkingLocal, setCheckingLocal] = useState(false);
  const [localProfiles, setLocalProfiles] = useState<
    LocalProfileSummary[] | null
  >(null);
  const [selectingId, setSelectingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isLegacyMigration = state.mode === 'legacy_migration';

  async function handleCheckExistingOnDevice() {
    setCheckingLocal(true);
    setErrorMsg(null);
    try {
      const summaries = await onboardingService.inspectLocalProfiles();
      setLocalProfiles(summaries);
    } catch {
      setErrorMsg(
        'Não foi possível verificar os cadastros salvos neste dispositivo.'
      );
    } finally {
      setCheckingLocal(false);
    }
  }

  async function handleSelectProfile(profileId: string) {
    setSelectingId(profileId);
    setErrorMsg(null);
    try {
      await onSelectLocalProfile(profileId);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível selecionar o cadastro.'
      );
    } finally {
      setSelectingId(null);
    }
  }

  const meaningfulLocalProfiles = (localProfiles ?? []).filter(
    (item) =>
      item.hasClinicalIdentification ||
      item.recordsCount > 0 ||
      item.profile.name.trim() !== 'Meu perfil'
  );

  return (
    <OnboardingCanvas centered>
      {/* Marca tipográfica minimalista com linha champagne */}
      <header className="mb-6 flex w-full flex-col items-center">
        <BrandWordmark variant="hero" />
      </header>

      <main className="flex w-full flex-col items-center gap-5">
        {/* Apresentação editorial + Pulso ECG minimalista */}
        <section className="flex w-full max-w-[320px] flex-col items-center gap-2 text-center">
          <h1 className="font-display text-[28px] leading-[34px] font-semibold tracking-tight text-[#083D2D] text-balance">
            {isLegacyMigration
              ? 'Seus dados estão seguros aqui.'
              : 'Seu cuidado começa por aqui.'}
          </h1>
          <p className="text-[15px] leading-relaxed text-[#4A5C55]">
            {isLegacyMigration
              ? 'Encontramos seus registros neste aparelho. Conclua a identificação e a senha sem perder nenhum dado.'
              : 'Seu prontuário pessoal, seus exames e sua evolução reunidos em um só lugar.'}
          </p>
          <AuthorialEcgPulse />
        </section>

        {isLegacyMigration && (
          <OnboardingGlassCard tinted className="p-3.5 text-xs">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#0E6B4E]"
                aria-hidden="true"
              />
              <p className="leading-relaxed text-[#4A5C55]">
                <strong className="text-[#083D2D]">Migração segura:</strong>{' '}
                seus {state.profiles.length} perfil(is), medicamentos, exames e
                consultas foram preservados integralmente.
              </p>
            </div>
          </OnboardingGlassCard>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="w-full rounded-[16px] border border-[#BA1A1A]/20 bg-[#FFDAD6]/75 px-4 py-3 text-xs font-medium text-[#93000A]"
          >
            {errorMsg}
          </div>
        )}

        {/* Cartão Modern Glass de Início */}
        <OnboardingGlassCard ariaLabel="Opções de início" className="p-4">
          <div className="flex flex-col gap-3">
            <div className="space-y-0.5">
              <h2 className="text-sm font-semibold text-[#083D2D]">
                {isLegacyMigration
                  ? 'Configurar meu prontuário'
                  : 'Comece seu prontuário pessoal'}
              </h2>
              <p className="text-xs text-[#4A5C55]">
                Escolha como deseja iniciar
              </p>
            </div>

            <button
              type="button"
              onClick={onStartNewRecord}
              className={`w-full ${ONBOARDING_BTN_PRIMARY_CLASS}`}
            >
              <span>
                {isLegacyMigration
                  ? 'Configurar em 3 etapas'
                  : 'Criar meu prontuário'}
              </span>
              <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onOpenRestoreBackup}
              className={`w-full ${ONBOARDING_BTN_GLASS_CLASS}`}
            >
              <Upload
                className="h-4 w-4 text-[#005139]"
                aria-hidden="true"
              />
              <span>Restaurar backup</span>
            </button>

            <button
              type="button"
              disabled={checkingLocal}
              onClick={() => void handleCheckExistingOnDevice()}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-[#4A5C55] transition-colors hover:bg-[#F7FAF8] hover:text-[#083D2D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139] disabled:opacity-50"
            >
              {checkingLocal ? (
                <Smartphone className="h-3.5 w-3.5 animate-pulse text-[#0E6B4E]" aria-hidden="true" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 text-[#0E6B4E]" aria-hidden="true" />
              )}
              <span>
                {checkingLocal
                  ? 'Verificando dispositivo...'
                  : 'Já tenho um cadastro neste dispositivo'}
              </span>
            </button>
          </div>
        </OnboardingGlassCard>

        {/* Resultado da verificação de cadastros locais */}
        {localProfiles !== null && (
          <OnboardingGlassCard
            tinted
            ariaLabel="Cadastros encontrados neste dispositivo"
            className="space-y-3 p-4"
          >
            {meaningfulLocalProfiles.length > 0 ? (
              <>
                <div className="space-y-0.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#005139]">
                    Cadastros encontrados localmente
                  </h2>
                  <p className="text-xs text-[#4A5C55]">
                    Selecione um prontuário para continuar sem perder dados.
                  </p>
                </div>

                <ul className="space-y-2">
                  {meaningfulLocalProfiles.map((item) => (
                    <li key={item.profile.id}>
                      <button
                        type="button"
                        disabled={selectingId !== null}
                        onClick={() => void handleSelectProfile(item.profile.id)}
                        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[16px] border border-[#DCE5DF] bg-white/90 px-3.5 py-2.5 text-left transition-colors hover:bg-[#F7FAF8]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#083D2D]">
                            {item.displayName}
                          </p>
                          <p className="text-[11px] text-[#4A5C55]">
                            {item.profile.relationship_label ?? 'Titular'} •{' '}
                            {item.recordsCount} registro(s) local(is)
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-[#005139]">
                          {selectingId === item.profile.id
                            ? 'Abrindo...'
                            : 'Continuar'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="space-y-1.5 text-xs">
                <p className="font-semibold text-[#083D2D]">
                  Nenhum prontuário anterior encontrado neste dispositivo.
                </p>
                <p className="leading-relaxed text-[#4A5C55]">
                  O Minha Saúde é 100% offline. Se usava em outro aparelho,
                  toque em <strong>Restaurar backup</strong> ou crie um novo
                  prontuário acima.
                </p>
              </div>
            )}
          </OnboardingGlassCard>
        )}

        {/* Rodapé discreto de privacidade */}
        <footer className="flex items-center justify-center gap-1.5 pt-1 text-center text-[11px] text-[#4A5C55]">
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0 text-[#0E6B4E]"
            aria-hidden="true"
          />
          <span>100% offline e local • Protegido por senha de 6 dígitos</span>
        </footer>
      </main>
    </OnboardingCanvas>
  );
}
