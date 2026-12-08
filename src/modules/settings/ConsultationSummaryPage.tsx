import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ArrowLeft,
  Copy,
  Check,
  Printer,
  Pill,
  Smile,
  Moon,
  Activity,
  FileText,
  Calendar,
} from 'lucide-react';
import { medicationsRepository } from '../medications/repository';
import type { Medication } from '../medications/types';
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
import { examsRepository } from '../exams/repository';
import { EXAM_STATUS_META, type ExamWithDetails } from '../exams/types';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';

function avg(values: number[]): string {
  if (values.length === 0) return '—';
  return (values.reduce((a, b) => a + b, 0) / values.length).toFixed(1);
}

export const ConsultationSummaryPage: React.FC = () => {
  const navigate = useNavigate();
  const [days, setDays] = useState<number>(30);
  const [copied, setCopied] = useState(false);

  const [activeMeds, setActiveMeds] = useState<Medication[]>([]);
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [sleeps, setSleeps] = useState<SleepEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bps, setBps] = useState<BloodPressureEntry[]>([]);
  const [hrs, setHrs] = useState<HeartRateEntry[]>([]);
  const [exams, setExams] = useState<ExamWithDetails[]>([]);
  const [upcomingApps, setUpcomingApps] = useState<AppointmentWithDetails[]>([]);

  useEffect(() => {
    async function loadSummary() {
      const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
      const [
        allMeds,
        periodMoods,
        periodSleeps,
        allWeights,
        allBps,
        allHrs,
        allExams,
        allApps,
      ] = await Promise.all([
        medicationsRepository.listMedications(),
        moodRepository.listEntries(days),
        sleepRepository.listEntries(days),
        physicalRepository.listWeights(),
        physicalRepository.listBloodPressures(),
        physicalRepository.listHeartRates(),
        examsRepository.listExams(),
        appointmentsRepository.listAppointments(),
      ]);

      setActiveMeds(allMeds.filter((m) => m.is_active));
      setMoods(periodMoods);
      setSleeps(periodSleeps);
      setWeights(allWeights.filter((w) => new Date(w.recorded_at).getTime() >= cutoff));
      setBps(allBps.filter((b) => new Date(b.recorded_at).getTime() >= cutoff));
      setHrs(allHrs.filter((h) => new Date(h.recorded_at).getTime() >= cutoff));
      setExams(allExams.slice(0, 6));
      setUpcomingApps(
        allApps
          .filter((a) => a.status === 'agendada' && new Date(a.date_time) >= new Date())
          .slice(0, 3)
      );
    }

    loadSummary();
  }, [days]);

  const avgSleepMinutes =
    sleeps.length > 0
      ? sleeps.reduce((acc, s) => acc + s.duration_minutes, 0) / sleeps.length
      : 0;

  const buildPlainTextSummary = (): string => {
    const lines: string[] = [
      `RESUMO DE SAÚDE — ÚLTIMOS ${days} DIAS`,
      `Gerado em ${format(new Date(), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}`,
      '',
      '1. MEDICAMENTOS EM USO:',
      ...(activeMeds.length > 0
        ? activeMeds.map(
            (m) =>
              `• ${m.name} (${m.dosage}) — ${m.frequency}${
                m.schedulesList.length > 0 ? ` [${m.schedulesList.join(', ')}]` : ''
              }`
          )
        : ['• Nenhum medicamento ativo cadastrado.']),
      '',
      '2. HUMOR E SONO:',
      `• Registros de humor: ${moods.length} | Energia média: ${avg(
        moods.map((m) => m.energy)
      )}/5 | Ansiedade média: ${avg(moods.map((m) => m.anxiety))}/5`,
      `• Registros de sono: ${sleeps.length} | Duração média: ${
        sleeps.length > 0 ? formatDuration(avgSleepMinutes) : '—'
      } | Qualidade média: ${avg(sleeps.map((s) => s.quality))}/5`,
      '',
      '3. SAÚDE FÍSICA:',
      `• Peso mais recente: ${
        weights[0] ? `${weights[0].weight_kg} kg (${format(new Date(weights[0].recorded_at), 'dd/MM')})` : 'Sem registro'
      }`,
      `• Pressão arterial mais recente: ${
        bps[0]
          ? `${bps[0].systolic}x${bps[0].diastolic} mmHg (${format(new Date(bps[0].recorded_at), 'dd/MM')})`
          : 'Sem registro'
      }`,
      `• Frequência cardíaca mais recente: ${
        hrs[0] ? `${hrs[0].bpm} bpm (${format(new Date(hrs[0].recorded_at), 'dd/MM')})` : 'Sem registro'
      }`,
      '',
      '4. EXAMES RECENTES:',
      ...(exams.length > 0
        ? exams.map((e) => `• ${e.name} — ${EXAM_STATUS_META[e.status].label}`)
        : ['• Nenhum exame registrado.']),
    ];

    return lines.join('\n');
  };

  const handleCopyText = async () => {
    const text = buildPlainTextSummary();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Voltar"
            className="rounded-full bg-white p-2 text-slate-600 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Resumo p/ Consulta
            </h1>
            <p className="text-xs text-slate-500">
              Síntese organizada para compartilhar
            </p>
          </div>
        </div>
      </header>

      {/* Seletor de período + Ações */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-900">
          {[7, 15, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                days === d
                  ? 'bg-white text-petrol-700 shadow-xs dark:bg-slate-800 dark:text-petrol-100'
                  : 'text-slate-500'
              }`}
            >
              {d}d
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleCopyText}
            className="flex items-center gap-1.5 rounded-xl bg-petrol-700 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-petrol-800"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copiado!' : 'Copiar texto'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Imprimir ou salvar PDF"
            className="flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-800"
          >
            <Printer className="h-3.5 w-3.5" /> PDF
          </button>
        </div>
      </div>

      {/* Cabeçalho visível na impressão */}
      <div className="rounded-card bg-petrol-700 p-4 text-white">
        <p className="text-xs uppercase tracking-wider text-petrol-100">
          Minha Saúde • Relatório de Acompanhamento
        </p>
        <h2 className="mt-1 text-lg font-bold">Período: últimos {days} dias</h2>
        <p className="text-xs text-petrol-100/90">
          Emitido em {format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
        </p>
      </div>

      {/* 1. Medicamentos Ativos */}
      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase text-petrol-700 dark:text-petrol-100">
          <Pill className="h-4 w-4" /> Medicamentos em uso ({activeMeds.length})
        </h3>
        {activeMeds.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Nenhum medicamento ativo registrado.</p>
        ) : (
          <ul className="mt-2.5 space-y-2 text-xs text-slate-700 dark:text-slate-200">
            {activeMeds.map((med) => (
              <li
                key={med.id}
                className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950"
              >
                <strong>{med.name}</strong> — {med.dosage} ({med.frequency})
                {med.schedulesList.length > 0 && (
                  <span className="block text-[11px] text-slate-500">
                    Horários: {med.schedulesList.join(', ')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Humor & Sono */}
      <div className="grid grid-cols-2 gap-3">
        <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-petrol-700 dark:text-petrol-100">
            <Smile className="h-4 w-4" /> Humor ({moods.length})
          </h3>
          <div className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <p>
              Energia média: <strong>{avg(moods.map((m) => m.energy))}/5</strong>
            </p>
            <p>
              Ansiedade média: <strong>{avg(moods.map((m) => m.anxiety))}/5</strong>
            </p>
            <p>
              Irritabilid. média:{' '}
              <strong>{avg(moods.map((m) => m.irritability))}/5</strong>
            </p>
            {moods[0] && (
              <p className="pt-1 text-[11px] text-slate-400">
                Último: {getMoodMeta(moods[0].mood).label}
              </p>
            )}
          </div>
        </section>

        <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase text-indigo-600 dark:text-indigo-300">
            <Moon className="h-4 w-4" /> Sono ({sleeps.length})
          </h3>
          <div className="mt-2.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <p>
              Média diária:{' '}
              <strong>{sleeps.length > 0 ? formatDuration(avgSleepMinutes) : '—'}</strong>
            </p>
            <p>
              Qualidade média: <strong>{avg(sleeps.map((s) => s.quality))}/5</strong>
            </p>
            {sleeps[0]?.wake_feeling && (
              <p className="pt-1 text-[11px] text-slate-400">
                Último despertar: {sleeps[0].wake_feeling}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* 3. Saúde Física */}
      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase text-rose-600 dark:text-rose-400">
          <Activity className="h-4 w-4" /> Medições Físicas ({days} dias)
        </h3>
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950">
            <p className="text-[10px] uppercase text-slate-400">Último Peso</p>
            <p className="mt-0.5 font-bold text-slate-800 dark:text-slate-100">
              {weights[0] ? `${weights[0].weight_kg} kg` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950">
            <p className="text-[10px] uppercase text-slate-400">Última PA</p>
            <p className="mt-0.5 font-bold text-slate-800 dark:text-slate-100">
              {bps[0] ? `${bps[0].systolic}×${bps[0].diastolic}` : '—'}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-950">
            <p className="text-[10px] uppercase text-slate-400">Último FC</p>
            <p className="mt-0.5 font-bold text-slate-800 dark:text-slate-100">
              {hrs[0] ? `${hrs[0].bpm} bpm` : '—'}
            </p>
          </div>
        </div>
      </section>

      {/* 4. Exames e Próximas Consultas */}
      <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase text-amber-700 dark:text-amber-300">
          <FileText className="h-4 w-4" /> Exames recentes ({exams.length})
        </h3>
        {exams.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">Nenhum exame registrado.</p>
        ) : (
          <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
            {exams.map((ex) => (
              <li key={ex.id} className="flex items-center justify-between">
                <span>{ex.name}</span>
                <span className="text-[11px] font-medium text-slate-400">
                  {EXAM_STATUS_META[ex.status].label}
                </span>
              </li>
            ))}
          </ul>
        )}

        {upcomingApps.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
            <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase text-petrol-700 dark:text-petrol-100">
              <Calendar className="h-3.5 w-3.5" /> Próximas consultas
            </h4>
            <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300">
              {upcomingApps.map((app) => (
                <li key={app.id}>
                  <strong>{app.title}</strong> —{' '}
                  {format(new Date(app.date_time), "dd/MM 'às' HH:mm")}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
};