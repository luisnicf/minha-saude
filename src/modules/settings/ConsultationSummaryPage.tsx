import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, FileDown, Printer, Share2 } from 'lucide-react';
import { nativeFileService } from '../../core/storage/nativeFileService';
import { useProfile } from '../profile/ProfileProvider';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import {
  documentsRepository,
  type HealthPlanRecord,
  type VaccineRecord,
} from '../clinical/documentsRepository';
import { getLocalTodayIsoDate } from '../clinical/helpers';
import { medicationsRepository } from '../medications/repository';
import type { Medication } from '../medications/types';
import { examsRepository } from '../exams/repository';
import type { ExamWithDetails } from '../exams/types';
import { journalRepository } from '../journal/repository';
import type { JournalEntry } from '../journal/types';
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
import {
  FLOW_INTENSITY_LABELS,
  menstrualRepository,
  type MenstrualCycleRecord,
} from '../specialized/menstrualRepository';
import {
  specializedRepository,
  type SpecializedRecord,
} from '../specialized/specializedRepository';
import { filterCurrentMedications } from './medicationSummary';
import { filterAppointmentsInSummaryPeriod } from './consultationSummary';

function formatDecimalPt(val: number): string {
  return val.toFixed(1).replace('.', ',');
}

function formatSafeDate(iso: string, pattern: string): string {
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, pattern) : '--/--/----';
}

/**
 * Mantém acentuação completa do português (suportada por WinAnsi/Latin-1
 * na fonte Helvetica do jsPDF) e remove apenas caracteres fora dessa faixa
 * (como emojis) que renderizariam corrompidos no PDF.
 */
