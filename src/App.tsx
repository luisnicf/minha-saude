import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { db } from './core/database/connection';
import { rescheduleAllNotifications } from './core/notifications/notificationSync';
import { AppLockProvider } from './core/security/appLockProvider';
import { AppShell } from './shared/components/AppShell';
import { AppLockOverlay } from './shared/components/AppLockOverlay';
import { ThemeProvider } from './shared/theme/ThemeProvider';
import { ProfileProvider } from './modules/profile/ProfileProvider';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { MinhaSaudePage } from './modules/health/MinhaSaudePage';
import { SpecializedModuleView } from './modules/specialized/SpecializedModuleViews';
import { EvolucaoPage } from './modules/evolution/EvolucaoPage';
import { PerfilPage } from './modules/profile/PerfilPage';
import { AppointmentsPage } from './modules/appointments/AppointmentsPage';
import { AppointmentFormPage } from './modules/appointments/AppointmentFormPage';
import { ProvidersLocationsPage } from './modules/appointments/ProvidersLocationsPage';
import { MoodPage } from './modules/mood/MoodPage';
import { MoodFormPage } from './modules/mood/MoodFormPage';
import { SleepPage } from './modules/sleep/SleepPage';
import { SleepFormPage } from './modules/sleep/SleepFormPage';
import { JournalPage } from './modules/journal/JournalPage';
import { JournalFormPage } from './modules/journal/JournalFormPage';
import { MedicationsPage } from './modules/medications/MedicationsPage';
import { MedicationFormPage } from './modules/medications/MedicationFormPage';
import { PhysicalPage } from './modules/physical/PhysicalPage';
import { PhysicalFormPage } from './modules/physical/PhysicalFormPage';
import { ExamsPage } from './modules/exams/ExamsPage';
import { ExamFormPage } from './modules/exams/ExamFormPage';
import { TimelinePage } from './modules/timeline/TimelinePage';
import { SettingsPage } from './modules/settings/SettingsPage';
import { ConsultationSummaryPage } from './modules/settings/ConsultationSummaryPage';

export function App() {
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function init() {
      try {
        await db.initialize();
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
        <ProfileProvider>
          <BrowserRouter basename={routerBase}>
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
                <Route path="agenda/:id/editar" element={<AppointmentFormPage />} />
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
                <Route path="medicamentos/novo" element={<MedicationFormPage />} />
                <Route path="medicamentos/:id/editar" element={<MedicationFormPage />} />

                <Route path="saude-fisica" element={<PhysicalPage />} />
                <Route path="saude-fisica/novo" element={<PhysicalFormPage />} />
                <Route path="saude-fisica/:id/editar" element={<PhysicalFormPage />} />

                <Route path="exames" element={<ExamsPage />} />
                <Route path="exames/novo" element={<ExamFormPage />} />
                <Route path="exames/:id/editar" element={<ExamFormPage />} />

                <Route path="historico" element={<TimelinePage />} />
                <Route path="configuracoes" element={<SettingsPage />} />
                <Route
                  path="configuracoes/resumo-consulta"
                  element={<ConsultationSummaryPage />}
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </BrowserRouter>
          <AppLockOverlay />
        </ProfileProvider>
      </AppLockProvider>
    </ThemeProvider>
  );
}

export default App;