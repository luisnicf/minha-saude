import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './shared/theme/ThemeProvider';
import { AppShell } from './shared/components/AppShell';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { AppointmentsPage } from './modules/appointments/AppointmentsPage';
import { AppointmentFormPage } from './modules/appointments/AppointmentFormPage';
import { MoodPage } from './modules/mood/MoodPage';
import { MoodFormPage } from './modules/mood/MoodFormPage';
import { SleepPage } from './modules/sleep/SleepPage';
import { SleepFormPage } from './modules/sleep/SleepFormPage';
import { JournalPage } from './modules/journal/JournalPage';
import { JournalFormPage } from './modules/journal/JournalFormPage';
import { MedicationsPage } from './modules/medications/MedicationsPage';
import { MedicationFormPage } from './modules/medications/MedicationFormPage';
import { TimelinePage } from './modules/timeline/TimelinePage';

const PlaceholderPage: React.FC<{ title: string }> = ({ title }) => (
  <div className="rounded-card bg-white p-6 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
    <h1 className="text-lg font-semibold text-slate-800 dark:text-slate-100">{title}</h1>
    <p className="mt-2 text-sm text-slate-500">Módulo em construção nas próximas etapas.</p>
  </div>
);

export default function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/agenda" element={<AppointmentsPage />} />
            <Route path="/agenda/nova" element={<AppointmentFormPage />} />
            <Route path="/agenda/editar/:id" element={<AppointmentFormPage />} />
            <Route path="/humor" element={<MoodPage />} />
            <Route path="/humor/novo" element={<MoodFormPage />} />
            <Route path="/humor/editar/:id" element={<MoodFormPage />} />
            <Route path="/historico" element={<TimelinePage />} />
            <Route path="/sono" element={<SleepPage />} />
            <Route path="/sono/novo" element={<SleepFormPage />} />
            <Route path="/sono/editar/:id" element={<SleepFormPage />} />
            <Route path="/diario" element={<JournalPage />} />
            <Route path="/diario/novo" element={<JournalFormPage />} />
            <Route path="/diario/editar/:id" element={<JournalFormPage />} />
            <Route path="/medicamentos" element={<MedicationsPage />} />
            <Route path="/medicamentos/novo" element={<MedicationFormPage />} />
            <Route path="/medicamentos/editar/:id" element={<MedicationFormPage />} />
            <Route path="/saude-fisica/*" element={<PlaceholderPage title="Saúde Física" />} />
            <Route path="/exames/*" element={<PlaceholderPage title="Exames e Documentos" />} />
            <Route path="/configuracoes" element={<PlaceholderPage title="Configurações e Backup" />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}