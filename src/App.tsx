import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter,
  HashRouter,
  Navigate,
  Route,
  Routes,
} from 'react-router-dom';
import {
  db,
  WebStorageError,
  type WebStorageErrorCode,
} from './core/database/connection';
import {
  normalizeRouterBase,
  shouldUseHashRouter,
} from './core/pwa/routerConfig';
import { rescheduleAllNotifications } from './core/notifications/notificationSync';
import { AppLockProvider, useAppLock } from './core/security/appLockProvider';
import { resolveSecurityGate } from './core/security/securityGate';
import { flushPendingAttachmentDeletions } from './core/storage/attachmentCleanupQueue';
import { nativeFileService } from './core/storage/nativeFileService';
import { AppShell } from './shared/components/AppShell';
import { AppLockOverlay } from './shared/components/AppLockOverlay';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { ServiceWorkerUpdateNotice } from './shared/components/ServiceWorkerUpdateNotice';
import { ThemeProvider } from './shared/theme/ThemeProvider';
import { OnboardingGate } from './modules/onboarding/OnboardingGate';
import { ProfileProvider } from './modules/profile/ProfileProvider';

const DashboardPage = lazy(() =>
  import('./modules/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  }))
);
const MinhaSaudePage = lazy(() =>
  import('./modules/health/MinhaSaudePage').then((m) => ({
    default: m.MinhaSaudePage,
  }))
);
const SpecializedModuleView = lazy(() =>
  import('./modules/specialized/SpecializedModuleViews').then((m) => ({
    default: m.SpecializedModuleView,
  }))
);
const EvolucaoPage = lazy(() =>
  import('./modules/evolution/EvolucaoPage').then((m) => ({
    default: m.EvolucaoPage,
  }))
);
const PerfilPage = lazy(() =>
  import('./modules/profile/PerfilPage').then((m) => ({
    default: m.PerfilPage,
  }))
);
const AppointmentsPage = lazy(() =>
  import('./modules/appointments/AppointmentsPage').then((m) => ({
    default: m.AppointmentsPage,
  }))
);
const AppointmentFormPage = lazy(() =>
  import('./modules/appointments/AppointmentFormPage').then((m) => ({
    default: m.AppointmentFormPage,
  }))
);
const ProvidersLocationsPage = lazy(() =>
  import('./modules/appointments/ProvidersLocationsPage').then((m) => ({
    default: m.ProvidersLocationsPage,
  }))
);
const MoodPage = lazy(() =>
  import('./modules/mood/MoodPage').then((m) => ({ default: m.MoodPage }))
);
const MoodFormPage = lazy(() =>
  import('./modules/mood/MoodFormPage').then((m) => ({
    default: m.MoodFormPage,
  }))
);
const SleepPage = lazy(() =>
  import('./modules/sleep/SleepPage').then((m) => ({ default: m.SleepPage }))
);
const SleepFormPage = lazy(() =>
  import('./modules/sleep/SleepFormPage').then((m) => ({
    default: m.SleepFormPage,
  }))
);
const JournalPage = lazy(() =>
  import('./modules/journal/JournalPage').then((m) => ({
    default: m.JournalPage,
  }))
);
const JournalFormPage = lazy(() =>
  import('./modules/journal/JournalFormPage').then((m) => ({
    default: m.JournalFormPage,
  }))
);
const MedicationsPage = lazy(() =>
  import('./modules/medications/MedicationsPage').then((m) => ({
    default: m.MedicationsPage,
  }))
);
const MedicationFormPage = lazy(() =>
  import('./modules/medications/MedicationFormPage').then((m) => ({
    default: m.MedicationFormPage,
  }))
);
const PhysicalPage = lazy(() =>
  import('./modules/physical/PhysicalPage').then((m) => ({
    default: m.PhysicalPage,
  }))
);
const PhysicalFormPage = lazy(() =>
  import('./modules/physical/PhysicalFormPage').then((m) => ({
    default: m.PhysicalFormPage,
  }))
);
const ExamsPage = lazy(() =>
  import('./modules/exams/ExamsPage').then((m) => ({ default: m.ExamsPage }))
);
const ExamFormPage = lazy(() =>
  import('./modules/exams/ExamFormPage').then((m) => ({
    default: m.ExamFormPage,
  }))
);
const TimelinePage = lazy(() =>
  import('./modules/timeline/TimelinePage').then((m) => ({
    default: m.TimelinePage,
  }))
);
const SettingsPage = lazy(() =>
  import('./modules/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage,
  }))
);
const ConsultationSummaryPage = lazy(() =>
  import('./modules/settings/ConsultationSummaryPage').then((m) => ({
    default: m.ConsultationSummaryPage,
  }))
);
const ClinicalRecordPage = lazy(() =>
  import('./modules/clinical/ClinicalRecordPage').then((m) => ({
    default: m.ClinicalRecordPage,
  }))
);