function sanitizePdfText(text: string): string {
  return text
    .replace(/\u2014/g, '-')
    .replace(/\u2013/g, '-')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export function ConsultationSummaryPage() {
  const { activeProfile, activeProfileId, modules } = useProfile();
  const isNative = nativeFileService.isNative();

  const [loading, setLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [loadedProfileId, setLoadedProfileId] = useState<string | null>(null);
  const summaryRequestRef = useRef(0);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const [daysRange, setDaysRange] = useState<30 | 60 | 90>(30);
  const [appointments, setAppointments] = useState<AppointmentWithDetails[]>(
    []
  );
  const [medications, setMedications] = useState<Medication[]>([]);
  const [exams, setExams] = useState<ExamWithDetails[]>([]);
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [sleeps, setSleeps] = useState<SleepEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>(
    []
  );
  const [heartRates, setHeartRates] = useState<HeartRateEntry[]>([]);
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [vaccines, setVaccines] = useState<VaccineRecord[]>([]);
  const [healthPlans, setHealthPlans] = useState<HealthPlanRecord[]>([]);
  const [menstrualCycles, setMenstrualCycles] = useState<MenstrualCycleRecord[]>(
    []
  );
  const [specializedRecords, setSpecializedRecords] = useState<
    SpecializedRecord[]
  >([]);
  const [issueDateLabel] = useState(() =>
    format(new Date(), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
  );

  const loadSummary = useCallback(async () => {
    const requestId = ++summaryRequestRef.current;
    setLoading(true);
    setSummaryError(null);
    setLoadedProfileId(null);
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
        journalList,
        vaccineList,
        planList,
        cycleList,
        specList,
      ] = await Promise.all([
        appointmentsRepository.listAppointments(activeProfileId),
        medicationsRepository.listMedications(activeProfileId),
        examsRepository.listExams(activeProfileId),
        moodRepository.listEntries(daysRange, activeProfileId),
        sleepRepository.listEntries(daysRange, activeProfileId),
        physicalRepository.listWeights(activeProfileId),
        physicalRepository.listBloodPressures(activeProfileId),
        physicalRepository.listHeartRates(activeProfileId),
        journalRepository.listEntries(activeProfileId),
        documentsRepository.listVaccines(activeProfileId),
        documentsRepository.listHealthPlans(activeProfileId),
        menstrualRepository.listCycles(activeProfileId),
        specializedRepository.listAllRecordsForProfile(activeProfileId),
      ]);
      if (summaryRequestRef.current !== requestId) return;

      const now = Date.now();
      const cutoff = now - daysRange * 24 * 60 * 60 * 1000;

      setAppointments(
        filterAppointmentsInSummaryPeriod(apptList, daysRange, now)
      );
      setMedications(filterCurrentMedications(medList));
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
      setJournalEntries(
        journalList
          .filter((j) => new Date(j.recorded_at).getTime() >= cutoff)
          .slice(0, 8)
      );
      setVaccines(vaccineList);
      setHealthPlans(planList);
      setMenstrualCycles(cycleList.slice(0, 6));
      setSpecializedRecords(specList.slice(0, 10));
      setLoadedProfileId(activeProfileId);
    } catch (error) {
      console.error('Erro ao carregar resumo para consulta:', error);
      if (summaryRequestRef.current === requestId) {
        setSummaryError(
          'Não foi possível carregar o resumo deste perfil. Tente novamente.'
        );
      }
    } finally {
      if (summaryRequestRef.current === requestId) {
        setLoading(false);
      }
    }
  }, [daysRange, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadSummary());
    return () => {
      summaryRequestRef.current += 1;
    };
  }, [loadSummary]);

  const physicalStats = useMemo(() => {
    const weightRange =
      weights.length > 0
        ? {
            min: Math.min(...weights.map((w) => w.weight_kg)),
            max: Math.max(...weights.map((w) => w.weight_kg)),
          }
        : null;

    const bpAvg =
      bloodPressures.length > 0
        ? {
            sys: Math.round(
              bloodPressures.reduce((acc, b) => acc + b.systolic, 0) /
                bloodPressures.length
            ),
            dia: Math.round(
              bloodPressures.reduce((acc, b) => acc + b.diastolic, 0) /
                bloodPressures.length
            ),
            minSys: Math.min(...bloodPressures.map((b) => b.systolic)),
            maxSys: Math.max(...bloodPressures.map((b) => b.systolic)),
            minDia: Math.min(...bloodPressures.map((b) => b.diastolic)),
            maxDia: Math.max(...bloodPressures.map((b) => b.diastolic)),
          }
        : null;

    const hrAvg =
      heartRates.length > 0
        ? Math.round(
            heartRates.reduce((acc, h) => acc + h.bpm, 0) / heartRates.length
          )
        : null;

    const hrRange =
      heartRates.length > 0
        ? {
            min: Math.min(...heartRates.map((h) => h.bpm)),
            max: Math.max(...heartRates.map((h) => h.bpm)),
          }
        : null;

    const avgSleepMin =
      sleeps.length > 0
        ? Math.round(
            sleeps.reduce((acc, s) => acc + s.duration_minutes, 0) /
              sleeps.length
          )
        : null;

    const avgEnergy =
      moods.length > 0
        ? formatDecimalPt(
            moods.reduce((acc, m) => acc + m.energy, 0) / moods.length
          )
        : null;

    const avgAnxiety =
      moods.length > 0
        ? formatDecimalPt(
            moods.reduce((acc, m) => acc + m.anxiety, 0) / moods.length
          )
        : null;

    return {
      weightRange,
      bpAvg,
      hrAvg,
      hrRange,
      avgSleepMin,
      avgEnergy,
      avgAnxiety,
    };
  }, [weights, bloodPressures, heartRates, sleeps, moods]);

  async function handleExportPdf() {
    setExportingPdf(true);
    setExportFeedback(null);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4' });
      const margin = 16;
      const pageWidth = doc.internal.pageSize.getWidth();
      const maxWidth = pageWidth - margin * 2;
      let y = 18;

      const ensureSpace = (needed = 12) => {
        if (y + needed > 280) {
          doc.addPage();
          y = 18;
        }
      };

      const addSectionTitle = (title: string) => {
        ensureSpace(14);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(54, 83, 60);
        doc.text(sanitizePdfText(title), margin, y);
        y += 2;
        doc.setDrawColor(194, 200, 192);
        doc.line(margin, y, pageWidth - margin, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(29, 27, 24);
      };

      const addWrappedLine = (text: string, indent = 0) => {
        const lines = doc.splitTextToSize(
          sanitizePdfText(text),
          maxWidth - indent
        ) as string[];
        for (const line of lines) {
          ensureSpace(6);
          doc.text(line, margin + indent, y);
          y += 5;
        }
      };

      // Cabeçalho
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(54, 83, 60);
      doc.text(sanitizePdfText('Minha Saúde - Resumo para Consulta'), margin, y);
      y += 7;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(66, 72, 66);
      const profileName = activeProfile?.name ?? 'Meu perfil';
      addWrappedLine(
        `Perfil: ${profileName} | Emitido em ${issueDateLabel} | Últimos ${daysRange} dias`
      );
      y += 4;

      // Medicamentos ativos
      addSectionTitle(`Medicamentos ativos (${medications.length})`);
      if (medications.length === 0) {
        addWrappedLine('Nenhum medicamento ativo registrado.');
      } else {
        for (const med of medications) {
          const sched =
            med.schedulesList.length > 0
              ? ` | Horários: ${med.schedulesList.join(', ')}`
              : '';
          addWrappedLine(
            `- ${med.name} - ${med.dosage} (${med.frequency})${sched}`,
            2
          );
        }
      }
      y += 3;

      // Consultas
      addSectionTitle(`Consultas no período (${appointments.length})`);
      if (appointments.length === 0) {
        addWrappedLine('Nenhuma consulta registrada no período.');
      } else {
        for (const appt of appointments) {
          const dtLabel = formatSafeDate(appt.date_time, 'dd/MM/yyyy HH:mm');
          addWrappedLine(
            `- ${dtLabel} - ${appt.title} (${appt.status})${appt.doctor_name ? ` | ${appt.doctor_name}` : ''}`,
            2
          );
        }
      }
      y += 3;

      // Exames
      addSectionTitle(`Exames recentes (${exams.length})`);
      if (exams.length === 0) {
        addWrappedLine('Nenhum exame registrado.');
      } else {
        for (const exam of exams) {
          const cat = exam.category ? ` | ${exam.category}` : '';
          addWrappedLine(`- ${exam.name}${cat} (${exam.status})`, 2);
        }
      }
      y += 3;

      // Humor e Sono
      addSectionTitle(
        `Humor (${moods.length} registros) e Sono (${sleeps.length} registros)`
      );
      if (moods[0]) {
        addWrappedLine(
          `Último humor: ${getMoodMeta(moods[0].mood).label} (${formatSafeDate(moods[0].recorded_at, 'dd/MM/yyyy')}) | Média energia: ${physicalStats.avgEnergy}/5 | Média ansiedade: ${physicalStats.avgAnxiety}/5`
        );
      } else {
        addWrappedLine('Humor: sem registros no período.');
      }
      if (sleeps[0]) {
        addWrappedLine(
          `Última noite de sono: ${formatDuration(sleeps[0].duration_minutes)} (qualidade ${sleeps[0].quality}/5) | Média no período: ${physicalStats.avgSleepMin ? formatDuration(physicalStats.avgSleepMin) : '-'}`
        );
      } else {
        addWrappedLine('Sono: sem registros no período.');
      }
      y += 3;

      // Medidas e sinais físicos
      addSectionTitle('Medidas e sinais físicos no período');
      addWrappedLine(
        weights[0]
          ? `Peso: ${weights.length} registro(s) | Último: ${String(weights[0].weight_kg).replace('.', ',')} kg (${formatSafeDate(weights[0].recorded_at, 'dd/MM/yyyy')})${physicalStats.weightRange ? ` | Mín/Máx: ${String(physicalStats.weightRange.min).replace('.', ',')} / ${String(physicalStats.weightRange.max).replace('.', ',')} kg` : ''}`
          : 'Peso: nenhum registro no período.'
      );
      addWrappedLine(
        bloodPressures[0]
          ? `Pressão arterial: ${bloodPressures.length} registro(s) | Última: ${bloodPressures[0].systolic}/${bloodPressures[0].diastolic} mmHg | Média: ${physicalStats.bpAvg?.sys}/${physicalStats.bpAvg?.dia} mmHg | Mín/Máx: ${physicalStats.bpAvg?.minSys}/${physicalStats.bpAvg?.minDia} a ${physicalStats.bpAvg?.maxSys}/${physicalStats.bpAvg?.maxDia} mmHg`
          : 'Pressão arterial: nenhum registro no período.'
      );
      addWrappedLine(
        heartRates[0]
          ? `Frequência cardíaca: ${heartRates.length} registro(s) | Última: ${heartRates[0].bpm} bpm | Média: ${physicalStats.hrAvg} bpm${physicalStats.hrRange ? ` | Mín/Máx: ${physicalStats.hrRange.min}/${physicalStats.hrRange.max} bpm` : ''}`
          : 'Frequência cardíaca: nenhum registro no período.'
      );
      y += 3;

      // Diário / Anotações de sintomas no período
      addSectionTitle(
        `Anotações e sintomas recentes (${journalEntries.length})`
      );
      if (journalEntries.length === 0) {
        addWrappedLine('Nenhuma anotação no diário neste período.');
      } else {
        for (const entry of journalEntries) {
          const dtLabel = formatSafeDate(entry.recorded_at, 'dd/MM/yyyy');
          const titlePart = entry.title ? `${entry.title}: ` : '';
          const excerpt =
            entry.content.length > 180
              ? `${entry.content.slice(0, 177)}...`
              : entry.content;
          addWrappedLine(`- ${dtLabel} - ${titlePart}${excerpt}`, 2);
        }
      }
      y += 5;

      // Aviso informativo
      doc.setFontSize(8.5);
      doc.setTextColor(100, 105, 100);
      addWrappedLine(
        'Documento gerado localmente pelo aplicativo Minha Saúde para apoio à organização pessoal e conversa com profissionais de saúde. Não substitui avaliação clínica ou diagnóstico.'
      );

      const pdfBlob = doc.output('blob');
      const stamp = new Date().toISOString().slice(0, 10);
      const fileName = `minha-saude-resumo-${stamp}.pdf`;

      const res = await nativeFileService.exportBinaryFile({
        fileName,
        blob: pdfBlob,
        shareTitle: 'Resumo para consulta — Minha Saúde',
        shareText: `Resumo clínico pessoal (${daysRange} dias) — ${profileName}.`,
      });

      setExportFeedback(
        res.mode === 'native-share'
          ? 'PDF gerado. Escolha o aplicativo para compartilhar ou imprimir.'
          : 'PDF salvo com sucesso.'
      );
    } catch (error) {
      console.error('Erro ao gerar PDF do resumo:', error);
      setExportFeedback('Não foi possível gerar o PDF neste momento.');
    } finally {
      setExportingPdf(false);
    }
  }

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          to="/configuracoes"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Voltar</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || exportingPdf}
            onClick={() => void handleExportPdf()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-soft disabled:opacity-60"
          >
            {isNative ? (
              <Share2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <FileDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {exportingPdf
                ? 'Gerando PDF...'
                : isNative
                  ? 'Exportar / Compartilhar PDF'
                  : 'Baixar PDF'}
            </span>
          </button>

          {!isNative && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-on-surface shadow-soft hover:bg-surface-container"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Imprimir</span>
            </button>
          )}
        </div>
      </div>

      {exportFeedback && (
        <div
          role="status"
          className="rounded-xl bg-tint-sage p-3.5 text-xs font-semibold text-success shadow-soft print:hidden"
        >
          {exportFeedback}
        </div>
      )}

      <header className="rounded-xl bg-primary p-5 text-primary-foreground shadow-soft print:bg-surface-container-lowest print:text-on-surface">
        <p className="text-xs font-semibold uppercase tracking-wider opacity-90">
          Resumo de acompanhamento pessoal • {activeProfile?.name ?? 'Meu perfil'}
        </p>
        <h1 className="mt-1 font-display text-2xl">Resumo para consulta</h1>
        <p className="mt-1 text-xs opacity-90 font-tabular">
          Emitido em {issueDateLabel} • Últimos {daysRange} dias
        </p>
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

      {summaryError ? (
        <div role="alert" className="rounded-xl bg-tint-coral p-4 text-sm text-coral">
          <p>{summaryError}</p>
          <button
            type="button"
            onClick={() => void loadSummary()}
            className="mt-3 min-h-[44px] rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            Tentar novamente
          </button>
        </div>
      ) : loading || loadedProfileId !== activeProfileId ? (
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
                    <strong className="text-on-surface">{m.name}</strong> —{' '}
                    {m.dosage} ({m.frequency})
                    {m.schedulesList.length > 0 && (
                      <span className="font-tabular">
                        {' '}
                        ({m.schedulesList.join(', ')})
                      </span>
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
                    <strong className="text-on-surface">{a.title}</strong> (
                    {a.status})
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
                ? `${getMoodMeta(moods[0].mood).label} (${format(parseISO(moods[0].recorded_at), 'dd/MM/yyyy')}) • Média energia ${physicalStats.avgEnergy}/5 • Ansiedade ${physicalStats.avgAnxiety}/5`
                : 'sem registro'}
            </p>
            <p className="mt-1 text-xs text-on-surface-variant font-tabular">
              Última noite de sono:{' '}
              {sleeps[0]
                ? `${formatDuration(sleeps[0].duration_minutes)} • qualidade ${sleeps[0].quality}/5${physicalStats.avgSleepMin ? ` • Média: ${formatDuration(physicalStats.avgSleepMin)}` : ''}`
                : 'sem registro'}
            </p>
          </section>

          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Medidas e sinais físicos no período
            </h2>
            <div className="mt-2 space-y-1 text-xs text-on-surface-variant font-tabular">
              <p>
                Peso: {weights.length} registro(s)
                {weights[0]
                  ? ` • Último: ${String(weights[0].weight_kg).replace('.', ',')} kg`
                  : ''}
                {physicalStats.weightRange
                  ? ` • Mín/Máx: ${String(physicalStats.weightRange.min).replace('.', ',')}/${String(physicalStats.weightRange.max).replace('.', ',')} kg`
                  : ''}
              </p>
              <p>
                Pressão arterial: {bloodPressures.length} registro(s)
                {bloodPressures[0]
                  ? ` • Última: ${bloodPressures[0].systolic}/${bloodPressures[0].diastolic} mmHg`
                  : ''}
                {physicalStats.bpAvg
                  ? ` • Média: ${physicalStats.bpAvg.sys}/${physicalStats.bpAvg.dia} mmHg • Mín/Máx: ${physicalStats.bpAvg.minSys}/${physicalStats.bpAvg.minDia} a ${physicalStats.bpAvg.maxSys}/${physicalStats.bpAvg.maxDia}`
                  : ''}
              </p>
              <p>
                Frequência cardíaca: {heartRates.length} registro(s)
                {heartRates[0] ? ` • Última: ${heartRates[0].bpm} bpm` : ''}
                {physicalStats.hrAvg ? ` • Média: ${physicalStats.hrAvg} bpm` : ''}
                {physicalStats.hrRange
                  ? ` • Mín/Máx: ${physicalStats.hrRange.min}/${physicalStats.hrRange.max} bpm`
                  : ''}
              </p>
            </div>
          </section>

          <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Anotações do diário no período ({journalEntries.length})
            </h2>
            {journalEntries.length === 0 ? (
              <p className="mt-2 text-xs text-on-surface-variant">
                Nenhuma anotação registrada neste período.
              </p>
            ) : (
              <ul className="mt-2.5 space-y-2 text-xs text-on-surface-variant">
                {journalEntries.map((entry) => (
                  <li key={entry.id}>
                    <span className="font-tabular font-semibold text-on-surface">
                      {formatSafeDate(entry.recorded_at, 'dd/MM/yyyy')}
                    </span>
                    {entry.title ? ` • ${entry.title}` : ''}:{' '}
                    {entry.content.length > 160
                      ? `${entry.content.slice(0, 157)}...`
                      : entry.content}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {vaccines.length > 0 && (
            <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
              <h2 className="text-sm font-semibold text-on-surface">
                Carteira de vacinação ({vaccines.length})
              </h2>
              {(() => {
                const todayStr = getLocalTodayIsoDate();
                const upcoming = vaccines
                  .filter(
                    (v) =>
                      v.next_dose_date &&
                      v.next_dose_date.slice(0, 10) >= todayStr
                  )
                  .sort((a, b) =>
                    a.next_dose_date!.localeCompare(b.next_dose_date!)
                  );
                return upcoming.length > 0 ? (
                  <p className="mt-1.5 text-xs font-semibold text-primary font-tabular">
                    Próximas doses:{' '}
                    {upcoming
                      .map(
                        (u) =>
                          `${u.name} (${formatSafeDate(u.next_dose_date!, 'dd/MM/yyyy')})`
                      )
                      .join(' • ')}
                  </p>
                ) : null;
              })()}
              <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                {vaccines.slice(0, 8).map((v) => (
                  <li key={v.id}>
                    <span className="font-tabular font-semibold text-on-surface">
                      {formatSafeDate(v.applied_at, 'dd/MM/yyyy')}
                    </span>{' '}
                    • <strong className="text-on-surface">{v.name}</strong>
                    {v.dose_number
                      ? ` (Dose ${v.dose_number}${v.total_doses ? `/${v.total_doses}` : ''})`
                      : ''}
                    {v.manufacturer ? ` • ${v.manufacturer}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {healthPlans.length > 0 && (
            <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
              <h2 className="text-sm font-semibold text-on-surface">
                Plano de saúde ({healthPlans.length})
              </h2>
              <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                {healthPlans.map((plan) => (
                  <li key={plan.id}>
                    <strong className="text-on-surface">
                      {plan.operator_name}
                    </strong>
                    {plan.plan_type ? ` (${plan.plan_type})` : ''} • Matrícula:{' '}
                    <span className="font-tabular font-semibold text-on-surface">
                      {plan.membership_number}
                    </span>
                    {plan.support_phone ? ` • Tel.: ${plan.support_phone}` : ''}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {menstrualCycles.length > 0 &&
            modules.some(
              (m) =>
                (m.module_key === 'saude_mulher' ||
                  m.module_key === 'saude_feminina_masculina') &&
                m.enabled
            ) && (
              <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
                <h2 className="text-sm font-semibold text-on-surface">
                  Histórico menstrual registrado ({menstrualCycles.length})
                </h2>
                <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                  {menstrualCycles.map((c) => (
                    <li key={c.id}>
                      <span className="font-tabular font-semibold text-on-surface">
                        {formatSafeDate(c.start_date, 'dd/MM/yyyy')}
                        {c.end_date
                          ? ` a ${formatSafeDate(c.end_date, 'dd/MM/yyyy')}`
                          : ''}
                      </span>
                      {c.flow_intensity
                        ? ` • Fluxo ${FLOW_INTENSITY_LABELS[c.flow_intensity].toLowerCase()}`
                        : ''}
                      {c.notes ? ` • ${c.notes}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            )}

          {(() => {
            const enabledKeys = new Set(
              modules.filter((m) => m.enabled).map((m) => m.module_key)
            );
            const activeSpec = specializedRecords.filter((r) =>
              enabledKeys.has(r.module_key)
            );
            if (activeSpec.length === 0) return null;
            const modNames: Record<string, string> = {
              saude_mulher: 'Saúde da Mulher',
              saude_homem: 'Saúde do Homem',
              saude_infantil: 'Saúde da Criança',
              saude_idoso: 'Saúde do Idoso',
            };
            return (
              <section className="rounded-xl bg-surface-container-low p-4 shadow-soft">
                <h2 className="text-sm font-semibold text-on-surface">
                  Acompanhamento especializado ({activeSpec.length})
                </h2>
                <ul className="mt-2.5 space-y-1.5 text-xs text-on-surface-variant">
                  {activeSpec.map((rec) => (
                    <li key={rec.id}>
                      <span className="font-tabular font-semibold text-on-surface">
                        {formatSafeDate(rec.recorded_at, 'dd/MM/yyyy')}
                      </span>{' '}
                      • [{modNames[rec.module_key] ?? rec.module_key}]{' '}
                      <strong className="text-on-surface">{rec.title}</strong>
                      {rec.value_primary ? ` — ${rec.value_primary}` : ''}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })()}

          <p className="rounded-xl bg-surface-container p-3.5 text-xs leading-relaxed text-on-surface-variant">
            Documento gerado localmente para apoio à organização pessoal e
            conversa com profissionais de saúde. Não substitui avaliação clínica
            ou diagnóstico.
          </p>
        </div>
      )}
    </div>
  );
}
