import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isValid,
  parseISO,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Heart,
  Info,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '../../shared/components/Modal';
import { TrendChart } from '../../shared/components/TrendChart';
import { useProfile } from '../profile/ProfileProvider';
import {
  computeMenstrualEstimates,
  CRAMPS_LEVEL_LABELS,
  EMOTIONAL_SYMPTOM_OPTIONS,
  FLOW_INTENSITY_LABELS,
  menstrualRepository,
  PHYSICAL_SYMPTOM_OPTIONS,
  type CrampsLevel,
  type FlowIntensity,
  type MenstrualCycleRecord,
} from './menstrualRepository';
import {
  getMenstrualDaySummary,
  resolveBackNavigationTarget,
} from './navigationHelpers';

function formatBrDate(iso?: string | null): string {
  if (!iso) return '--/--/----';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : iso;
}

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

export function WomensHealthView() {
  const navigate = useNavigate();
  const { activeProfile, activeProfileId, modules, setModuleEnabled } =
    useProfile();
  const isEnabled = modules.some(
    (m) =>
      (m.module_key === 'saude_mulher' ||
        m.module_key === 'saude_feminina_masculina') &&
      m.enabled
  );

  const [cycles, setCycles] = useState<MenstrualCycleRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [calendarMonth, setCalendarMonth] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  function handleBack() {
    const idx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof (window.history.state as { idx?: unknown }).idx === 'number'
        ? (window.history.state as { idx: number }).idx
        : 0;
    const target = resolveBackNavigationTarget(idx, '/perfil');
    if (target === 'back') {
      navigate(-1);
    } else {
      navigate(target, { replace: true });
    }
  }

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MenstrualCycleRecord | null>(null);
  const [startDate, setStartDate] = useState(() =>
    format(new Date(), 'yyyy-MM-dd')
  );
  const [endDate, setEndDate] = useState('');
  const [flowIntensity, setFlowIntensity] = useState<string>('moderado');
  const [crampsLevel, setCrampsLevel] = useState<string>('nenhuma');
  const [physicalSymptoms, setPhysicalSymptoms] = useState<string[]>([]);
  const [emotionalSymptoms, setEmotionalSymptoms] = useState<string[]>([]);
  const [moodChanges, setMoodChanges] = useState('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] =
    useState<MenstrualCycleRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCycles = useCallback(async () => {
    setLoading(true);
    try {
      const list = await menstrualRepository.listCycles(activeProfileId);
      setCycles(list);
    } catch {
      setErrorMsg('Não foi possível carregar o histórico menstrual.');
    } finally {
      setLoading(false);
    }
  }, [activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadCycles());
  }, [loadCycles]);

  const estimates = useMemo(() => computeMenstrualEstimates(cycles), [cycles]);

  // Conjuntos de datas para renderizar o calendário mensal
  const calendarDaySets = useMemo(() => {
    const periodDays = new Set<string>();
    for (const c of cycles) {
      const start = parseISO(c.start_date);
      if (!isValid(start)) continue;
      const end =
        c.end_date && isValid(parseISO(c.end_date))
          ? parseISO(c.end_date)
          : addDays(start, (estimates.averageFlowDays ?? 5) - 1);
      if (end >= start && differenceInCalendarDays(end, start) <= 20) {
        for (const d of eachDayOfInterval({ start, end })) {
          periodDays.add(format(d, 'yyyy-MM-dd'));
        }
      } else {
        periodDays.add(c.start_date.slice(0, 10));
      }
    }

    const predictedPeriodDays = new Set<string>();
    if (estimates.nextPeriodEstimate) {
      const predStart = parseISO(estimates.nextPeriodEstimate);
      if (isValid(predStart)) {
        const flowLen = estimates.averageFlowDays ?? 5;
        for (let i = 0; i < flowLen; i += 1) {
          predictedPeriodDays.add(format(addDays(predStart, i), 'yyyy-MM-dd'));
        }
      }
    }

    const fertileDays = new Set<string>();
    if (estimates.fertileWindowStart && estimates.fertileWindowEnd) {
      const fs = parseISO(estimates.fertileWindowStart);
      const fe = parseISO(estimates.fertileWindowEnd);
      if (isValid(fs) && isValid(fe) && fe >= fs) {
        for (const d of eachDayOfInterval({ start: fs, end: fe })) {
          fertileDays.add(format(d, 'yyyy-MM-dd'));
        }
      }
    }

    return {
      periodDays,
      predictedPeriodDays,
      fertileDays,
      ovulationDay: estimates.ovulationEstimate,
    };
  }, [cycles, estimates]);

  const monthDays = useMemo(() => {
    const start = startOfMonth(calendarMonth);
    const end = endOfMonth(calendarMonth);
    const leadingBlanks = getDay(start);
    const days = eachDayOfInterval({ start, end });
    return { leadingBlanks, days };
  }, [calendarMonth]);

  const symptomFrequency = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of cycles) {
      for (const s of [...c.physical_symptoms, ...c.emotional_symptoms]) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [cycles]);

  const selectedDaySummary = useMemo(() => {
    if (!selectedDate) return null;
    return getMenstrualDaySummary(selectedDate, cycles, estimates);
  }, [selectedDate, cycles, estimates]);

  const hasInsightsColumn =
    estimates.cycleIntervals.length >= 2 || symptomFrequency.length > 0;

  function resetForm() {
    setEditing(null);
    setStartDate(format(new Date(), 'yyyy-MM-dd'));
    setEndDate('');
    setFlowIntensity('moderado');
    setCrampsLevel('nenhuma');
    setPhysicalSymptoms([]);
    setEmotionalSymptoms([]);
    setMoodChanges('');
    setNotes('');
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(item: MenstrualCycleRecord) {
    setEditing(item);
    setStartDate(item.start_date.slice(0, 10));
    setEndDate(item.end_date ? item.end_date.slice(0, 10) : '');
    setFlowIntensity(item.flow_intensity ?? '');
    setCrampsLevel(item.cramps_level ?? '');
    setPhysicalSymptoms(item.physical_symptoms);
    setEmotionalSymptoms(item.emotional_symptoms);
    setMoodChanges(item.mood_changes ?? '');
    setNotes(item.notes ?? '');
    setFeedback(null);
    setErrorMsg(null);
    setShowForm(true);
  }

  function toggleChip(list: string[], setList: (v: string[]) => void, value: string) {
    setList(
      list.includes(value) ? list.filter((i) => i !== value) : [...list, value]
    );
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    setSaving(true);
    try {
      const payload = {
        profile_id: activeProfileId,
        start_date: startDate,
        end_date: endDate || null,
        flow_intensity: (flowIntensity || null) as FlowIntensity | null,
        cramps_level: (crampsLevel || null) as CrampsLevel | null,
        physical_symptoms: physicalSymptoms,
        emotional_symptoms: emotionalSymptoms,
        mood_changes: moodChanges.trim() || null,
        notes: notes.trim() || null,
      };
      if (editing) {
        await menstrualRepository.updateCycle(editing.id, payload);
        setFeedback('Registro menstrual atualizado.');
      } else {
        await menstrualRepository.createCycle(payload);
        setFeedback('Registro menstrual salvo.');
      }
      setShowForm(false);
      resetForm();
      await loadCycles();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar o ciclo.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await menstrualRepository.deleteCycle(deleteTarget.id, activeProfileId);
      setDeleteTarget(null);
      setFeedback('Registro menstrual excluído.');
      await loadCycles();
    } catch {
      setErrorMsg('Não foi possível excluir o registro.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5 px-4 pt-4 pb-10 sm:px-5">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="ms-glass-subtle inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-lowest/90"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar</span>
          </button>

          <span className="rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-on-surface-variant">
            {activeProfile?.name ?? 'Perfil'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-tint-coral text-coral">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="font-display text-2xl text-on-surface">
                Saúde da Mulher
              </h1>
              <p className="text-xs text-on-surface-variant">
                Calendário menstrual, histórico do ciclo, sintomas e estimativas.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openNew}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Registrar menstruação</span>
          </button>
        </div>
      </header>

      {!isEnabled && (
        <section className="ms-glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <p className="text-xs text-on-surface-variant">
            Este módulo está desativado para o perfil atual. Seus registros
            continuam preservados.
          </p>
          <button
            type="button"
            onClick={() => void setModuleEnabled('saude_mulher', true)}
            className="min-h-[40px] rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            Ativar módulo
          </button>
        </section>
      )}

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-tint-sage p-3 text-xs font-semibold text-success shadow-soft"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral p-3 text-xs font-semibold text-coral shadow-soft"
        >
          {errorMsg}
        </div>
      )}

      {/* Formulário de Registro Menstrual */}
      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="ms-glass-card space-y-4 rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-on-surface">
              {editing ? 'Editar registro menstrual' : 'Novo registro menstrual'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="Fechar formulário"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface-variant"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mc-start"
                className="block text-xs font-semibold text-on-surface"
              >
                Data de início *
              </label>
              <input
                id="mc-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="mc-end"
                className="block text-xs font-semibold text-on-surface"
              >
                Data de término (opcional)
              </label>
              <input
                id="mc-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="mc-flow"
                className="block text-xs font-semibold text-on-surface"
              >
                Intensidade do fluxo
              </label>
              <select
                id="mc-flow"
                value={flowIntensity}
                onChange={(e) => setFlowIntensity(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Não informar</option>
                {(Object.keys(FLOW_INTENSITY_LABELS) as FlowIntensity[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {FLOW_INTENSITY_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="mc-cramps"
                className="block text-xs font-semibold text-on-surface"
              >
                Cólicas
              </label>
              <select
                id="mc-cramps"
                value={crampsLevel}
                onChange={(e) => setCrampsLevel(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Não informar</option>
                {(Object.keys(CRAMPS_LEVEL_LABELS) as CrampsLevel[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {CRAMPS_LEVEL_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-on-surface">
              Sintomas físicos (opcional)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {PHYSICAL_SYMPTOM_OPTIONS.map((sym) => {
                const active = physicalSymptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      toggleChip(physicalSymptoms, setPhysicalSymptoms, sym)
                    }
                    className={`min-h-[34px] rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-on-surface">
              Sintomas emocionais (opcional)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONAL_SYMPTOM_OPTIONS.map((sym) => {
                const active = emotionalSymptoms.includes(sym);
                return (
                  <button
                    key={sym}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      toggleChip(emotionalSymptoms, setEmotionalSymptoms, sym)
                    }
                    className={`min-h-[34px] rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-secondary text-secondary-foreground'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                    }`}
                  >
                    {sym}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mc-mood"
                className="block text-xs font-semibold text-on-surface"
              >
                Alterações de humor (opcional)
              </label>
              <input
                id="mc-mood"
                type="text"
                value={moodChanges}
                onChange={(e) => setMoodChanges(e.target.value)}
                placeholder="Ex.: Mais sensível nos dois primeiros dias"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="mc-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações pessoais
              </label>
              <input
                id="mc-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anotações livres sobre o ciclo"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar registro'}
            </button>
          </div>
        </form>
      )}

      {/* Resumo e Estimativas */}
      {cycles.length > 0 && (
        <section aria-label="Resumo e estimativas do ciclo" className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 font-tabular">
            <div className="ms-glass-card rounded-2xl p-3">
              <p className="text-[10px] font-sans uppercase tracking-wider text-on-surface-variant">
                Próxima previsão
              </p>
              <p className="mt-1 text-sm font-semibold text-coral">
                {formatBrDate(estimates.nextPeriodEstimate)}
              </p>
            </div>

            <div className="ms-glass-card rounded-2xl p-3">
              <p className="text-[10px] font-sans uppercase tracking-wider text-on-surface-variant">
                Ciclo médio
              </p>
              <p className="mt-1 text-sm font-semibold text-on-surface">
                {estimates.averageCycleLength
                  ? `${estimates.averageCycleLength} dias`
                  : 'Ref. 28 dias'}
              </p>
              {estimates.cycleVariationDays !== null && (
                <p className="text-[10px] text-on-surface-variant">
                  Variação: ±{estimates.cycleVariationDays}d
                </p>
              )}
            </div>

            <div className="ms-glass-card rounded-2xl p-3">
              <p className="text-[10px] font-sans uppercase tracking-wider text-on-surface-variant">
                Janela fértil (est.)
              </p>
              <p className="mt-1 text-xs font-semibold text-secondary">
                {estimates.fertileWindowStart && estimates.fertileWindowEnd
                  ? `${formatBrDate(estimates.fertileWindowStart).slice(0, 5)} a ${formatBrDate(estimates.fertileWindowEnd).slice(0, 5)}`
                  : '--'}
              </p>
            </div>

            <div className="ms-glass-card rounded-2xl p-3">
              <p className="text-[10px] font-sans uppercase tracking-wider text-on-surface-variant">
                Ovulação (est.)
              </p>
              <p className="mt-1 text-sm font-semibold text-primary">
                {formatBrDate(estimates.ovulationEstimate)}
              </p>
            </div>
          </div>

          <div
            role="note"
            className="flex items-start gap-2 rounded-xl bg-surface-container/75 px-3.5 py-2.5 text-[11px] leading-relaxed text-on-surface-variant"
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
            <span>
              As datas acima são <strong>estimativas informativas</strong>{' '}
              baseadas no seu histórico. Elas não confirmam ovulação, não
              garantem fertilidade e <strong>não devem ser utilizadas como método contraceptivo</strong>.
            </span>
          </div>
        </section>
      )}

      {/* Calendário Menstrual + Gráfico/Sintomas em grade responsiva desktop */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          hasInsightsColumn ? 'lg:grid-cols-12 lg:items-start' : ''
        }`}
      >
        <section
          aria-label="Calendário menstrual"
          className={`ms-glass-card space-y-3 rounded-2xl p-4 ${
            hasInsightsColumn ? 'lg:col-span-7' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-primary" aria-hidden="true" />
              <h2 className="text-sm font-semibold capitalize text-on-surface">
                {format(calendarMonth, "MMMM 'de' yyyy", { locale: ptBR })}
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCalendarMonth((m) => subMonths(m, 1))}
                aria-label="Mês anterior"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setCalendarMonth((m) => addMonths(m, 1))}
                aria-label="Próximo mês"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-container text-on-surface hover:bg-surface-container-high"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-on-surface-variant">
            {WEEKDAYS.map((wd, idx) => (
              <span key={idx} className="py-1">
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 font-tabular text-xs">
            {Array.from({ length: monthDays.leadingBlanks }).map((_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {monthDays.days.map((day) => {
              const iso = format(day, 'yyyy-MM-dd');
              const isPeriod = calendarDaySets.periodDays.has(iso);
              const isPredicted =
                !isPeriod && calendarDaySets.predictedPeriodDays.has(iso);
              const isOvulation =
                !isPeriod && calendarDaySets.ovulationDay === iso;
              const isFertile =
                !isPeriod &&
                !isOvulation &&
                calendarDaySets.fertileDays.has(iso);
              const isSelected = selectedDate === iso;

              let cellClass = 'bg-surface-container/45 text-on-surface';
              if (isPeriod) {
                cellClass = 'bg-coral text-coral-foreground font-semibold';
              } else if (isPredicted) {
                cellClass =
                  'border border-dashed border-coral bg-tint-coral/70 text-coral font-semibold';
              } else if (isOvulation) {
                cellClass = 'bg-primary text-primary-foreground font-semibold';
              } else if (isFertile) {
                cellClass = 'bg-tint-lavender text-secondary font-semibold';
              }

              return (
                <button
                  key={iso}
                  type="button"
                  aria-pressed={isSelected}
                  aria-label={`Dia ${format(day, 'dd/MM/yyyy')}${isPeriod ? ' (registro menstrual)' : ''}`}
                  onClick={() =>
                    setSelectedDate((prev) => (prev === iso ? null : iso))
                  }
                  className={`flex h-9 items-center justify-center rounded-xl transition-all hover:opacity-90 ${cellClass} ${
                    isSelected ? 'ring-2 ring-primary ring-offset-1' : ''
                  }`}
                >
                  {format(day, 'd')}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-3 pt-1 text-[11px] text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-coral" />
              Menstruação
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-dashed border-coral bg-tint-coral" />
              Previsão
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-tint-lavender ring-1 ring-secondary/40" />
              Janela fértil (est.)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
              Ovulação (est.)
            </span>
          </div>

          {/* Resumo rápido ao tocar em um dia */}
          {selectedDaySummary && (
            <div
              role="region"
              aria-label={`Resumo do dia ${formatBrDate(selectedDaySummary.dateIso)}`}
              className="mt-2 space-y-2 rounded-xl border border-outline-variant/40 bg-surface-container/75 p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="font-tabular font-semibold text-on-surface">
                  {formatBrDate(selectedDaySummary.dateIso)}
                </p>
                <button
                  type="button"
                  onClick={() => setSelectedDate(null)}
                  aria-label="Fechar resumo do dia"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface-variant hover:text-on-surface"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {selectedDaySummary.recordedCycles.length > 0 ? (
                <ul className="space-y-2">
                  {selectedDaySummary.recordedCycles.map((rc) => (
                    <li key={rc.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-coral">
                          Registro menstrual salvo
                        </span>
                        <button
                          type="button"
                          onClick={() => openEdit(rc)}
                          className="rounded-full bg-surface-container-lowest px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-surface-container-high"
                        >
                          Editar
                        </button>
                      </div>
                      <p className="text-on-surface-variant">
                        {[
                          rc.flow_intensity
                            ? `Fluxo ${FLOW_INTENSITY_LABELS[rc.flow_intensity].toLowerCase()}`
                            : null,
                          rc.cramps_level
                            ? `Cólicas: ${CRAMPS_LEVEL_LABELS[rc.cramps_level].toLowerCase()}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' • ') || 'Período registrado'}
                      </p>
                      {(rc.physical_symptoms.length > 0 ||
                        rc.emotional_symptoms.length > 0) && (
                        <p className="text-[11px] text-on-surface-variant">
                          Sintomas:{' '}
                          {[
                            ...rc.physical_symptoms,
                            ...rc.emotional_symptoms,
                          ].join(', ')}
                        </p>
                      )}
                      {(rc.mood_changes || rc.notes) && (
                        <p className="text-[11px] text-on-surface-variant">
                          {[rc.mood_changes, rc.notes]
                            .filter(Boolean)
                            .join(' • ')}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="space-y-1 text-on-surface-variant">
                  <p>Nenhum registro menstrual salvo nesta data.</p>
                  {selectedDaySummary.estimateKind && (
                    <p className="text-[11px] text-primary">
                      Previsão informativa (não é um registro confirmado):{' '}
                      {selectedDaySummary.estimateKind === 'next_period'
                        ? 'próxima menstruação estimada.'
                        : selectedDaySummary.estimateKind === 'ovulation'
                          ? 'dia estimado de ovulação.'
                          : 'janela fértil estimada.'}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {hasInsightsColumn && (
          <div className="space-y-4 lg:col-span-5">
            {/* Gráfico de duração e variação dos ciclos */}
            {estimates.cycleIntervals.length >= 2 && (
              <section className="ms-glass-card rounded-2xl p-4">
                <h2 className="text-sm font-semibold text-on-surface">
                  Duração e variação dos ciclos
                </h2>
                <TrendChart
                  ariaLabel="Duração dos ciclos menstruais em dias"
                  labels={estimates.cycleIntervals.map((item) =>
                    formatBrDate(item.startDate).slice(0, 5)
                  )}
                  unit=" d"
                  series={[
                    {
                      label: 'Duração do ciclo (dias)',
                      colorVar: '--ms-coral',
                      values: estimates.cycleIntervals.map(
                        (item) => item.lengthDays
                      ),
                    },
                  ]}
                />
              </section>
            )}

            {/* Sintomas mais registrados */}
            {symptomFrequency.length > 0 && (
              <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
                <h2 className="text-sm font-semibold text-on-surface">
                  Sintomas frequentes no histórico
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {symptomFrequency.map(([label, count]) => (
                    <span
                      key={label}
                      className="rounded-full bg-surface-container px-3 py-1 text-xs font-medium text-on-surface"
                    >
                      {label}{' '}
                      <strong className="font-tabular text-primary">
                        ({count})
                      </strong>
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Histórico cronológico dos ciclos */}
      <section aria-label="Histórico de ciclos" className="space-y-2.5">
        <h2 className="text-sm font-semibold text-on-surface">
          Histórico de menstruações ({cycles.length})
        </h2>

        {loading ? (
          <div className="ms-glass-card h-24 animate-pulse rounded-2xl" />
        ) : cycles.length === 0 ? (
          <div className="ms-glass-subtle rounded-2xl p-5 text-center text-xs text-on-surface-variant">
            Nenhum ciclo registrado ainda. Toque em &ldquo;Registrar
            menstruação&rdquo; para acompanhar seu calendário, sintomas e
            previsões.
          </div>
        ) : (
          <ul
            className={`grid grid-cols-1 gap-2.5 ${
              cycles.length > 1 ? 'md:grid-cols-2' : ''
            }`}
          >
            {cycles.map((c) => {
              const flowDays =
                c.end_date && isValid(parseISO(c.end_date))
                  ? differenceInCalendarDays(
                      parseISO(c.end_date),
                      parseISO(c.start_date)
                    ) + 1
                  : null;
              return (
                <li
                  key={c.id}
                  className="ms-glass-card space-y-2 rounded-2xl p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-tabular text-sm font-semibold text-on-surface">
                        {formatBrDate(c.start_date)}
                        {c.end_date ? ` até ${formatBrDate(c.end_date)}` : ''}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {[
                          flowDays ? `${flowDays} dia(s) de fluxo` : null,
                          c.flow_intensity
                            ? `Fluxo ${FLOW_INTENSITY_LABELS[c.flow_intensity].toLowerCase()}`
                            : null,
                          c.cramps_level
                            ? `Cólicas: ${CRAMPS_LEVEL_LABELS[c.cramps_level].toLowerCase()}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' • ') || 'Registro salvo'}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        aria-label="Editar ciclo"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        aria-label="Excluir ciclo"
                        className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {(c.physical_symptoms.length > 0 ||
                    c.emotional_symptoms.length > 0) && (
                    <div className="flex flex-wrap gap-1">
                      {c.physical_symptoms.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-tint-coral/60 px-2.5 py-0.5 text-[11px] font-medium text-coral"
                        >
                          {s}
                        </span>
                      ))}
                      {c.emotional_symptoms.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-tint-lavender px-2.5 py-0.5 text-[11px] font-medium text-secondary"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  )}

                  {(c.mood_changes || c.notes) && (
                    <p className="text-xs text-on-surface-variant">
                      {[c.mood_changes, c.notes].filter(Boolean).join(' • ')}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        preventClose={deleting}
        panelClassName="max-w-sm"
        ariaLabel="Confirmar exclusão do registro menstrual"
      >
        {deleteTarget && (
          <div>
            <h3 className="font-display text-lg text-on-surface">
              Excluir registro?
            </h3>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              O registro iniciado em {formatBrDate(deleteTarget.start_date)} será
              removido do seu histórico.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-xs font-semibold text-coral-foreground disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