function RouteLoadingFallback() {
  return (
    <div className="space-y-3 px-5 pt-6 pb-24" aria-busy="true">
      <div className="h-24 animate-pulse rounded-xl bg-surface-container-low" />
      <div className="h-32 animate-pulse rounded-xl bg-surface-container-low" />
    </div>
  );
}

function AppLockGate({
  routerBase,
  useHashRouter,
}: {
  routerBase: string | undefined;
  useHashRouter: boolean;
}) {
  const {
    initializing,
    isLocked,
    settings,
    securityLoadError,
    retrySecurityLoad,
    loading,
  } = useAppLock();

  // Portão fail-closed: nenhum conteúdo clínico é montado antes da confirmação
  // válida do estado de segurança e da autenticação.
  const gate = resolveSecurityGate({
    initializing,
    loadError: securityLoadError !== null,
    isLocked,
    hasPin: settings.hasPin,
  });

  if (gate === 'error') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div
          role="alert"
          className="w-full max-w-sm space-y-3 rounded-xl bg-surface-container-low px-5 py-5 text-center shadow-soft"
        >
          <p className="text-sm font-semibold text-on-surface">
            Não foi possível verificar a segurança do aplicativo.
          </p>
          <p className="text-xs text-on-surface-variant">
            Por proteção, seus dados permanecem bloqueados. Seus registros não
            foram alterados. Tente novamente.
          </p>
          <button
            type="button"
            disabled={loading}
            onClick={() => void retrySecurityLoad()}
            className="min-h-[44px] w-full rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            {loading ? 'Verificando...' : 'Tentar novamente'}
          </button>
        </div>
      </div>
    );
  }

  if (gate === 'initializing') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
          Verificando segurança local...
        </div>
      </div>
    );
  }

  if (gate === 'locked') {
    return <AppLockOverlay />;
  }

  const routesTree = (
    <Suspense fallback={<RouteLoadingFallback />}>
      <Routes>
            <Route path="/" element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="minha-saude" element={<MinhaSaudePage />} />
              <Route
                path="minha-saude/saude-mulher"
                element={<SpecializedModuleView moduleSlug="saude-mulher" />}
              />
              <Route
                path="minha-saude/saude-homem"
                element={<SpecializedModuleView moduleSlug="saude-homem" />}
              />
              <Route
                path="minha-saude/saude-infantil"
                element={<SpecializedModuleView moduleSlug="saude-infantil" />}
              />
              <Route
                path="minha-saude/saude-idoso"
                element={<SpecializedModuleView moduleSlug="saude-idoso" />}
              />
              <Route
                path="minha-saude/saude-feminina-masculina"
                element={
                  <SpecializedModuleView moduleSlug="saude-feminina-masculina" />
                }
              />
              <Route path="evolucao" element={<EvolucaoPage />} />
              <Route path="perfil" element={<PerfilPage />} />

              <Route path="agenda" element={<AppointmentsPage />} />
              <Route path="agenda/novo" element={<AppointmentFormPage />} />
              <Route
                path="agenda/:id/editar"
                element={<AppointmentFormPage />}
              />
              <Route path="cadastros" element={<ProvidersLocationsPage />} />

              <Route path="humor" element={<MoodPage />} />
              <Route path="humor/novo" element={<MoodFormPage />} />
              <Route path="humor/:id/editar" element={<MoodFormPage />} />

              <Route path="sono" element={<SleepPage />} />
              <Route path="sono/novo" element={<SleepFormPage />} />
              <Route path="sono/:id/editar" element={<SleepFormPage />} />

              <Route path="diario" element={<JournalPage />} />
              <Route path="diario/novo" element={<JournalFormPage />} />
              <Route path="diario/:id/editar" element={<JournalFormPage />} />

              <Route path="medicamentos" element={<MedicationsPage />} />
              <Route
                path="medicamentos/novo"
                element={<MedicationFormPage />}
              />
              <Route
                path="medicamentos/:id/editar"
                element={<MedicationFormPage />}
              />

              <Route path="saude-fisica" element={<PhysicalPage />} />
              <Route path="saude-fisica/novo" element={<PhysicalFormPage />} />
              <Route
                path="saude-fisica/:id/editar"
                element={<PhysicalFormPage />}
              />

              <Route path="exames" element={<ExamsPage />} />
              <Route path="exames/novo" element={<ExamFormPage />} />
              <Route path="exames/:id/editar" element={<ExamFormPage />} />

              <Route path="historico" element={<TimelinePage />} />
              <Route path="ficha-clinica" element={<ClinicalRecordPage />} />
              <Route path="prontuario" element={<ClinicalRecordPage />} />
              <Route path="configuracoes" element={<SettingsPage />} />
              <Route
                path="configuracoes/resumo-consulta"
                element={<ConsultationSummaryPage />}
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
    </Suspense>
  );

  return (
    <ErrorBoundary>
      <ProfileProvider>
        <OnboardingGate>
          {useHashRouter ? (
            <HashRouter>{routesTree}</HashRouter>
          ) : (
            <BrowserRouter basename={routerBase}>{routesTree}</BrowserRouter>
          )}
        </OnboardingGate>
      </ProfileProvider>
    </ErrorBoundary>
  );
}

