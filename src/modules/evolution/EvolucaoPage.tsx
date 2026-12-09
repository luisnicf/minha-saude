import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  Moon,
  Plus,
  Smile,
  TrendingUp,
} from 'lucide-react';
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

type RangeDays = 7 | 30 | 90;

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

  const loadEvolution = useCallback(async () => {
    setLoading(true);
    try {
      const [moodList, sleepList, weightList, bpList, hrList] =
        await Promise.all([
          moodRepository.listEntries(days, activeProfileId),
          sleepRepository.listEntries(days, activeProfileId),
          physicalRepository.listWeights(activeProfileId),
          physicalRepository.listBloodPressures(activeProfileId),
          physicalRepository.listHeartRates(activeProfileId),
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
    } catch (error) {
      console.error('Erro ao carregar evolução:', error);
    } finally {
      setLoading(false);
    }
  }, [days, activeProfileId]);

  useEffect(() => {
    void loadEvolution();
  }, [loadEvolution]);

  const moodSummary = useMemo(() => {
    if (moods.length === 0) return null;
    const avgScore =
      moods.reduce((acc, m) => acc + getMoodMeta(m.mood).chartScore, 0) /
      moods.length;
    const avgEnergy =
      moods.reduce((acc, m) => acc + m.energy, 0) / moods.length;
    const avgAnxiety =
      moods.reduce((acc, m) => acc + m.anxiety, 0) / moods.length;
    return {
      count: moods.length,
      avgScore: avgScore.toFixed(1),
      avgEnergy: avgEnergy.toFixed(1),
      avgAnxiety: avgAnxiety.toFixed(1),
    };
  }, [moods]);

  const sleepSummary = useMemo(() => {
    if (sleeps.length === 0) return null;
    const avgMinutes = Math.round(
      sleeps.reduce((acc, s) => acc + s.duration_minutes, 0) / sleeps.length
    );
    const avgQuality =
      sleeps.reduce((acc, s) => acc + s.quality, 0) / sleeps.length;
    return {
      count: sleeps.length,
      avgDurationLabel: formatDuration(avgMinutes),
      avgQuality: avgQuality.toFixed(1),
    };
  }, [sleeps]);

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
        <h1 className="font-display text-2xl text-on-surface">
          Evolução
        </h1>
        <p className="text-sm text-on-surface-variant">
          Acompanhe padrões de humor, sono e medidas físicas ao longo do tempo.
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
              onClick={() => setDays(option)}
              className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-semibold font-tabular transition-colors ${ active ? 'bg-primary text-primary-foreground' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container' }`} > {option} dias </button> ); })} </div>  {loading ? ( <div className="space-y-3"> {[1, 2, 3].map((n) => ( <div key={n} className="h-28 animate-pulse rounded-xl bg-surface-container-low" /> ))} </div> ) : ( <div className="space-y-4"> {/* Humor */} <section aria-label="Panorama de humor" className="rounded-xl bg-surface-container-low p-4 shadow-soft" > <div className="flex items-center justify-between gap-2"> <div className="flex items-center gap-2.5"> <div className="flex h-10 w-10 items-center justify-center rounded-full bg-tint-lavender text-secondary"> <Smile className="h-5 w-5" aria-hidden="true" /> </div> <div> <h2 className="text-sm font-semibold text-on-surface"> Humor ({days} dias) </h2> <p className="text-xs text-on-surface-variant"> {moodSummary ? `${moodSummary.count} registro(s) no período`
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
              <div className="mt-3 grid grid-cols-3 gap-2 text-center font-tabular">
                <div className="rounded-lg bg-surface-container p-2.5">
                  <p className="text-[11px] text-on-surface-variant">Índice</p>
                  <p className="mt-0.5 text-sm font-semibold text-on-surface">
                    {moodSummary.avgScore}/5
                  </p>
                </div>
                <div className="rounded-lg bg-surface-container p-2.5">
                  <p className="text-[11px] text-on-surface-variant">Energia</p>
                  <p className="mt-0.5 text-sm font-semibold text-on-surface">
                    {moodSummary.avgEnergy}/5
                  </p>
                </div>
                <div className="rounded-lg bg-surface-container p-2.5">
                  <p className="text-[11px] text-on-surface-variant">Ansiedade</p>
                  <p className="mt-0.5 text-sm font-semibold text-on-surface">
                    {moodSummary.avgAnxiety}/5
                  </p>
                </div>
              </div>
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
            ) : (
              <p className="mt-3 text-xs text-on-surface-variant">
                Registre suas noites de sono para acompanhar a média de descanso.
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
                    Último peso: {String(weights[0].weight_kg).replace('.', ',')} kg
                  </span>
                  <span className="text-on-surface-variant">
                    {format(parseISO(weights[0].recorded_at), 'dd/MM/yyyy', {
                      locale: ptBR,
                    })}
                  </span>
                </div>
              )}

              {bloodPressures[0] && (
                <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2">
                  <span className="font-semibold text-on-surface">
                    Última PA: {bloodPressures[0].systolic}/
                    {bloodPressures[0].diastolic} mmHg
                  </span>
                  <span className="text-on-surface-variant">
                    {format(
                      parseISO(bloodPressures[0].recorded_at),
                      'dd/MM/yyyy',
                      { locale: ptBR }
                    )}
                  </span>
                </div>
              )}

              {heartRates[0] && (
                <div className="flex items-center justify-between rounded-lg bg-surface-container px-3 py-2">
                  <span className="font-semibold text-on-surface">
                    Última FC: {heartRates[0].bpm} bpm
                  </span>
                  <span className="text-on-surface-variant">
                    {format(parseISO(heartRates[0].recorded_at), 'dd/MM/yyyy', {
                      locale: ptBR,
                    })}
                  </span>
                </div>
              )}

              {!weights[0] && !bloodPressures[0] && !heartRates[0] && (
                <p className="text-xs text-on-surface-variant font-sans">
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
              Indicadores exibidos para apoio à organização pessoal e conversa em consultas. Não substituem avaliação ou diagnóstico profissional.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}