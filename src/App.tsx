import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider } from './shared/theme/ThemeProvider';
import { AppShell } from './shared/components/AppShell';
import { DashboardPage } from './modules/dashboard/DashboardPage';
import { AppointmentsPage } from './modules/appointments/AppointmentsPage.tsx';
import { AppointmentFormPage } from './modules/appointments/AppointmentFormPage.tsx';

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
            <Route path="/humor/*" element={<PlaceholderPage title="Monitoramento de Humor" />} />
            <Route path="/historico" element={<PlaceholderPage title="Linha do Tempo" />} />
            <Route path="/sono/*" element={<PlaceholderPage title="Sono e Rotina" />} />
            <Route path="/medicamentos/*" element={<PlaceholderPage title="Medicamentos" />} />
            <Route path="/diario/*" element={<PlaceholderPage title="Diário Pessoal" />} />
            <Route path="/saude-fisica/*" element={<PlaceholderPage title="Saúde Física" />} />
            <Route path="/exames/*" element={<PlaceholderPage title="Exames e Documentos" />} />
            <Route path="/configuracoes" element={<PlaceholderPage title="Configurações e Backup" />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}