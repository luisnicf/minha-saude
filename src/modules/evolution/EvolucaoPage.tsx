import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  Moon,
  Pill,
  Plus,
  Smile,
  TrendingUp,
} from 'lucide-react';
import { TrendChart } from '../../shared/components/TrendChart';
import { useProfile } from '../profile/ProfileProvider';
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
import { medicationsRepository } from '../medications/repository';
import type { MedicationLog } from '../medications/types';

type RangeDays = 7 | 30 | 90;

function formatSafeIso(iso: string, pattern: string, withLocale = false): string {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) return '--/--';
  return withLocale
    ? format(parsed, pattern, { locale: ptBR })
    : format(parsed, pattern);
}

export function EvolucaoPage() {
  const { activeProfile, activeProfileId } = useProfile();

  const [days, setDays] = useState<RangeDays>(30);
  const [loading, setLoading] = useState(true);
  const [moods, setMoods] = useState<MoodEntry[]>([]);
  const [sleeps, setSleeps] = useState<SleepEntry[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>(
    []
  );
  const [heartRates, setHeartRates] = useState<HeartRateEntry[]>([]);
  const [medLogs, setMedLogs] = useState<MedicationLog[]>([]);

  const fetchEvolution = useCallback(async () => {
    try {
      const [moodList, sleepList, weightList, bpList, hrList, logList] =
        await Promise.all([
          moodRepository.listEntries(days, activeProfileId),
          sleepRepository.listEntries(days, activeProfileId),
          physicalRepository.listWeights(activeProfileId),
          physicalRepository.listBloodPressures(activeProfileId),
          physicalRepository.listHeartRates(activeProfileId),
          medicationsRepository.listLogs(500, activeProfileId),
        ]);

      const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
      const inRange = (iso: string) => {
        const ms = new Date(iso).getTime();
        return !Number.isNaN(ms) && ms >= cutoffMs;
      };

      setMoods(moodList);
      setSleeps(sleepList);
      setWeights(weightList.filter((w) => inRange(w.recorded_at)));
      setBloodPressures(bpList.filter((b) => inRange(b.recorded_at)));
      setHeartRates(hrList.filter((h) => inRange(h.recorded_at)));
      setMedLogs(
        logList.filter((l) => inRange(l.taken_at || l.scheduled_for))
      );
    } catch (error) {
      console.error('Erro ao carregar evolução:', error);
    } finally {
      setLoading(false);
    }
  }, [days, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchEvolution());
  }, [fetchEvolution]);

  const moodSummary = useMemo(() => {
    if (moods.length === 0) return null;
    const avgScore =
      moods.reduce((acc, m) => acc + getMoodMeta(m.mood).chartScore, 0) /
      moods.length;
    const avgEnergy =
      moods.reduce((acc, m) => acc + m.energy, 0) / moods.length;
    const avgAnxiety =
      moods.reduce((acc, m) => acc + m.anxiety, 0) / moods.length;
    const chronological = [...moods].slice(0, 14).reverse();
    return {
      count: moods.length,
      avgScore: avgScore.toFixed(1).replace('.', ','),
      avgEnergy: avgEnergy.toFixed(1).replace('.', ','),
      avgAnxiety: avgAnxiety.toFixed(1).replace('.', ','),
      labels: chronological.map((m) => formatSafeIso(m.recorded_at, 'dd/MM')),
      scores: chronological.map((m) => getMoodMeta(m.mood).chartScore),
      energies: chronological.map((m) => m.energy),
      anxieties: chronological.map((m) => m.anxiety),
    };
  }, [moods]);

  const sleepSummary = useMemo(() => {
    if (sleeps.length === 0) return null;
    const avgMinutes = Math.round(
      sleeps.reduce((acc, s) => acc + s.duration_minutes, 0) / sleeps.length
    );
    const avgQuality =
      sleeps.reduce((acc, s) => acc + s.quality, 0) / sleeps.length;
    const chronological = [...sleeps].slice(0, 14).reverse();
    return {
      count: sleeps.length,
      avgDurationLabel: formatDuration(avgMinutes),
      avgQuality: avgQuality.toFixed(1).replace('.', ','),
      labels: chronological.map((s) => formatSafeIso(s.sleep_end, 'dd/MM')),
      hours: chronological.map(
        (s) => Math.round((s.duration_minutes / 60) * 10) / 10
      ),
    };
  }, [sleeps]);

  const adherenceSummary = useMemo(() => {
    if (medLogs.length === 0) return null;
    const taken = medLogs.filter((l) => l.status === 'tomado').length;
    const delayed = medLogs.filter((l) => l.status === 'adiado').length;
    const skipped = medLogs.filter((l) => l.status === 'ignorado').length;
    const rate = Math.round((taken / medLogs.length) * 100);
    return {
      total: medLogs.length,
      taken,
      delayed,
      skipped,
      rate,
    };
  }, [medLogs]);

  const weightChart = useMemo(() => {
    const chronological = [...weights].slice(0, 14).reverse();
    if (chronological.length < 2) return null;
    return {
      labels: chronological.map((w) => formatSafeIso(w.recorded_at, 'dd/MM')),
      values: chronological.map((w) => w.weight_kg),
    };
  }, [weights]);

  const bpChart = useMemo(() => {
    const chronological = [...bloodPressures].slice(0, 14).reverse();
    if (chronological.length < 2) return null;
    return {
      labels: chronological.map((b) => formatSafeIso(b.recorded_at, 'dd/MM')),
      systolic: chronological.map((b) => b.systolic),
      diastolic: chronological.map((b) => b.diastolic),
    };
  }, [bloodPressures]);

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Leituras e tendências
          </p>
          <span className="rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface-variant">
            {activeProfile?.name ?? 'Meu perfil'}
          </span>
        </div>
        <h1 className="font-display text-2xl text-on-surface">Evolução</h1>
        <p className="text-sm text-on-surface-variant">
          Acompanhe padrões de humor, sono, adesão a medicamentos e medidas
          físicas ao longo do tempo.
        </p>
      </header>

      <div
        role="group"
        aria-label="Intervalo de análise"
        className="flex gap-2"
      >
        {([7, 30, 90] as const).map((option) => {
          const active = days === option;
          return (
            <button
              key={option}
              type="button"
              onClick={() => {
                if (option === days) return;
                setLoading(true);
                setDays(option);
              }}
              className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-semibold font-tabular transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {option} dias
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Adesão a Medicamentos */}
          <section
            aria-label="Adesão a medicamentos"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-sage text-primary">
                  <Pill className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">
                    Adesão a medicamentos ({days} dias)
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    {adherenceSummary
                      ? `${adherenceSummary.total} dose(s) registrada(s)`
                      : 'Sem registros de doses no período'}
                  </p>
                </div>
              </div>

              <Link
                to="/medicamentos"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-primary hover:bg-surface-container-high"
              >
                <span>Abrir</span>
              </Link>
            </div>

            {adherenceSummary ? (
              <div className="mt-3 space-y-2.5">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${adherenceSummary.rate}%` }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center font-tabular">
                  <div className="rounded-lg bg-surface-container p-2">
                    <p className="text-[11px] text-on-surface-variant">
                      Adesão
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-primary">
                      {adherenceSummary.rate}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface-container p-2">
                    <p className="text-[11px] text-on-surface-variant">
                      Tomadas
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {adherenceSummary.taken}
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface-container p-2">
                    <p className="text-[11px] text-on-surface-variant">
                      Adiadas / Ign.
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {adherenceSummary.delayed + adherenceSummary.skipped}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs text-on-surface-variant">
                Registre suas doses diárias para acompanhar sua taxa de adesão.
              </p>
            )}
          </section>

          {/* Humor */}
          <section
            aria-label="Panorama de humor"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-lavender text-secondary">
                  <Smile className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">
                    Humor ({days} dias)
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    {moodSummary
                      ? `${moodSummary.count} registro(s) no período`
                      : 'Sem registros no período'}
                  </p>
                </div>
              </div>

              <Link
                to="/humor/novo"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-secondary hover:bg-surface-container-high"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Registrar</span>
              </Link>
            </div>

            {moodSummary ? (
              <>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center font-tabular">
                  <div className="rounded-lg bg-surface-container p-2.5">
                    <p className="text-[11px] text-on-surface-variant">
                      Índice
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {moodSummary.avgScore}/5
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface-container p-2.5">
                    <p className="text-[11px] text-on-surface-variant">
                      Energia
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {moodSummary.avgEnergy}/5
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface-container p-2.5">
                    <p className="text-[11px] text-on-surface-variant">
                      Ansiedade
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {moodSummary.avgAnxiety}/5
                    </p>
                  </div>
                </div>

                <TrendChart
                  ariaLabel="Tendência de humor, energia e ansiedade"
                  labels={moodSummary.labels}
                  minValue={1}
                  maxValue={5}
                  series={[
                    {
                      label: 'Humor',
                      colorVar: '--ms-primary',
                      values: moodSummary.scores,
                    },
                    {
                      label: 'Energia',
                      colorVar: '--ms-secondary',
                      values: moodSummary.energies,
                    },
                    {
                      label: 'Ansiedade',
                      colorVar: '--ms-coral',
                      values: moodSummary.anxieties,
                    },
                  ]}
                />
              </>
            ) : (
              <p className="mt-3 text-xs text-on-surface-variant">
                Adicione registros de humor para visualizar médias e tendências.
              </p>
            )}
          </section>

          {/* Sono */}
          <section
            aria-label="Panorama de sono"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-lavender text-secondary">
                  <Moon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">
                    Sono ({days} dias)
                  </h2>
                  <p className="text-xs text-on-surface-variant">
                    {sleepSummary
                      ? `${sleepSummary.count} noite(s) registrada(s)`
                      : 'Sem registros no período'}
                  </p>
                </div>
              </div>

              <Link
                to="/sono/novo"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-secondary hover:bg-surface-container-high"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Registrar</span>
              </Link>
            </div>

            {sleepSummary ? (
              <>
                <div className="mt-3 grid grid-cols-2 gap-2 text-center font-tabular">
                  <div className="rounded-lg bg-surface-container p-2.5">
                    <p className="text-[11px] text-on-surface-variant">
                      Duração média
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {sleepSummary.avgDurationLabel}
                    </p>
                  </div>
                  <div className="rounded-lg bg-surface-container p-2.5">
                    <p className="text-[11px] text-on-surface-variant">
                      Qualidade média
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-on-surface">
                      {sleepSummary.avgQuality}/5
                    </p>
                  </div>
                </div>

                <TrendChart
                  ariaLabel="Tendência de horas dormidas"
                  labels={sleepSummary.labels}
                  minValue={0}
                  unit="h"
                  series={[
                    {
                      label: 'Horas de sono',
                      colorVar: '--ms-secondary',
                      values: sleepSummary.hours,
                    },
                  ]}
                />
              </>
            ) : (
              <p className="mt-3 text-xs text-on-surface-variant">
                Registre suas noites de sono para acompanhar a média de
                descanso.
              </p>
            )}
          </section>

          {/* Saúde física */}
          <section
            aria-label="Panorama de saúde física"
            className="rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-coral text-coral">
                  <Activity className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-on-surface">
                    Saúde física ({days} dias)
                  </h2>
                  <p className="text-xs text-on-surface-variant font-tabular">
                    {weights.length} peso(s) • {bloodPressures.length} PA •{' '}
                    {heartRates.length} FC
                  </p>
                </div>
              </div>

              <Link
                to="/saude-fisica/novo"
                className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-surface-container px-3.5 py-2 text-xs font-semibold text-coral hover:bg-surface-container-high"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Registrar</span>
              </Link>
            </div>

            <div className="mt-3 space-y-2 text-xs font-tabular">
              {weights[0] && (
                <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2">
                  <span className="font-semibold text-on-surface">
                    Último peso:{' '}
                    {String(weights[0].weight_kg).replace('.', ',')} kg
                  </span>
                  <span className="text-on-surface-variant">
                    {formatSafeIso(weights[0].recorded_at, 'dd/MM/yyyy', true)}
                  </span>
                </div>
              )}

              {weightChart && (
                <TrendChart
                  ariaLabel="Tendência de peso corporal em kg"
                  labels={weightChart.labels}
                  unit=" kg"
                  series={[
                    {
                      label: 'Peso (kg)',
                      colorVar: '--ms-primary',
                      values: weightChart.values,
                    },
                  ]}
                />
              )}

              {bloodPressures[0] && (
                <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2">
                  <span className="font-semibold text-on-surface">
                    Última PA: {bloodPressures[0].systolic}/
                    {bloodPressures[0].diastolic} mmHg
                  </span>
                  <span className="text-on-surface-variant">
                    {formatSafeIso(
                      bloodPressures[0].recorded_at,
                      'dd/MM/yyyy',
                      true
                    )}
                  </span>
                </div>
              )}

              {bpChart && (
                <TrendChart
                  ariaLabel="Tendência de pressão arterial sistólica e diastólica"
                  labels={bpChart.labels}
                  unit=" mmHg"
                  series={[
                    {
                      label: 'Sistólica',
                      colorVar: '--ms-coral',
                      values: bpChart.systolic,
                    },
                    {
                      label: 'Diastólica',
                      colorVar: '--ms-tertiary',
                      values: bpChart.diastolic,
                    },
                  ]}
                />
              )}

              {heartRates[0] && (
                <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2">
                  <span className="font-semibold text-on-surface">
                    Última FC: {heartRates[0].bpm} bpm
                  </span>
                  <span className="text-on-surface-variant">
                    {formatSafeIso(
                      heartRates[0].recorded_at,
                      'dd/MM/yyyy',
                      true
                    )}
                  </span>
                </div>
              )}

              {!weights[0] && !bloodPressures[0] && !heartRates[0] && (
                <p className="font-sans text-xs text-on-surface-variant">
                  Nenhuma medida ou sinal físico registrado neste período.
                </p>
              )}
            </div>
          </section>

          <section
            aria-label="Acompanhamento informativo"
            className="flex items-start gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
          >
            <TrendingUp
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Indicadores exibidos para apoio à organização pessoal e conversa
              em consultas. Não substituem avaliação ou diagnóstico
              profissional.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