export function App() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<{
    message: string;
    code: WebStorageErrorCode | null;
  } | null>(null);
  const [persistenceError, setPersistenceError] =
    useState<WebStorageError | null>(null);
  const [confirmCorruptedReset, setConfirmCorruptedReset] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [recoveryNotice, setRecoveryNotice] = useState<string | null>(null);

  const initializeDb = useCallback(async () => {
    setDbError(null);
    setRecoveryNotice(null);
    try {
      await db.initialize();
      void nativeFileService.cleanupExportCache();
      void flushPendingAttachmentDeletions().catch(() => undefined);
      void rescheduleAllNotifications().catch((err) => {
        console.error('Erro ao sincronizar lembretes locais:', err);
      });
      setDbReady(true);
    } catch (err) {
      console.error('Erro ao inicializar banco de dados:', err);
      setDbReady(false);
      if (err instanceof WebStorageError) {
        setDbError({ message: err.message, code: err.code });
      } else {
        setDbError({
          message:
            err instanceof Error
              ? err.message
              : 'Falha ao iniciar o armazenamento local.',
          code: null,
        });
      }
    }
  }, []);

  useEffect(() => {
    const unsubscribe = db.onPersistenceError((err) => {
      setPersistenceError(err);
    });
    void Promise.resolve().then(() => initializeDb());
    return () => {
      unsubscribe();
    };
  }, [initializeDb]);

  async function handleExportCorruptedRawDb() {
    setRecoveryNotice(null);
    const bytes = await db.exportRawStoredWebDbBytes();
    if (!bytes) {
      setRecoveryNotice(
        'Não foi possível ler os bytes brutos do banco no IndexedDB.'
      );
      return;
    }
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy.buffer], {
      type: 'application/octet-stream',
    });
    const stamp = new Date().toISOString().slice(0, 10);
    await nativeFileService.exportBinaryFile({
      fileName: `minha-saude-banco-bruto-${stamp}.sqlite`,
      blob,
      shareTitle: 'Cópia bruta do banco Minha Saúde',
    });
    setRecoveryNotice(
      'Cópia bruta do banco exportada. Guarde este arquivo antes de redefinir.'
    );
  }

  async function handleConfirmedResetCorruptedDb() {
    if (!confirmCorruptedReset) return;
    setRecovering(true);
    setRecoveryNotice(null);
    try {
      await db.resetCorruptedWebDb('CONFIRMAR_REDEFINICAO_BANCO_CORROMPIDO');
      setConfirmCorruptedReset(false);
      setDbError(null);
      setDbReady(true);
    } catch (err) {
      setRecoveryNotice(
        err instanceof Error
          ? err.message
          : 'Não foi possível redefinir o armazenamento local.'
      );
    } finally {
      setRecovering(false);
    }
  }

  if (dbError) {
    const isCorrupted = dbError.code === 'DB_CORRUPTED';
    const isQuota = dbError.code === 'QUOTA_EXCEEDED';

    return (
      <ThemeProvider>
        <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-outline-variant/40 bg-surface-container-low p-6 shadow-soft">
            <div className="space-y-1.5">
              <h1 className="font-display text-xl text-on-surface">
                Não foi possível iniciar o armazenamento local
              </h1>
              <p className="text-sm leading-relaxed text-on-surface-variant">
                {dbError.message}
              </p>
            </div>

            {isQuota && (
              <p className="rounded-xl bg-tint-coral/60 p-3 text-xs text-coral">
                Libere espaço de armazenamento do navegador ou dispositivo e
                clique em &ldquo;Tentar novamente&rdquo;. Seus dados existentes
                não foram apagados.
              </p>
            )}

            {recoveryNotice && (
              <p
                role="status"
                className="rounded-xl bg-surface-container p-3 text-xs font-medium text-on-surface"
              >
                {recoveryNotice}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={recovering}
                onClick={() => void initializeDb()}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
              >
                Tentar novamente
              </button>

              {isCorrupted && (
                <button
                  type="button"
                  disabled={recovering}
                  onClick={() => void handleExportCorruptedRawDb()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high disabled:opacity-50"
                >
                  Baixar cópia bruta do banco
                </button>
              )}
            </div>

            {isCorrupted && (
              <div className="space-y-3 border-t border-outline-variant/40 pt-4">
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Se você possui um arquivo de backup (.json) ou já salvou a
                  cópia bruta acima, pode redefinir o armazenamento local para
                  recomeçar e restaurar seu backup na tela inicial.
                </p>
                <label className="flex items-start gap-2 text-xs text-on-surface">
                  <input
                    type="checkbox"
                    checked={confirmCorruptedReset}
                    onChange={(e) => setConfirmCorruptedReset(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded accent-coral"
                  />
                  <span>
                    Confirmo que desejo limpar o arquivo corrompido neste
                    navegador para iniciar um novo banco local.
                  </span>
                </label>
                <button
                  type="button"
                  disabled={!confirmCorruptedReset || recovering}
                  onClick={() => void handleConfirmedResetCorruptedDb()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-tint-coral px-4 py-2 text-xs font-semibold text-coral disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {recovering
                    ? 'Redefinindo...'
                    : 'Redefinir armazenamento corrompido'}
                </button>
              </div>
            )}
          </div>
        </div>
      </ThemeProvider>
    );
  }

  if (!dbReady) {
    return (
      <ThemeProvider>
        <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
          <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
            Preparando seus dados locais...
          </div>
        </div>
      </ThemeProvider>
    );
  }

  const useHashRouter = shouldUseHashRouter(import.meta.env.MODE);
  const routerBase = normalizeRouterBase(import.meta.env.BASE_URL);

  return (
    <ThemeProvider>
      {persistenceError && (
        <div
          role="alert"
          className="sticky top-0 z-lock-modal flex flex-wrap items-center justify-between gap-2 border-b border-coral/30 bg-tint-coral px-4 py-2.5 text-xs font-semibold text-coral shadow-soft print:hidden"
        >
          <span>{persistenceError.message}</span>
          <button
            type="button"
            onClick={() => db.clearPersistenceError()}
            className="rounded-full bg-surface-container-lowest/80 px-3 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container-lowest"
          >
            Entendi
          </button>
        </div>
      )}
      <ServiceWorkerUpdateNotice />
      <AppLockProvider>
        <AppLockGate routerBase={routerBase} useHashRouter={useHashRouter} />
      </AppLockProvider>
    </ThemeProvider>
  );
}

export default App;
