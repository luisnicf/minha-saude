import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  BookOpen,
  Calendar,
  FileText,
  Filter,
  Heart,
  Layers,
  Moon,
  Pill,
  Smile,
  Syringe,
} from 'lucide-react';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { appointmentsRepository } from '../appointments/repository';
import { documentsRepository } from '../clinical/documentsRepository';
import { moodRepository } from '../mood/repository';
import { getMoodMeta } from '../mood/types';
import { sleepRepository } from '../sleep/repository';
import { formatDuration } from '../sleep/types';
import { medicationsRepository } from '../medications/repository';
import { journalRepository } from '../journal/repository';
import { physicalRepository } from '../physical/repository';
import { examsRepository } from '../exams/repository';
import {
  FLOW_INTENSITY_LABELS,
  menstrualRepository,
} from '../specialized/menstrualRepository';
import { specializedRepository } from '../specialized/specializedRepository';

type TimelineCategory =
  | 'all'
  | 'appointments'
  | 'medications'
  | 'exams'
  | 'mood'
  | 'sleep'
  | 'journal'
  | 'physical'
  | 'vaccines'
  | 'menstrual'
  | 'specialized';

interface TimelineItem {
  id: string;
  category: Exclude<TimelineCategory, 'all'>;
  categoryLabel: string;
  title: string;
  subtitle: string;
  timestamp: string;
  editTo?: string;
}

const CATEGORY_FILTERS: { id: TimelineCategory; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'appointments', label: 'Consultas' },
  { id: 'medications', label: 'Medicamentos' },
  { id: 'exams', label: 'Exames' },
  { id: 'vaccines', label: 'Vacinação' },
  { id: 'mood', label: 'Humor' },
  { id: 'sleep', label: 'Sono' },
  { id: 'journal', label: 'Diário' },
  { id: 'physical', label: 'Saúde física' },
  { id: 'menstrual', label: 'Ciclo menstrual' },
  { id: 'specialized', label: 'Especializados' },
];

const SPECIALIZED_MODULE_NAMES: Record<string, string> = {
  saude_mulher: 'Saúde da Mulher',
  saude_homem: 'Saúde do Homem',
  saude_infantil: 'Saúde da Criança',
  saude_idoso: 'Saúde do Idoso',
};

function renderCategoryBadge(category: Exclude<TimelineCategory, 'all'>) {
  switch (category) {
    case 'appointments':
      return { icon: Calendar, cls: 'bg-tint-slate text-tertiary' };
    case 'medications':
      return { icon: Pill, cls: 'bg-tint-sage text-primary' };
    case 'exams':
      return { icon: FileText, cls: 'bg-tint-slate text-tertiary' };
    case 'vaccines':
      return { icon: Syringe, cls: 'bg-tint-sage text-primary' };
    case 'mood':
      return { icon: Smile, cls: 'bg-tint-lavender text-secondary' };
    case 'sleep':
      return { icon: Moon, cls: 'bg-tint-lavender text-secondary' };
    case 'journal':
      return { icon: BookOpen, cls: 'bg-tint-slate text-tertiary' };
    case 'physical':
      return { icon: Activity, cls: 'bg-tint-coral text-coral' };
    case 'menstrual':
      return { icon: Heart, cls: 'bg-tint-coral text-coral' };
    case 'specialized':
      return { icon: Layers, cls: 'bg-tint-lavender text-secondary' };
  }
}

