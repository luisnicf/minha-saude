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
  ChevronRight,
  Check,
} from 'lucide-react';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';
import { sleepRepository } from '../sleep/repository';
import { formatDuration, type SleepEntry } from '../sleep/types';
import { journalRepository } from '../journal/repository';
import { medicationsRepository } from '../medications/repository';
import type { TodayDoseItem } from '../medications/types';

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

interface RecentRecord {
  id: string;
  label: string;
  title: string;
  timestamp: string;
  path: string;
}

export const DashboardPage: React.FC = () => {
  const { theme, toggleTheme } = useTheme();
  const [nextAppointment, setNextAppointment] =
    useState<AppointmentWithDetails | null>(null);
  const [latestMood, setLatestMood] = useState<MoodEntry | null>(null);
  const [latestSleep, setLatestSleep] = useState<SleepEntry | null>(null);
  const [todayDoses, setTodayDoses] = useState<TodayDoseItem[]>([]);
  const [recentRecords, setRecentRecords] = useState<RecentRecord[]>([]);

  const todayLabel = format(new Date(), "EEEE, d 'de' MMMM", { locale: ptBR });

  const loadDashboard = async () => {
    const [nextApp, mood, sleep, moods, sleeps, journals, doses, medLogs] =
      await Promise.all([
        appointmentsRepository.getNextAppointment().catch(() => null),
        moodRepository.getLatestEntry().catch(() => null),
        sleepRepository.getLatestEntry().catch(() => null),
        moodRepository.listEntries().catch(() => []),
        sleepRepository.listEntries().catch(() => []),
        journalRepository.listEntries().catch(() => []),
        medicationsRepository.getTodayDoses().catch(() => []),
        medicationsRepository.listLogs(4).catch(() => []),
      ]);

    setNextAppointment(nextApp);
    setLatestMood(mood);
    setLatestSleep(sleep);
    setTodayDoses(doses);

    const combined: RecentRecord[] = [
      ...moods.slice(0, 3).map((m) => ({
        id: `m-${m.id}`,
        label: 'Humor',
        title: `${getMoodMeta(m.mood).label} • Energia ${m.energy}/5`,
        timestamp: m.recorded_at,
        path: `/humor/editar/${m.id}`,
      })),
      ...sleeps.slice(0, 3).map((s) => ({
        id: `s-${s.id}`,
        label: 'Sono',
        title: `${formatDuration(s.duration_minutes)} • Qualidade ${s.quality}/5`,
        timestamp: s.sleep_end,
        path: `/sono/editar/${s.id}`,
      })),
      ...journals.slice(0, 3).map((j) => ({
        id: `j-${j.id}`,
        label: 'Diário',
        title: j.title,
        timestamp: j.recorded_at,
        path: `/diario/editar/${j.id}`,
      })),
      ...medLogs.slice(0, 3).map((l) => ({
        id: `med-${l.id}`,
        label: 'Medicamento',
        title: `${l.medication_name ?? 'Dose'} (${l.status})`,
        timestamp: l.taken_at || l.scheduled_for,
        path: '/medicamentos',
      })),
    ];

    combined.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
    setRecentRecords(combined.slice(0, 4));
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleQuickTakeDose = async (dose: TodayDoseItem) => {
    await medicationsRepository.logDose({
      medication: dose.medication,
      scheduled_for: dose.scheduledForIso,
      status: 'tomado',
    });
    loadDashboard();
  };

  const moodMeta = latestMood ? getMoodMeta(latestMood.mood) : null;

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

      {/* Próxima Consulta */}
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

      {/* Resumo Rápido: Humor & Sono */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          to="/humor"
          className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
        >
          <div className="flex items-center gap-2 text-petrol-700 dark:text-petrol-100">
            <Smile className="h-4 w-4" />
            <span className="text-xs font-semibold uppercase tracking-wide">Humor</span>
          </div>
          {latestMood && moodMeta ? (
            <>
              <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                {moodMeta.label}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Energia {latestMood.energy}/5 •{' '}
                {format(new Date(latestMood.recorded_at), 'dd/MM HH:mm')}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">
                Sem registro hoje
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Toque para registrar</p>
            </>
          )}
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
          {latestSleep ? (
            <>
              <p className="mt-2 text-sm font-bold text-slate-800 dark:text-slate-100">
                {formatDuration(latestSleep.duration_minutes)}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Qualid. {latestSleep.quality}/5 •{' '}
                {format(new Date(latestSleep.sleep_end), 'dd/MM')}
              </p>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-100">
                Sem registro
              </p>
              <p className="mt-0.5 text-xs text-slate-500">Acompanhe sua rotina</p>
            </>
          )}
        </Link>
      </div>

      {/* Medicamentos Programados Hoje */}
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

        {todayDoses.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Nenhum medicamento programado para hoje.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {todayDoses.slice(0, 4).map((dose) => {
              const isTaken = dose.log?.status === 'tomado';
              return (
                <div
                  key={dose.slotKey}
                  className="flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2.5 dark:bg-slate-950"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-petrol-50 px-2 py-1 text-xs font-bold text-petrol-700 dark:bg-petrol-900/50 dark:text-petrol-100">
                      {dose.time}
                    </span>
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        {dose.medication.name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {dose.medication.dosage}
                      </p>
                    </div>
                  </div>

                  {isTaken ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sage-50 px-2.5 py-1 text-[11px] font-semibold text-sage-600 dark:bg-sage-600/20 dark:text-sage-100">
                      <Check className="h-3 w-3" /> Tomado
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleQuickTakeDose(dose)}
                      className="rounded-xl bg-petrol-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-petrol-800 active:scale-95"
                    >
                      Tomar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Atalhos para Módulos */}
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

      {/* Últimos Registros da Linha do Tempo */}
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

        {recentRecords.length === 0 ? (
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Seus registros recentes aparecerão aqui assim que você começar.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {recentRecords.map((rec) => (
              <Link
                key={rec.id}
                to={rec.path}
                className="flex items-center justify-between py-2.5 first:pt-0 last:pb-0"
              >
                <div>
                  <span className="text-[11px] font-semibold uppercase text-petrol-700 dark:text-petrol-100">
                    {rec.label}
                  </span>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100">
                    {rec.title}
                  </p>
                </div>
                <div className="flex items-center gap-1 text-[11px] text-slate-400">
                  <span>{format(new Date(rec.timestamp), 'dd/MM')}</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};