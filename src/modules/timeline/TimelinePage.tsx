import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Calendar,
  Smile,
  Moon,
  BookOpen,
  Pill,
  Activity,
  FileText,
  Clock,
  ChevronRight,
  X,
} from 'lucide-react';
import { appointmentsRepository } from '../appointments/repository';
import { moodRepository } from '../mood/repository';
import { getMoodMeta } from '../mood/types';
import { sleepRepository } from '../sleep/repository';
import { formatDuration } from '../sleep/types';
import { journalRepository } from '../journal/repository';
import { medicationsRepository } from '../medications/repository';
import { physicalRepository } from '../physical/repository';
import { examsRepository } from '../exams/repository';
import { EXAM_STATUS_META } from '../exams/types';

export type TimelineCategory =
  | 'consulta'
  | 'humor'
  | 'sono'
  | 'medicamento'
  | 'saude_fisica'
  | 'exame'
  | 'diario';

export interface TimelineItem {
  id: string;
  category: TimelineCategory;
  title: string;
  subtitle: string;
  timestamp: string;
  path: string;
}

const CATEGORY_META: Record<
  TimelineCategory,
  {
    label: string;
    icon: React.FC<{ className?: string }>;
    badgeClass: string;
  }
> = {
  consulta: {
    label: 'Consulta',
    icon: Calendar,
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-200',
  },
  humor: {
    label: 'Humor',
    icon: Smile,
    badgeClass: 'bg-petrol-50 text-petrol-700 dark:bg-petrol-900/50 dark:text-petrol-100',
  },
  sono: {
    label: 'Sono',
    icon: Moon,
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200',
  },
  medicamento: {
    label: 'Medicamento',
    icon: Pill,
    badgeClass: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
  },
  saude_fisica: {
    label: 'Saúde Física',
    icon: Activity,
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200',
  },
  exame: {
    label: 'Exame',
    icon: FileText,
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
  },
  diario: {
    label: 'Diário',
    icon: BookOpen,
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  },
};

