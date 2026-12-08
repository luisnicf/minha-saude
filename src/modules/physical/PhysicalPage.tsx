import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Plus,
  Scale,
  HeartPulse,
  Activity,
  Edit3,
  Trash2,
  Info,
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

export const PhysicalPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const initialTab = (searchParams.get('aba') || 'peso') as PhysicalMetricType;

  const [tab, setTab] = useState<PhysicalMetricType>(
    ['peso', 'pressao', 'frequencia'].includes(initialTab) ? initialTab : 'peso'
  );
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bps, setBps] = useState<BloodPressureEntry[]>([]);
  const [hrs, setHrs] = useState<HeartRateEntry[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: PhysicalMetricType;
    id: string;
  } | null>(null);

  const loadAll = async () => {
    const [wData, bpData, hrData] = await Promise.all([
      physicalRepository.listWeights(),
      physicalRepository.listBloodPressures(),
      physicalRepository.listHeartRates(),
    ]);
    setWeights(wData);
    setBps(bpData);
    setHrs(hrData);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === 'peso') {
      await physicalRepository.deleteWeight(deleteTarget.id);
    } else if (deleteTarget.type === 'pressao') {
      await physicalRepository.deleteBloodPressure(deleteTarget.id);
    } else {
      await physicalRepository.deleteHeartRate(deleteTarget.id);
    }
    setDeleteTarget(null);
    loadAll();
  };

  const latestWeight = weights[0] ?? null;
  const latestBp = bps[0] ?? null;
  const latestHr = hrs[0] ?? null;

  const weightChart = [...weights].slice(0, 8).reverse();
  const minW = weightChart.length > 0 ? Math.min(...weightChart.map((w) => w.weight_kg)) : 0;
  const maxW = weightChart.length > 0 ? Math.max(...weightChart.map((w) => w.weight_kg)) : 1;

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Saúde Física
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Peso, medidas, pressão e batimentos
          </p>
        </div>
        <Link
          to={`/saude-fisica/novo?tipo=${tab}`}
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <Plus className="h-4 w-4" /> Registrar
        </Link>
      </header>

      {/* Cards de resumo rápido */}
      <section className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setTab('peso')}
          className={`rounded-card p-3 text-left shadow-xs ring-1 transition ${
            tab === 'peso'
              ? 'bg-petrol-50/70 ring-petrol-700 dark:bg-petrol-900/30 dark:ring-petrol-600'
              : 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800'
          }`}
        >
          <Scale className="h-4 w-4 text-petrol-700 dark:text-petrol-100" />
          <p className="mt-1.5 text-[11px] font-semibold uppercase text-slate-400">
            Peso
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {latestWeight ? `${latestWeight.weight_kg} kg` : '—'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('pressao')}
          className={`rounded-card p-3 text-left shadow-xs ring-1 transition ${
            tab === 'pressao'
              ? 'bg-petrol-50/70 ring-petrol-700 dark:bg-petrol-900/30 dark:ring-petrol-600'
              : 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800'
          }`}
        >
          <HeartPulse className="h-4 w-4 text-rose-600 dark:text-rose-400" />
          <p className="mt-1.5 text-[11px] font-semibold uppercase text-slate-400">
            Pressão
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {latestBp ? `${latestBp.systolic}×${latestBp.diastolic}` : '—'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setTab('frequencia')}
          className={`rounded-card p-3 text-left shadow-xs ring-1 transition ${
            tab === 'frequencia'
              ? 'bg-petrol-50/70 ring-petrol-700 dark:bg-petrol-900/30 dark:ring-petrol-600'
              : 'bg-white ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800'
          }`}
        >
          <Activity className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <p className="mt-1.5 text-[11px] font-semibold uppercase text-slate-400">
            Batimentos
          </p>
          <p className="text-sm font-bold text-slate-900 dark:text-white">
            {latestHr ? `${latestHr.bpm} bpm` : '—'}
          </p>
        </button>
      </section>

      {/* ABA 1: PESO E MEDIDAS */}
      {tab === 'peso' && (
        <>
          {weightChart.length > 1 && (
            <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Evolução recente de peso (kg)
              </h2>
              <div className="flex h-28 items-end gap-2 pt-2">
                {weightChart.map((item) => {
                  const spread = maxW - minW;
                  const pct =
                    spread === 0
                      ? 60
                      : Math.max(25, Math.min(100, 30 + ((item.weight_kg - minW) / spread) * 65));
                  return (
                    <div key={item.id} className="flex flex-1 flex-col items-center gap-1">
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                        {item.weight_kg}
                      </span>
                      <div className="flex h-16 w-full items-end justify-center">
                        <div
                          style={{ height: `${pct}%` }}
                          className="w-full max-w-[18px] rounded-t-lg bg-petrol-600 transition-all"
                        />
                      </div>
                      <span className="text-[10px] text-slate-400">
                        {format(new Date(item.recorded_at), 'dd/MM')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {weights.length === 0 ? (
            <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <Scale className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum registro de peso ainda
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Toque em "Registrar" para acompanhar seu peso e medidas corporais.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {weights.map((item) => {
                const { hip_cm, chest_cm, arm_cm } = item.measurementsParsed;
                const extraParts = [
                  item.waist_cm ? `Cintura: ${item.waist_cm} cm` : null,
                  hip_cm ? `Quadril: ${hip_cm} cm` : null,
                  chest_cm ? `Tórax: ${chest_cm} cm` : null,
                  arm_cm ? `Braço: ${arm_cm} cm` : null,
                ].filter(Boolean);

                return (
                  <article
                    key={item.id}
                    className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-base font-bold text-slate-900 dark:text-white">
                        {item.weight_kg} kg
                      </span>
                      <span className="text-xs text-slate-400">
                        {format(new Date(item.recorded_at), "dd 'de' MMM 'às' HH:mm", {
                          locale: ptBR,
                        })}
                      </span>
                    </div>

                    {extraParts.length > 0 && (
                      <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
                        {extraParts.join(' • ')}
                      </p>
                    )}

                    {item.notes && (
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        {item.notes}
                      </p>
                    )}

                    <div className="mt-3 flex justify-end gap-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <Link
                        to={`/saude-fisica/editar/peso/${item.id}`}
                        aria-label="Editar peso"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'peso', id: item.id })}
                        aria-label="Excluir peso"
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ABA 2: PRESSÃO ARTERIAL */}
      {tab === 'pressao' && (
        <>
          {bps.length === 0 ? (
            <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <HeartPulse className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhuma aferição de pressão registrada
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Toque em "Registrar" para salvar suas aferições de pressão arterial.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {bps.map((item) => {
                const ref = getBpReference(item.systolic, item.diastolic);
                return (
                  <article
                    key={item.id}
                    className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {item.systolic} × {item.diastolic} mmHg
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ref.badgeClass}`}
                        >
                          {ref.label}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {format(new Date(item.recorded_at), 'dd/MM HH:mm')}
                      </span>
                    </div>

                    {item.notes && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {item.notes}
                      </p>
                    )}

                    <div className="mt-3 flex justify-end gap-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <Link
                        to={`/saude-fisica/editar/pressao/${item.id}`}
                        aria-label="Editar pressão"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'pressao', id: item.id })}
                        aria-label="Excluir pressão"
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ABA 3: FREQUÊNCIA CARDÍACA */}
      {tab === 'frequencia' && (
        <>
          {hrs.length === 0 ? (
            <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
              <Activity className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                Nenhum registro de batimentos ainda
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Toque em "Registrar" para anotar sua frequência cardíaca.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {hrs.map((item) => {
                const ref = getHrReference(item.bpm);
                return (
                  <article
                    key={item.id}
                    className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-base font-bold text-slate-900 dark:text-white">
                          {item.bpm} bpm
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ref.badgeClass}`}
                        >
                          {ref.label}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {format(new Date(item.recorded_at), 'dd/MM HH:mm')}
                      </span>
                    </div>

                    {item.notes && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        {item.notes}
                      </p>
                    )}

                    <div className="mt-3 flex justify-end gap-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                      <Link
                        to={`/saude-fisica/editar/frequencia/${item.id}`}
                        aria-label="Editar batimentos"
                        className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="h-4 w-4" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ type: 'frequencia', id: item.id })}
                        aria-label="Excluir batimentos"
                        className="text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Nota informativa */}
      <p className="flex items-start gap-2 rounded-2xl bg-slate-100/80 p-3 text-[11px] text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-petrol-700" />
        <span>
          Estes registros servem para acompanhamento pessoal e facilitam o compartilhamento
          do seu histórico com profissionais de saúde.
        </span>
      </p>

      {/* Modal de exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir registro?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover esta medição?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};