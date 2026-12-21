import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  Edit3,
  Heart,
  Plus,
  Scale,
  Trash2,
} from 'lucide-react';
import { ActiveProfileBadge } from '../../shared/components/ActiveProfileBadge';
import { Modal } from '../../shared/components/Modal';
import { useProfile } from '../profile/ProfileProvider';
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

interface DeleteTarget {
  type: PhysicalMetricType;
  id: string;
  label: string;
}

export function PhysicalPage() {
  const { activeProfileId } = useProfile();
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('tipo');
  const initialTab: PhysicalMetricType =
    initialParam === 'pressao' || initialParam === 'frequencia'
      ? initialParam
      : 'peso';

  const [tab, setTab] = useState<PhysicalMetricType>(initialTab);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>(
    []
  );
  const [heartRates, setHeartRates] = useState<HeartRateEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [w, bp, hr] = await Promise.all([
        physicalRepository.listWeights(activeProfileId),
        physicalRepository.listBloodPressures(activeProfileId),
        physicalRepository.listHeartRates(activeProfileId),
      ]);
      setWeights(w);
      setBloodPressures(bp);
      setHeartRates(hr);
    } catch (error) {
      console.error('Erro ao carregar dados de saúde física:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadAll());
  }, [loadAll]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.type === 'peso') {
        await physicalRepository.deleteWeight(deleteTarget.id);
      } else if (deleteTarget.type === 'pressao') {
        await physicalRepository.deleteBloodPressure(deleteTarget.id);
      } else {
        await physicalRepository.deleteHeartRate(deleteTarget.id);
      }
      setDeleteTarget(null);
      await loadAll();
    } catch (error) {
      console.error('Erro ao remover registro físico:', error);
    } finally {
      setDeleting(false);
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
        range === 0
          ? 65
          : Math.min(
              96,
              Math.max(40, ((item.weight_kg - min) / range) * 56 + 40)
            );
      return { item, pct };
    });
  }, [weights]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-coral">
              Medidas e sinais
            </p>
            <ActiveProfileBadge />
          </div>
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
      <section
        aria-label="Últimos registros físicos"
        className="grid grid-cols-3 gap-2.5"
      >
        <div className="rounded-xl bg-surface-container-low p-3 shadow-soft">
          <p className="text-[11px] font-semibold text-on-surface-variant">
            Peso
          </p>
          <p className="mt-1 font-display text-base text-on-surface font-tabular">
            {latestWeight ? `${formatDecimalPt(latestWeight.weight_kg)} kg` : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-surface-container-low p-3 shadow-soft">
          <p className="text-[11px] font-semibold text-on-surface-variant">
            Pressão
          </p>
          <p className="mt-1 font-display text-base text-on-surface font-tabular">
            {latestBp ? `${latestBp.systolic}×${latestBp.diastolic}` : '—'}
          </p>
        </div>

        <div className="rounded-xl bg-surface-container-low p-3 shadow-soft">
          <p className="text-[11px] font-semibold text-on-surface-variant">
            Freq. card.
          </p>
          <p className="mt-1 font-display text-base text-on-surface font-tabular">
            {latestHr ? `${latestHr.bpm} bpm` : '—'}
          </p>
        </div>
      </section>

      {/* Seletor de métrica */}
      <div
        role="tablist"
        aria-label="Tipo de medida"
        className="ms-tabs-scroll flex flex-wrap gap-2 pb-1"
      >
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
              <div className="mt-4 flex h-28 items-end justify-around gap-3">
                {weightChartPoints.map(({ item, pct }) => (
                  <div
                    key={item.id}
                    className="flex h-full min-w-[44px] flex-1 max-w-[72px] flex-col items-center justify-end gap-1"
                  >
                    <span className="text-[10px] font-tabular text-on-surface-variant">
                      {formatDecimalPt(item.weight_kg)}
                    </span>
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-5 rounded-t-full bg-primary transition-all"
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
              {weights.map((w) => {
                const extraChips: string[] = [];
                if (w.waist_cm !== null && w.waist_cm !== undefined) {
                  extraChips.push(`Cintura ${formatDecimalPt(w.waist_cm)} cm`);
                }
                if (
                  w.measurementsParsed.hip_cm !== null &&
                  w.measurementsParsed.hip_cm !== undefined
                ) {
                  extraChips.push(
                    `Quadril ${formatDecimalPt(w.measurementsParsed.hip_cm)} cm`
                  );
                }
                if (
                  w.measurementsParsed.chest_cm !== null &&
                  w.measurementsParsed.chest_cm !== undefined
                ) {
                  extraChips.push(
                    `Tórax/busto ${formatDecimalPt(w.measurementsParsed.chest_cm)} cm`
                  );
                }
                if (
                  w.measurementsParsed.arm_cm !== null &&
                  w.measurementsParsed.arm_cm !== undefined
                ) {
                  extraChips.push(
                    `Braço ${formatDecimalPt(w.measurementsParsed.arm_cm)} cm`
                  );
                }

                return (
                  <li
                    key={w.id}
                    className="rounded-xl bg-surface-container-low p-4 shadow-soft"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-display text-lg text-on-surface font-tabular">
                          {formatDecimalPt(w.weight_kg)} kg
                        </p>
                        <p className="text-xs text-on-surface-variant font-tabular">
                          {format(
                            parseISO(w.recorded_at),
                            "dd/MM/yyyy 'às' HH:mm",
                            {
                              locale: ptBR,
                            }
                          )}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Link
                          to={`/saude-fisica/${w.id}/editar?tipo=peso`}
                          aria-label="Editar registro de peso"
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteTarget({
                              type: 'peso',
                              id: w.id,
                              label: `peso de ${formatDecimalPt(w.weight_kg)} kg`,
                            })
                          }
                          aria-label="Excluir registro de peso"
                          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {extraChips.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {extraChips.map((chip) => (
                          <span
                            key={chip}
                            className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant font-tabular"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    )}

                    {w.notes && (
                      <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                        {w.notes}
                      </p>
                    )}
                  </li>
                );
              })}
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
                  className="rounded-xl bg-surface-container-low p-4 shadow-soft"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-display text-lg text-on-surface font-tabular">
                          {bp.systolic}/{bp.diastolic} mmHg
                        </p>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ref.badgeClass}`}
                        >
                          {ref.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                        {format(
                          parseISO(bp.recorded_at),
                          "dd/MM/yyyy 'às' HH:mm",
                          {
                            locale: ptBR,
                          }
                        )}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Link
                        to={`/saude-fisica/${bp.id}/editar?tipo=pressao`}
                        aria-label="Editar registro de pressão arterial"
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </Link>
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({
                            type: 'pressao',
                            id: bp.id,
                            label: `pressão arterial ${bp.systolic}/${bp.diastolic} mmHg`,
                          })
                        }
                        aria-label="Excluir registro de pressão arterial"
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {bp.notes && (
                    <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                      {bp.notes}
                    </p>
                  )}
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
                className="rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-display text-lg text-on-surface font-tabular">
                        {hr.bpm} bpm
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ref.badgeClass}`}
                      >
                        {ref.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                      {format(
                        parseISO(hr.recorded_at),
                        "dd/MM/yyyy 'às' HH:mm",
                        {
                          locale: ptBR,
                        }
                      )}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      to={`/saude-fisica/${hr.id}/editar?tipo=frequencia`}
                      aria-label="Editar registro de frequência cardíaca"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteTarget({
                          type: 'frequencia',
                          id: hr.id,
                          label: `frequência cardíaca ${hr.bpm} bpm`,
                        })
                      }
                      aria-label="Excluir registro de frequência cardíaca"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {hr.notes && (
                  <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                    {hr.notes}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="rounded-xl bg-surface-container-low p-3.5 text-xs leading-relaxed text-on-surface-variant shadow-soft">
        As faixas exibidas servem apenas como referência informativa geral para
        você levar à sua equipe de saúde, sem substituir avaliação profissional.
      </p>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        preventClose={deleting}
        panelClassName="max-w-sm"
        ariaLabelledBy="delete-physical-title"
      >
        {deleteTarget && (
          <div>
            <h2
              id="delete-physical-title"
              className="font-display text-lg text-on-surface"
            >
              Remover registro físico?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              O registro de {deleteTarget.label} será removido da sua lista
              ativa.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface"
              >
                Manter
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-sm font-semibold text-coral-foreground disabled:opacity-60"
              >
                {deleting ? 'Removendo...' : 'Remover'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
