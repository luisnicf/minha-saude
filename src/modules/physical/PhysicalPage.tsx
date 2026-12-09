import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  Heart,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import { physicalRepository } from './repository';
import {
  getBpReference,
  getHrReference,
  type BloodPressureEntry,
  type HeartRateEntry,
  type PhysicalMetricType,
  type WeightEntry,
} from './types';

function formatDecimalPt(val: number): string {
  return String(val).replace('.', ',');
}

export function PhysicalPage() {
  const [tab, setTab] = useState<PhysicalMetricType>('peso');
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>([]);
  const [heartRates, setHeartRates] = useState<HeartRateEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [w, bp, hr] = await Promise.all([
        physicalRepository.listWeights(),
        physicalRepository.listBloodPressures(),
        physicalRepository.listHeartRates(),
      ]);
      setWeights(w);
      setBloodPressures(bp);
      setHeartRates(hr);
    } catch (error) {
      console.error('Erro ao carregar dados de saúde física:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleDeleteWeight(id: string) {
    try {
      await physicalRepository.deleteWeight(id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao remover peso:', error);
    }
  }

  async function handleDeleteBp(id: string) {
    try {
      await physicalRepository.deleteBloodPressure(id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao remover pressão arterial:', error);
    }
  }

  async function handleDeleteHr(id: string) {
    try {
      await physicalRepository.deleteHeartRate(id);
      await loadAll();
    } catch (error) {
      console.error('Erro ao remover frequência cardíaca:', error);
    }
  }

  const latestWeight = weights[0] ?? null;
  const latestBp = bloodPressures[0] ?? null;
  const latestHr = heartRates[0] ?? null;

  const weightChartPoints = useMemo(() => {
    const slice = weights.slice(0, 7).reverse();
    if (slice.length === 0) return [];
    const values = slice.map((w) => w.weight_kg);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min;
    return slice.map((item) => {
      const pct =
        range === 0 ? 60 : Math.min(100, Math.max(20, ((item.weight_kg - min) / range) * 80 + 20));
      return { item, pct };
    });
  }, [weights]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-coral">
            Medidas e sinais
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            Saúde física
          </h1>
        </div>

        <Link
          to={`/saude-fisica/novo?tipo=${tab}`}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Registrar</span>
        </Link>
      </header>

      {/* Resumo dos últimos registros */}
      <section aria-label="Últimos registros físicos" className="grid grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-surface-container-low p-3 shadow-soft">
          <p className="text-[11px] font-semibold text-on-surface-variant">Peso</p>
          <p className="mt-1 font-display text-base text-on-surface font-tabular">
            {latestWeight ? `${formatDecimalPt(latestWeight.weight_kg)} kg` : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-surface-container-low p-3 shadow-soft">
          <p className="text-[11px] font-semibold text-on-surface-variant">Pressão</p>
          <p className="mt-1 font-display text-base text-on-surface font-tabular">
            {latestBp ? `${latestBp.systolic}×${latestBp.diastolic}` : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-surface-container-low p-3 shadow-soft">
          <p className="text-[11px] font-semibold text-on-surface-variant">Freq. card.</p>
          <p className="mt-1 font-display text-base text-on-surface font-tabular">
            {latestHr ? `${latestHr.bpm} bpm` : '—'}
          </p>
        </div>
      </section>

      {/* Seletor de métrica */}
      <div role="tablist" aria-label="Tipo de medida" className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'peso', label: 'Peso e medidas', icon: Scale },
            { id: 'pressao', label: 'Pressão arterial', icon: Activity },
            { id: 'frequencia', label: 'Frequência cardíaca', icon: Heart },
          ] as const
        ).map((item) => {
          const IconComp = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-coral text-coral-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="h-32 animate-pulse rounded-xl bg-surface-container-low" />
      ) : tab === 'peso' ? (
        <div className="space-y-4">
          {weightChartPoints.length > 1 && (
            <section
              aria-label="Evolução recente do peso"
              className="rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <h2 className="text-sm font-semibold text-on-surface">
                Evolução recente (kg)
              </h2>
              <div className="mt-4 grid grid-cols-7 gap-2 items-end h-24">
                {weightChartPoints.map(({ item, pct }) => (
                  <div key={item.id} className="flex flex-col items-center gap-1 h-full justify-end">
                    <span className="text-[10px] font-tabular text-on-surface-variant">
                      {formatDecimalPt(item.weight_kg)}
                    </span>
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-4 rounded-t-full bg-primary"
                    />
                    <span className="text-[10px] font-tabular text-on-surface-variant">
                      {format(parseISO(item.recorded_at), 'dd/MM')}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {weights.length === 0 ? (
            <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
              <p className="text-sm text-on-surface-variant">
                Nenhum registro de peso ainda.
              </p>
            </section>
          ) : (
            <ul className="space-y-2.5">
              {weights.map((w) => (
                <li
                  key={w.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
                >
                  <div>
                    <p className="font-display text-lg text-on-surface font-tabular">
                      {formatDecimalPt(w.weight_kg)} kg
                    </p>
                    <p className="text-xs text-on-surface-variant font-tabular">
                      {format(parseISO(w.recorded_at), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
                      {w.waist_cm ? ` • Cintura ${formatDecimalPt(w.waist_cm)} cm` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteWeight(w.id)}
                    aria-label="Excluir registro de peso"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : tab === 'pressao' ? (
        bloodPressures.length === 0 ? (
          <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
            <p className="text-sm text-on-surface-variant">
              Nenhum registro de pressão arterial ainda.
            </p>
          </section>
        ) : (
          <ul className="space-y-2.5">
            {bloodPressures.map((bp) => {
              const ref = getBpReference(bp.systolic, bp.diastolic);
              return (
                <li
                  key={bp.id}
                  className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-lg text-on-surface font-tabular">
                        {bp.systolic}/{bp.diastolic} mmHg
                      </p>
                      <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                        {ref.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                      {format(parseISO(bp.recorded_at), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBp(bp.id)}
                    aria-label="Excluir registro de pressão arterial"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )
      ) : heartRates.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm text-on-surface-variant">
            Nenhum registro de frequência cardíaca ainda.
          </p>
        </section>
      ) : (
        <ul className="space-y-2.5">
          {heartRates.map((hr) => {
            const ref = getHrReference(hr.bpm);
            return (
              <li
                key={hr.id}
                className="flex items-center justify-between gap-3 rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display text-lg text-on-surface font-tabular">
                      {hr.bpm} bpm
                    </p>
                    <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                      {ref.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                    {format(parseISO(hr.recorded_at), "dd/MM/yyyy 'às' HH:mm", {
                      locale: ptBR,
                    })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteHr(hr.id)}
                  aria-label="Excluir registro de frequência cardíaca"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <p className="rounded-xl bg-surface-container-low p-3.5 text-xs leading-relaxed text-on-surface-variant shadow-soft">
        As faixas exibidas servem apenas como referência informativa geral para você levar à sua equipe de saúde, sem substituir avaliação profissional.
      </p>
    </div>
  );
}