export const TimelinePage: React.FC = () => {
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<'todas' | TimelineCategory>('todas');
  const [periodDays, setPeriodDays] = useState<number>(0);
  const [exactDate, setExactDate] = useState<string>('');

  useEffect(() => {
    async function loadTimeline() {
      const [
        appointments,
        moods,
        sleeps,
        journals,
        medLogs,
        weights,
        bps,
        hrs,
        exams,
      ] = await Promise.all([
        appointmentsRepository.listAppointments(),
        moodRepository.listEntries(),
        sleepRepository.listEntries(),
        journalRepository.listEntries(),
        medicationsRepository.listLogs(100),
        physicalRepository.listWeights(),
        physicalRepository.listBloodPressures(),
        physicalRepository.listHeartRates(),
        examsRepository.listExams(),
      ]);

      const merged: TimelineItem[] = [
        ...appointments.map((a) => ({
          id: `app-${a.id}`,
          category: 'consulta' as const,
          title: a.title,
          subtitle:
            [a.doctor_name, a.location_name].filter(Boolean).join(' • ') || 'Agenda médica',
          timestamp: a.date_time,
          path: `/agenda/editar/${a.id}`,
        })),
        ...moods.map((m) => ({
          id: `mood-${m.id}`,
          category: 'humor' as const,
          title: `Humor: ${getMoodMeta(m.mood).label}`,
          subtitle: `Energia ${m.energy}/5 • Ansiedade ${m.anxiety}/5`,
          timestamp: m.recorded_at,
          path: `/humor/editar/${m.id}`,
        })),
        ...sleeps.map((s) => ({
          id: `sleep-${s.id}`,
          category: 'sono' as const,
          title: `Sono: ${formatDuration(s.duration_minutes)}`,
          subtitle: `Qualidade ${s.quality}/5${s.wake_feeling ? ` • ${s.wake_feeling}` : ''}`,
          timestamp: s.sleep_end,
          path: `/sono/editar/${s.id}`,
        })),
        ...medLogs.map((l) => ({
          id: `med-${l.id}`,
          category: 'medicamento' as const,
          title: l.medication_name ?? 'Medicamento',
          subtitle: `${l.medication_dosage ?? ''} • Status: ${l.status}`,
          timestamp: l.taken_at || l.scheduled_for,
          path: '/medicamentos',
        })),
        ...weights.map((w) => ({
          id: `w-${w.id}`,
          category: 'saude_fisica' as const,
          title: `Peso: ${w.weight_kg} kg`,
          subtitle: w.waist_cm ? `Cintura ${w.waist_cm} cm` : 'Medição corporal',
          timestamp: w.recorded_at,
          path: `/saude-fisica/editar/peso/${w.id}`,
        })),
        ...bps.map((bp) => ({
          id: `bp-${bp.id}`,
          category: 'saude_fisica' as const,
          title: `Pressão: ${bp.systolic} × ${bp.diastolic} mmHg`,
          subtitle: bp.notes || 'Aferição arterial',
          timestamp: bp.recorded_at,
          path: `/saude-fisica/editar/pressao/${bp.id}`,
        })),
        ...hrs.map((hr) => ({
          id: `hr-${hr.id}`,
          category: 'saude_fisica' as const,
          title: `Frequência cardíaca: ${hr.bpm} bpm`,
          subtitle: hr.notes || 'Batimentos por minuto',
          timestamp: hr.recorded_at,
          path: `/saude-fisica/editar/frequencia/${hr.id}`,
        })),
        ...exams.map((ex) => {
          const rawDate = ex.performed_at || ex.requested_at || ex.created_at;
          const isoDate = rawDate.includes('T') ? rawDate : `${rawDate}T09:00:00.000Z`;
          return {
            id: `exam-${ex.id}`,
            category: 'exame' as const,
            title: ex.name,
            subtitle: `${EXAM_STATUS_META[ex.status].label}${
              ex.attachments.length > 0 ? ` • ${ex.attachments.length} anexo(s)` : ''
            }`,
            timestamp: isoDate,
            path: `/exames/editar/${ex.id}`,
          };
        }),
        ...journals.map((j) => ({
          id: `journal-${j.id}`,
          category: 'diario' as const,
          title: j.title,
          subtitle: j.content.slice(0, 75) + (j.content.length > 75 ? '...' : ''),
          timestamp: j.recorded_at,
          path: `/diario/editar/${j.id}`,
        })),
      ];

      merged.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
      setItems(merged);
    }

    loadTimeline();
  }, []);

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const filtered = items.filter((item) => {
    if (categoryFilter !== 'todas' && item.category !== categoryFilter) return false;
    if (exactDate) {
      const localDay = format(new Date(item.timestamp), 'yyyy-MM-dd');
      if (localDay !== exactDate) return false;
    } else if (periodDays > 0) {
      if (now - new Date(item.timestamp).getTime() > periodDays * dayMs) return false;
    }
    return true;
  });

  return (
    <div className="space-y-4 pb-6">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Linha do tempo
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Histórico cronológico integrado dos seus registros
        </p>
      </header>

      {/* Filtro por categoria */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { key: 'todas', label: 'Todos' },
          { key: 'consulta', label: 'Consultas' },
          { key: 'medicamento', label: 'Medicamentos' },
          { key: 'saude_fisica', label: 'Saúde Física' },
          { key: 'exame', label: 'Exames' },
          { key: 'humor', label: 'Humor' },
          { key: 'sono', label: 'Sono' },
          { key: 'diario', label: 'Diário' },
        ].map((cat) => (
          <button
            key={cat.key}
            onClick={() => setCategoryFilter(cat.key as 'todas' | TimelineCategory)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              categoryFilter === cat.key
                ? 'bg-petrol-700 text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Filtro por período ou data específica */}
      <div className="flex items-center gap-2">
        <select
          value={periodDays}
          disabled={Boolean(exactDate)}
          onChange={(e) => setPeriodDays(Number(e.target.value))}
          className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 outline-none disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value={0}>Todo o histórico</option>
          <option value={7}>Últimos 7 dias</option>
          <option value={30}>Últimos 30 dias</option>
          <option value={90}>Últimos 90 dias</option>
        </select>

        <div className="relative flex items-center">
          <input
            type="date"
            value={exactDate}
            onChange={(e) => setExactDate(e.target.value)}
            aria-label="Filtrar por data"
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
          />
          {exactDate && (
            <button
              type="button"
              onClick={() => setExactDate('')}
              aria-label="Limpar data"
              className="ml-1 rounded-lg p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Lista cronológica */}
      {filtered.length === 0 ? (
        <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <Clock className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhum acontecimento encontrado
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Seus registros aparecerão reunidos aqui conforme você utilizar os módulos.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((item) => {
            const meta = CATEGORY_META[item.category];
            const Icon = meta.icon;
            return (
              <Link
                key={item.id}
                to={item.path}
                className="flex items-center justify-between gap-3 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 transition active:scale-[0.99] dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 rounded-xl p-2 ${meta.badgeClass}`}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase text-slate-400">
                        {meta.label}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        •{' '}
                        {format(new Date(item.timestamp), "dd/MM/yyyy 'às' HH:mm", {
                          locale: ptBR,
                        })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                      {item.subtitle}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
};