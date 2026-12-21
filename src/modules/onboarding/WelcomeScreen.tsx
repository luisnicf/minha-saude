import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  HeartPulse,
  ShieldCheck,
  Smartphone,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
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
    <div className="ms-app-canvas flex min-h-screen flex-col items-center justify-center px-5 pt-[calc(2rem+env(safe-area-inset-top))] pb-[calc(2rem+env(safe-area-inset-bottom))] text-on-background">
      <div className="w-full max-w-md space-y-6">
        {/* Identidade visual Soft Wellness */}
        <header className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-tint-sage text-primary shadow-soft">
            <HeartPulse className="h-8 w-8" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
              Minha Saúde • Prontuário Pessoal
            </p>
            <h1 className="font-display text-2xl text-on-surface">
              {isLegacyMigration
                ? 'Seus dados estão seguros aqui'
                : 'Bem-vindo ao seu prontuário pessoal'}
            </h1>
            <p className="text-sm text-on-surface-variant">
              {isLegacyMigration
                ? 'Encontramos registros já salvos neste dispositivo. Vamos concluir a identificação do seu prontuário e a proteção por PIN sem perder nenhum dado.'
                : 'Organize identificação clínica, alergias, medicamentos, consultas e exames em um prontuário privado, 100% offline e protegido no seu aparelho.'}
            </p>
          </div>
        </header>

        {isLegacyMigration && (
          <div className="rounded-2xl bg-tint-sage/70 p-4 text-xs text-on-surface shadow-soft">
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-semibold">
                  Migração segura preservando 100% do seu histórico
                </p>
                <p className="text-on-surface-variant">
                  Seus medicamentos, exames, consultas, anexos, observações e
                  perfis ({state.profiles.length}) foram mantidos com os mesmos
                  identificadores.
                </p>
              </div>
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl bg-tint-coral px-4 py-3 text-xs font-medium text-coral"
          >
            {errorMsg}
          </div>
        )}

        {/* Ações principais */}
        <section className="space-y-3" aria-label="Opções de início">
          <button
            type="button"
            onClick={onStartNewRecord}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl bg-primary px-5 py-3.5 text-left text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
          >
            <span className="flex items-center gap-3">
              <UserPlus className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                <span className="block text-sm font-semibold">
                  {isLegacyMigration
                    ? 'Configurar meu prontuário agora'
                    : 'Criar meu prontuário'}
                </span>
                <span className="block text-[11px] opacity-85">
                  {isLegacyMigration
                    ? 'Identificação, dados clínicos opcionais e PIN de 6 dígitos'
                    : 'Cadastro guiado em 3 etapas rápidas'}
                </span>
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenRestoreBackup}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-surface-container-low px-5 py-3.5 text-left text-on-surface shadow-soft transition-colors hover:bg-surface-container"
          >
            <span className="flex items-center gap-3">
              <Upload
                className="h-5 w-5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Restaurar backup
                </span>
                <span className="block text-[11px] text-on-surface-variant">
                  Importar arquivo JSON ou criptografado (AES-GCM)
                </span>
              </span>
            </span>
            <ArrowRight
              className="h-4 w-4 shrink-0 text-on-surface-variant"
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            disabled={checkingLocal}
            onClick={() => void handleCheckExistingOnDevice()}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl bg-surface-container-low px-5 py-3.5 text-left text-on-surface shadow-soft transition-colors hover:bg-surface-container disabled:opacity-60"
          >
            <span className="flex items-center gap-3">
              <UserCheck
                className="h-5 w-5 shrink-0 text-secondary"
                aria-hidden="true"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Já tenho um cadastro neste dispositivo
                </span>
                <span className="block text-[11px] text-on-surface-variant">
                  Verificar prontuários salvos localmente neste aparelho
                </span>
              </span>
            </span>
            <Smartphone
              className="h-4 w-4 shrink-0 text-on-surface-variant"
              aria-hidden="true"
            />
          </button>
        </section>

        {/* Resultado da verificação de cadastros locais */}
        {localProfiles !== null && (
          <section
            aria-label="Cadastros encontrados neste dispositivo"
            className="space-y-3 rounded-2xl bg-surface-container-low p-4 shadow-soft"
          >
            {meaningfulLocalProfiles.length > 0 ? (
              <>
                <div className="space-y-0.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-primary">
                    Cadastros encontrados localmente
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    Selecione um prontuário abaixo para continuar sua
                    configuração sem perder nenhum registro.
                  </p>
                </div>

                <ul className="space-y-2">
                  {meaningfulLocalProfiles.map((item) => (
                    <li key={item.profile.id}>
                      <button
                        type="button"
                        disabled={selectingId !== null}
                        onClick={() => void handleSelectProfile(item.profile.id)}
                        className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-xl bg-background px-3.5 py-2.5 text-left shadow-soft hover:bg-surface-container"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-on-surface">
                            {item.displayName}
                          </p>
                          <p className="text-[11px] text-on-surface-variant">
                            {item.profile.relationship_label ?? 'Titular'} •{' '}
                            {item.recordsCount} registro(s) local(is)
                          </p>
                        </div>
                        <span className="shrink-0 text-xs font-semibold text-primary">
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
              <div className="space-y-2.5 text-xs">
                <p className="font-semibold text-on-surface">
                  Nenhum prontuário anterior foi encontrado neste dispositivo.
                </p>
                <p className="text-on-surface-variant">
                  O Minha Saúde funciona 100% offline e não armazena contas ou
                  prontuários em servidores na nuvem. Se você usava o aplicativo
                  em outro aparelho ou reinstalou o app, use{' '}
                  <strong>Restaurar backup</strong> com o seu arquivo salvo, ou
                  inicie um novo prontuário agora.
                </p>
              </div>
            )}
          </section>
        )}

        {/* Rodapé de privacidade */}
        <footer className="flex items-center justify-center gap-2 text-center text-[11px] text-on-surface-variant">
          <ShieldCheck
            className="h-3.5 w-3.5 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span>
            Dados 100% locais e offline • Protegido por PIN de 6 dígitos
          </span>
        </footer>
      </div>
    </div>
  );
}
