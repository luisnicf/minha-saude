import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, Printer } from 'lucide-react';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import { medicationsRepository } from '../medications/repository';
import type { Medication } from '../medications/types';
import { examsRepository } from '../exams/repository';
import type { ExamWithDetails } from '../exams/types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';
import { sleepRepository } from '../sleep/repository';
import { formatDuration, type SleepEntry } from '../sleep/types';
import { physicalRepository } from '../physical/repository';
import type {
  BloodPressureEntry,
  HeartRateEntry,
  WeightEntry,
} from '../physical/types';

export function ConsultationSummaryPage() {
  const [loading, setLoading] = useState(true);
  const [daysRange, setDaysRange] = useState<30 | 60 | 90>(30);
  const [appointments, setAppointments] = useState<AppointmentWithDetails[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [exams, setExams] = useState<ExamWithDetails[]>([]);
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [sleeps, setSleeps] = useState<SleepEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>([]);
  const [heartRates, setHeartRates] = useState<HeartRateEntry[]>([]);
  const [issueDateLabel, setIssueDateLabel] = useState('');

  useEffect(() => {
    setIssueDateLabel(
      format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
    );
  }, []);

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [
        apptList,
        medList,
        examList,
        moodList,
        sleepList,
        weightList,
        bpList,
        hrList,
      ] = await Promise.all([
        appointmentsRepository.listAppointments(),
        medicationsRepository.listMedications(),
        examsRepository.listExams(),
        moodRepository.listEntries(daysRange),
        sleepRepository.listEntries(daysRange),
        physicalRepository.listWeights(),
        physicalRepository.listBloodPressures(),
        physicalRepository.listHeartRates(),
      ]);

      const cutoff = Date.now() - daysRange * 24 * 60 * 60 * 1000;

      setAppointments(
        apptList.filter((a) => new Date(a.date_time).getTime() >= cutoff)
      );
      setMedications(medList.filter((m) => m.is_active));
      setExams(examList.slice(0, 10));
      setMoods(moodList);
      setSleeps(sleepList);
      setWeights(
        weightList.filter((w) => new Date(w.recorded_at).getTime() >= cutoff)
      );
      setBloodPressures(
        bpList.filter((b) => new Date(b.recorded_at).getTime() >= cutoff)
      );
      setHeartRates(
        hrList.filter((h) => new Date(h.recorded_at).getTime() >= cutoff)
      );
    } catch (error) {
      console.error('Erro ao carregar resumo para consulta:', error);
    } finally {
      setLoading(false);
    }
  }, [daysRange]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <div className="flex items-center justify-between gap-2 print:hidden">
        <Link
          to="/configuracoes"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Voltar</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-soft"
        >
          <Printer className="h-4 w-4" aria-hidden="true" />
          <span>Imprimir / Salvar PDF</span>
        </button>
      </div>

      <header className="rounded-xl bg-primary p-5 text-primary-foreground shadow-soft print:bg-surface-container-lowest print:text-on-surface">
        <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
          Resumo de acompanhamento pessoal
        </p>
        <h1 className="mt-1 font-display text-2xl">
          Resumo para consulta
        </h1>
        {issueDateLabel && (
          <p className="mt-1 text-xs opacity-90 font-tabular">
            Emitido em {issueDateLabel} • Últimos {daysRange} dias
          </p>
        )}
      </header>

      <div className="flex gap-2 print:hidden">
        {([30, 60, 90] as const).map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => setDaysRange(d)}
            className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-semibold font-tabular transition-colors ${
              daysRange === d
                ? 'bg-tertiary text-tertiary-foreground'
                : 'bg-surface-container-low text-on-surface-variant'
            }`}
          >
            {d} dias
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-xl bg-surface-container-low" />
      ) : (
        <div className="space-y-4">
          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Medicamentos ativos ({medications.length})
            </h2>
            {medications.length === 0 ? (
              <p className="mt-2 text-xs text-on-surface-variant">
                Nenhum medicamento ativo registrado.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                {medications.map((m) => (
                  <li key={m.id}>
                    <strong className="text-on-surface">{m.name}</strong> — {m.dosage}
                    {m.schedulesList.length > 0 && (
                      <span className="font-tabular"> ({m.schedulesList.join(', ')})</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Consultas no período ({appointments.length})
            </h2>
            {appointments.length === 0 ? (
              <p className="mt-2 text-xs text-on-surface-variant">
                Nenhuma consulta registrada no período.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                {appointments.map((a) => (
                  <li key={a.id} className="font-tabular">
                    {format(parseISO(a.date_time), 'dd/MM/yyyy HH:mm')} —{' '}
                    <strong className="text-on-surface">{a.title}</strong> ({a.status})
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Exames recentes ({exams.length})
            </h2>
            {exams.length === 0 ? (
              <p className="mt-2 text-xs text-on-surface-variant">
                Nenhum exame registrado.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                {exams.map((e) => (
                  <li key={e.id}>
                    <strong className="text-on-surface">{e.name}</strong>
                    {e.category ? ` • ${e.category}` : ''} ({e.status})
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Humor ({moods.length} registros) e Sono ({sleeps.length} registros)
            </h2>
            <p className="mt-2 text-xs text-on-surface-variant">
              Último humor:{' '}
              {moods[0]
                ? `${getMoodMeta(moods[0].mood).label} (${format(parseISO(moods[0].recorded_at), 'dd/MM/yyyy')})`
                : 'sem registro'}
            </p>
            <p className="mt-1 text-xs text-on-surface-variant font-tabular">
              Última noite de sono:{' '}
              {sleeps[0]
                ? `${formatDuration(sleeps[0].duration_minutes)} • qualidade ${sleeps[0].quality}/5`
                : 'sem registro'}
            </p>
          </section>

          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Medidas e sinais físicos no período
            </h2>
            <p className="mt-2 text-xs text-on-surface-variant font-tabular">
              Peso: {weights.length} registro(s) • Pressão arterial: {bloodPressures.length}{' '}
              registro(s) • Frequência cardíaca: {heartRates.length} registro(s)
            </p>
          </section>

          <p className="rounded-xl bg-surface-container p-3.5 text-xs leading-relaxed text-on-surface-variant">
            Documento gerado localmente para apoio à organização pessoal e conversa com profissionais de saúde. Não substitui avaliação clínica ou diagnóstico.
          </p>
        </div>
      )}
    </div>
  );
}