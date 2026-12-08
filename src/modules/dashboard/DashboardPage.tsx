import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Smile,
  Moon,
  Pill,
  FileText,
  Activity,
  BookOpen,
  Settings,
  Sun,
  MoonStar,
  MapPin,
  Stethoscope,
} from 'lucide-react';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

const SHORTCUTS = [
  { label: 'Sono', to: '/sono', icon: Moon },
  { label: 'Medicamentos', to: '/medicamentos', icon: Pill },
  { label: 'Diário', to: '/diario', icon: BookOpen },
  { label: 'Saúde Física', to: '/saude-fisica', icon: Activity },
  { label: 'Exames', to: '/exames', icon: FileText },
  { label: 'Ajustes', to: '/configuracoes', icon: Settings },
];

export const DashboardPage: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const [nextAppointment, setNextAppointment] =
    useState<AppointmentWithDetails | null>(null);

  const todayLabel = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR });

  useEffect(() => {
    appointmentsRepository
      .getNextAppointment()
      .then(setNextAppointment)
      .catch(() => setNextAppointment(null));
  }, []);

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between">
        <div>
          <p className="text-sm capitalize text-slate-500 dark:text-slate-400">
            {todayLabel}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {getGreeting()}
          </h1>
        </div>
        <button
          onClick={toggleTheme}
          aria-label="Alternar tema claro ou escuro"
          className="rounded-full bg-white p-2.5 text-slate-600 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
        >
          {theme === 'light' ? (
            <MoonStar className="h-5 w-5" />
          ) : (
            <Sun className="h-5 w-5" />
          )}
        </button>
      </header>

      {/* Próxima Consulta (vinda do SQLite) */}
      <section className="rounded-card bg-petrol-700 p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium uppercase tracking-wider text-petrol-100">
            Próxima consulta
          </span>
          <Calendar className="h-4 w-4 text-petrol-100" />
        </div>

        {nextAppointment ? (
          <div className="mt-2">
            <p className="text-lg font-bold">{nextAppointment.title}</p>
            <p className="mt-0.5 text-sm font-medium text-petrol-100">
              {format(
                new Date(nextAppointment.date_time),
                "dd 'de' MMMM 'às' HH:mm",
                { locale: ptBR }
              )}
            </p>
            <div className="mt-2 space-y-1 text-xs text-petrol-100/90">
              {nextAppointment.doctor_name && (
                <p className="flex items-center gap-1.5">
                  <Stethoscope className="h-3.5 w-3.5" /> {nextAppointment.doctor_name}
                </p>
              )}
              {nextAppointment.location_name && (
                <p className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> {nextAppointment.location_name}
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 text-base font-semibold">Nenhuma consulta agendada</p>
            <p className="mt-0.5 text-sm text-petrol-100/90">
              Organize seus compromissos médicos e receba lembretes.
            </p>
          </>
        )}

        <Link
          to="/agenda"
          className="mt-4 inline-block rounded-xl bg-white/15 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs hover:bg-white/25"
        >
          Abrir agenda
        </Link>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/humor"
          className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
        >
          <div className="flex items-center gap-2 text-petrol-700 dark:text-petrol-100">
            <Smile className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Humor</span>
          </div>
          <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">
            Sem registro hoje
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Toque para registrar</p>
        </Link>

        <Link
          to="/sono"
          className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
        >
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-300">
            <Moon className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">
              Último sono
            </span>
          </div>
          <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">
            Sem registro
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Acompanhe sua rotina</p>
        </Link>
      </div>

      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Medicamentos de hoje
          </h2>
          <Link
            to="/medicamentos"
            className="text-xs font-medium text-petrol-700 dark:text-petrol-100"
          >
            Ver todos
          </Link>
        </div>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Nenhum medicamento programado para hoje.
        </p>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-300">
          Atalhos rápidos
        </h2>
        <div className="grid grid-cols-3 gap-2.5">
          {SHORTCUTS.map(({ label, to, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-white p-3.5 text-center shadow-xs ring-1 ring-slate-200/70 transition active:scale-95 dark:bg-slate-900 dark:ring-slate-800"
            >
              <Icon className="h-5 w-5 text-petrol-700 dark:text-petrol-100" />
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                {label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-100">
            Últimos registros
          </h2>
          <Link
            to="/historico"
            className="text-xs font-medium text-petrol-700 dark:text-petrol-100"
          >
            Linha do tempo
          </Link>
        </div>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Seus registros recentes aparecerão aqui assim que você começar.
        </p>
      </section>
    </div>
  );
};