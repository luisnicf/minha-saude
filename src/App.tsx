import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { db } from './core/database/connection';
import { rescheduleAllNotifications } from './core/notifications/notificationSync';
import { AppLockProvider, useAppLock } from './core/security/appLockProvider';
import { flushPendingAttachmentDeletions } from './core/storage/attachmentCleanupQueue';
import { nativeFileService } from './core/storage/nativeFileService';
import { AppShell } from './shared/components/AppShell';
import { AppLockOverlay } from './shared/components/AppLockOverlay';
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

function AppLockGate({ routerBase }: { routerBase: string | undefined }) {
  const { initializing, isLocked, settings } = useAppLock();

  if (initializing) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
        <div className="rounded-xl bg-surface-container-low px-5 py-4 text-sm font-medium text-on-surface-variant shadow-soft">
          Verificando segurança local...
        </div>
      </div>
    );
  }

  if (isLocked && settings.hasPin) {
    return <AppLockOverlay />;
  }

  return (
    <ProfileProvider>
      <OnboardingGate>
        <BrowserRouter basename={routerBase}>
          <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<AppShell />}>
              <Route index element={<DashboardPage />} />
              <Route path="minha-saude" element={<MinhaSaudePage />} />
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
        </BrowserRouter>
      </OnboardingGate>
    </ProfileProvider>
  );
}

export function App() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        await db.initialize();
        void nativeFileService.cleanupExportCache();
        void flushPendingAttachmentDeletions().catch(() => undefined);
        void rescheduleAllNotifications().catch((err) => {
          console.error('Erro ao sincronizar lembretes locais:', err);
        });
        if (active) {
          setDbReady(true);
        }
      } catch (err) {
        console.error('Erro ao inicializar banco de dados:', err);
        if (active) {
          setDbError(
            err instanceof Error
              ? err.message
              : 'Falha ao iniciar o armazenamento local.'
          );
        }
      }
    }

    void init();
    return () => {
      active = false;
    };
  }, []);

  if (dbError) {
    return (
      <ThemeProvider>
        <div className="flex min-h-screen items-center justify-center bg-background p-6 text-on-background">
          <div className="w-full max-w-md rounded-xl bg-surface-container-low p-6 shadow-soft">
            <h1 className="font-display text-xl text-on-surface">
              Não foi possível iniciar o armazenamento
            </h1>
            <p className="mt-2 text-sm text-on-surface-variant">{dbError}</p>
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

  const routerBase =
    import.meta.env.BASE_URL && import.meta.env.BASE_URL !== '/'
      ? import.meta.env.BASE_URL.replace(/\/+$/, '')
      : undefined;

  return (
    <ThemeProvider>
      <AppLockProvider>
        <AppLockGate routerBase={routerBase} />
      </AppLockProvider>
    </ThemeProvider>
  );
}

export default App;