export function TimelinePage() {
  const { activeProfileId } = useProfile();
  const { nowMs, refreshNow } = useCurrentTimestamp();

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<TimelineItem[]>([]);
  const [category, setCategory] = useState<TimelineCategory>('all');
  const [periodDays, setPeriodDays] = useState<'7' | '30' | '90' | 'all'>('30');
  const [exactDate, setExactDate] = useState<string>('');

  const loadTimeline = useCallback(async () => {
    setLoading(true);
    try {
      const [
        appointments,
        medLogs,
        exams,
        moods,
        sleeps,
        journals,
        weights,
        bloodPressures,
        heartRates,
        vaccines,
        menstrualCycles,
        specializedRecords,
      ] = await Promise.all([
        appointmentsRepository.listAppointments(activeProfileId),
        medicationsRepository.listLogs(500, activeProfileId),
        examsRepository.listExams(activeProfileId),
        moodRepository.listEntries(undefined, activeProfileId),
        sleepRepository.listEntries(undefined, activeProfileId),
        journalRepository.listEntries(activeProfileId),
        physicalRepository.listWeights(activeProfileId),
        physicalRepository.listBloodPressures(activeProfileId),
        physicalRepository.listHeartRates(activeProfileId),
        documentsRepository.listVaccines(activeProfileId),
        menstrualRepository.listCycles(activeProfileId),
        specializedRepository.listAllRecordsForProfile(activeProfileId),
      ]);

      const combined: TimelineItem[] = [];

      for (const appt of appointments) {
        combined.push({
          id: `appt-${appt.id}`,
          category: 'appointments',
          categoryLabel: 'Consulta',
          title: appt.title,
          subtitle:
            [appt.doctor_name, appt.location_name].filter(Boolean).join(' • ') ||
            `Status: ${appt.status}`,
          timestamp: appt.date_time,
          editTo: `/agenda/${appt.id}/editar`,
        });
      }

      for (const log of medLogs) {
        combined.push({
          id: `medlog-${log.id}`,
          category: 'medications',
          categoryLabel: 'Medicamento',
          title: `${log.medication_name ?? 'Medicamento (histórico indisponível)'} — ${log.status}`,
          subtitle: log.medication_dosage ?? 'Dose histórica indisponível',
          timestamp: log.taken_at || log.scheduled_for,
        });
      }

      for (const exam of exams) {
        combined.push({
          id: `exam-${exam.id}`,
          category: 'exams',
          categoryLabel: 'Exame',
          title: exam.name,
          subtitle:
            [exam.category, exam.location_name, exam.doctor_name]
              .filter(Boolean)
              .join(' • ') || 'Registro de exame',
          timestamp: exam.performed_at || exam.requested_at || exam.created_at,
          editTo: `/exames/${exam.id}/editar`,
        });
      }

      for (const mood of moods) {
        combined.push({
          id: `mood-${mood.id}`,
          category: 'mood',
          categoryLabel: 'Humor',
          title: `Humor: ${getMoodMeta(mood.mood).label}`,
          subtitle: `Energia ${mood.energy}/5 • Ansiedade ${mood.anxiety}/5`,
          timestamp: mood.recorded_at,
          editTo: `/humor/${mood.id}/editar`,
        });
      }

      for (const sleep of sleeps) {
        combined.push({
          id: `sleep-${sleep.id}`,
          category: 'sleep',
          categoryLabel: 'Sono',
          title: `Sono: ${formatDuration(sleep.duration_minutes)}`,
          subtitle: `Qualidade ${sleep.quality}/5 • ${sleep.awakenings_count} despertares`,
          timestamp: sleep.sleep_end,
          editTo: `/sono/${sleep.id}/editar`,
        });
      }

      for (const entry of journals) {
        combined.push({
          id: `journal-${entry.id}`,
          category: 'journal',
          categoryLabel: 'Diário',
          title: entry.title,
          subtitle: entry.content,
          timestamp: entry.recorded_at,
          editTo: `/diario/${entry.id}/editar`,
        });
      }

      for (const w of weights) {
        combined.push({
          id: `weight-${w.id}`,
          category: 'physical',
          categoryLabel: 'Peso',
          title: `Peso: ${String(w.weight_kg).replace('.', ',')} kg`,
          subtitle: w.waist_cm
            ? `Cintura: ${String(w.waist_cm).replace('.', ',')} cm`
            : 'Medida corporal',
          timestamp: w.recorded_at,
          editTo: `/saude-fisica/${w.id}/editar?tipo=peso`,
        });
      }

      for (const bp of bloodPressures) {
        combined.push({
          id: `bp-${bp.id}`,
          category: 'physical',
          categoryLabel: 'Pressão arterial',
          title: `PA: ${bp.systolic}/${bp.diastolic} mmHg`,
          subtitle: bp.notes || 'Registro pressórico',
          timestamp: bp.recorded_at,
          editTo: `/saude-fisica/${bp.id}/editar?tipo=pressao`,
        });
      }

      for (const hr of heartRates) {
        combined.push({
          id: `hr-${hr.id}`,
          category: 'physical',
          categoryLabel: 'Frequência cardíaca',
          title: `FC: ${hr.bpm} bpm`,
          subtitle: hr.notes || 'Frequência registrada',
          timestamp: hr.recorded_at,
          editTo: `/saude-fisica/${hr.id}/editar?tipo=frequencia`,
        });
      }

      for (const vac of vaccines) {
        const doseText =
          vac.dose_number && vac.total_doses
            ? `Dose ${vac.dose_number} de ${vac.total_doses}`
            : vac.dose_number
              ? `Dose ${vac.dose_number}`
              : null;
        combined.push({
          id: `vac-${vac.id}`,
          category: 'vaccines',
          categoryLabel: 'Vacinação',
          title: vac.name,
          subtitle:
            [doseText, vac.manufacturer, vac.location_name]
              .filter(Boolean)
              .join(' • ') || 'Aplicação registrada',
          timestamp: vac.applied_at,
          editTo: '/ficha-clinica?secao=vacinas',
        });
      }

      // Apenas ciclos efetivamente registrados (nunca previsões)
      for (const cycle of menstrualCycles) {
        combined.push({
          id: `cycle-${cycle.id}`,
          category: 'menstrual',
          categoryLabel: 'Ciclo menstrual',
          title: 'Registro menstrual',
          subtitle:
            [
              cycle.flow_intensity
                ? `Fluxo ${FLOW_INTENSITY_LABELS[cycle.flow_intensity].toLowerCase()}`
                : null,
              cycle.end_date
                ? `Até ${format(parseISO(cycle.end_date), 'dd/MM/yyyy')}`
                : null,
              cycle.notes,
            ]
              .filter(Boolean)
              .join(' • ') || 'Início registrado',
          timestamp: cycle.start_date,
          editTo: '/minha-saude/saude-mulher',
        });
      }

      for (const rec of specializedRecords) {
        const moduleLabel =
          SPECIALIZED_MODULE_NAMES[rec.module_key] ?? 'Módulo especializado';
        const moduleRoute =
          rec.module_key === 'saude_homem'
            ? '/minha-saude/saude-homem'
            : rec.module_key === 'saude_infantil'
              ? '/minha-saude/saude-infantil'
              : rec.module_key === 'saude_idoso'
                ? '/minha-saude/saude-idoso'
                : '/minha-saude/saude-mulher';
        combined.push({
          id: `spec-${rec.id}`,
          category: 'specialized',
          categoryLabel: moduleLabel,
          title: rec.title,
          subtitle:
            [rec.value_primary, rec.notes].filter(Boolean).join(' • ') ||
            rec.record_type,
          timestamp: rec.recorded_at,
          editTo: moduleRoute,
        });
      }

      combined.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );

      setItems(combined);
      refreshNow();
    } catch (error) {
      console.error('Erro ao carregar linha do tempo:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, refreshNow]);

  useEffect(() => {
    void Promise.resolve().then(() => loadTimeline());
  }, [loadTimeline]);

  const filteredItems = useMemo(() => {
    const dayMs = 24 * 60 * 60 * 1000;

    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;

      if (exactDate) {
        const parsed = parseISO(item.timestamp);
        if (Number.isNaN(parsed.getTime())) return false;
        if (format(parsed, 'yyyy-MM-dd') !== exactDate) return false;
      } else if (periodDays !== 'all') {
        const limitMs = Number(periodDays) * dayMs;
        const itemMs = new Date(item.timestamp).getTime();
        if (Number.isNaN(itemMs) || nowMs - itemMs > limitMs) return false;
      }

      return true;
    });
  }, [items, category, periodDays, exactDate, nowMs]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-tertiary">
          Histórico cronológico
        </p>
        <h1 className="font-display text-2xl text-on-surface">
          Linha do tempo
        </h1>
        <p className="text-sm text-on-surface-variant">
          Visualize seus registros reunidos por categoria, período ou data.
        </p>
      </header>

      <div
        role="group"
        aria-label="Filtrar por categoria"
        className="ms-tabs-scroll flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible"
      >
        {CATEGORY_FILTERS.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`min-h-[44px] shrink-0 rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <section
        aria-label="Filtros de data"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-container-low p-3.5 shadow-soft"
      >
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-on-surface-variant" aria-hidden="true" />
          <label
            htmlFor="timeline-period"
            className="text-xs font-semibold text-on-surface"
          >
            Período:
          </label>
          <select
            id="timeline-period"
            value={periodDays}
            disabled={Boolean(exactDate)}
            onChange={(e) =>
              setPeriodDays(e.target.value as '7' | '30' | '90' | 'all')
            }
            className="h-11 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface disabled:opacity-50"
          >
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
            <option value="all">Todo o histórico</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="timeline-exact-date"
            className="text-xs font-semibold text-on-surface"
          >
            Data:
          </label>
          <input
            id="timeline-exact-date"
            type="date"
            value={exactDate}
            onChange={(e) => setExactDate(e.target.value)}
            className="h-11 rounded-full border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-tabular text-on-surface"
          />
          {exactDate && (
            <button
              type="button"
              onClick={() => setExactDate('')}
              className="min-h-[44px] rounded-full bg-surface-container px-3 py-1.5 text-xs font-semibold text-on-surface"
            >
              Limpar
            </button>
          )}
        </div>
      </section>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <h2 className="font-display text-lg text-on-surface">
            Nenhum registro encontrado
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Tente ajustar a categoria, o período ou a data selecionada.
          </p>
        </section>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
          {filteredItems.map((item) => {
            const meta = renderCategoryBadge(item.category);
            const IconComp = meta.icon;
            const parsedDate = parseISO(item.timestamp);
            const dateLabel = Number.isNaN(parsedDate.getTime())
              ? item.timestamp
              : format(parsedDate, "dd/MM/yyyy 'às' HH:mm", { locale: ptBR });

            return (
              <li
                key={item.id}
                className="flex items-start gap-3.5 rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${meta.cls}`}
                >
                  <IconComp className="h-5 w-5" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      {item.categoryLabel}
                    </span>
                    <span className="shrink-0 text-[11px] text-on-surface-variant font-tabular">
                      {dateLabel}
                    </span>
                  </div>

                  <p className="mt-0.5 text-sm font-semibold text-on-surface">
                    {item.title}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-on-surface-variant">
                    {item.subtitle}
                  </p>

                  {item.editTo && (
                    <div className="mt-2">
                      <Link
                        to={item.editTo}
                        className="inline-flex min-h-[44px] items-center rounded-full bg-surface-container px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-surface-container-high"
                      >
                        Ver ou editar
                      </Link>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}