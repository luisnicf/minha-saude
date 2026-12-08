import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isToday } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Plus, Smile, Edit3, Trash2, Info } from 'lucide-react';
import { moodRepository } from './repository';
import { getMoodMeta, getThoughtLabel, type MoodEntry } from './types';

function average(nums: number[]): string {
  if (nums.length === 0) return '—';
  const sum = nums.reduce((acc, n) => acc + n, 0);
  return (sum / nums.length).toFixed(1);
}

export const MoodPage: React.FC = () => {
  const [entries, setEntries] = useState<MoodEntry[]>([]);
  const [period, setPeriod] = useState<number>(30);
  const [deleteTarget, setDeleteTarget] = useState<MoodEntry | null>(null);

  const loadEntries = async () => {
    const all = await moodRepository.listEntries();
    setEntries(all);
  };

  useEffect(() => {
    loadEntries();
  }, []);

  const hasEntryToday = entries.some((e) => isToday(new Date(e.recorded_at)));

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const filteredEntries =
    period === 0
      ? entries
      : entries.filter((e) => now - new Date(e.recorded_at).getTime() <= period * dayMs);

  // Comparação semanal e mensal
  const last7 = entries.filter((e) => now - new Date(e.recorded_at).getTime() <= 7 * dayMs);
  const prev7 = entries.filter((e) => {
    const diff = now - new Date(e.recorded_at).getTime();
    return diff > 7 * dayMs && diff <= 14 * dayMs;
  });

  const last30 = entries.filter((e) => now - new Date(e.recorded_at).getTime() <= 30 * dayMs);
  const prev30 = entries.filter((e) => {
    const diff = now - new Date(e.recorded_at).getTime();
    return diff > 30 * dayMs && diff <= 60 * dayMs;
  });

  const chartItems = [...filteredEntries].slice(0, 14).reverse();

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await moodRepository.delete(deleteTarget.id);
    setDeleteTarget(null);
    loadEntries();
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Humor</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Acompanhamento emocional diário
          </p>
        </div>
        <Link
          to="/humor/novo"
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <Plus className="h-4 w-4" /> Registrar
        </Link>
      </header>

      {/* Sugestão diária */}
      {!hasEntryToday && (
        <div className="flex items-center justify-between gap-3 rounded-card bg-petrol-50 p-4 ring-1 ring-petrol-700/20 dark:bg-petrol-900/30">
          <div>
            <p className="text-sm font-semibold text-petrol-900 dark:text-petrol-100">
              Você ainda não registrou hoje
            </p>
            <p className="text-xs text-petrol-800/80 dark:text-petrol-100/80">
              Você pode fazer um ou mais registros ao longo do dia.
            </p>
          </div>
          <Link
            to="/humor/novo"
            className="shrink-0 rounded-xl bg-petrol-700 px-3 py-2 text-xs font-semibold text-white"
          >
            Agora
          </Link>
        </div>
      )}

      {/* Filtros de período */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-900">
        {[
          { label: '7 dias', days: 7 },
          { label: '30 dias', days: 30 },
          { label: '90 dias', days: 90 },
          { label: 'Tudo', days: 0 },
        ].map((tab) => (
          <button
            key={tab.days}
            onClick={() => setPeriod(tab.days)}
            className={`rounded-xl py-1.5 text-xs font-semibold transition ${
              period === tab.days
                ? 'bg-white text-petrol-700 shadow-xs dark:bg-slate-800 dark:text-petrol-100'
                : 'text-slate-500'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Gráfico visual de barras recentes */}
      {chartItems.length > 0 && (
        <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Registros recentes ({chartItems.length})
            </h2>
            <span className="text-[11px] text-slate-400">Altura = estado • Barra = energia</span>
          </div>
          <div className="flex h-28 items-end gap-2 pt-2">
            {chartItems.map((item) => {
              const meta = getMoodMeta(item.mood);
              const heightPct = Math.max(22, (meta.chartScore / 5) * 100);
              return (
                <div key={item.id} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-20 w-full items-end justify-center">
                    <div
                      title={`${meta.label} • Energia ${item.energy}/5`}
                      style={{ height: `${heightPct}%` }}
                      className={`w-full max-w-[18px] rounded-t-lg transition-all ${meta.barClass}`}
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

      {/* Comparação Semanal e Mensal */}
      {entries.length > 0 && (
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
            <h3 className="text-xs font-semibold uppercase text-slate-500">
              Comparação semanal
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">7d atuais vs anteriores</p>
            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Energia:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {average(last7.map((e) => e.energy))}{' '}
                  <span className="font-normal text-slate-400">
                    ({average(prev7.map((e) => e.energy))})
                  </span>
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ansiedade:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {average(last7.map((e) => e.anxiety))}{' '}
                  <span className="font-normal text-slate-400">
                    ({average(prev7.map((e) => e.anxiety))})
                  </span>
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Irritabilid.:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {average(last7.map((e) => e.irritability))}{' '}
                  <span className="font-normal text-slate-400">
                    ({average(prev7.map((e) => e.irritability))})
                  </span>
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
            <h3 className="text-xs font-semibold uppercase text-slate-500">
              Comparação mensal
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-400">30d atuais vs anteriores</p>
            <div className="mt-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Energia:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {average(last30.map((e) => e.energy))}{' '}
                  <span className="font-normal text-slate-400">
                    ({average(prev30.map((e) => e.energy))})
                  </span>
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Ansiedade:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {average(last30.map((e) => e.anxiety))}{' '}
                  <span className="font-normal text-slate-400">
                    ({average(prev30.map((e) => e.anxiety))})
                  </span>
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Impulsivid.:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {average(last30.map((e) => e.impulsivity))}{' '}
                  <span className="font-normal text-slate-400">
                    ({average(prev30.map((e) => e.impulsivity))})
                  </span>
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Histórico */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <Smile className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhum registro de humor neste período
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Toque em "Registrar" para acompanhar seu estado emocional ao longo do tempo.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredEntries.map((item) => {
            const meta = getMoodMeta(item.mood);
            const dateObj = new Date(item.recorded_at);
            return (
              <article
                key={item.id}
                className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                  <span className="text-xs text-slate-500">
                    {format(dateObj, "dd 'de' MMM 'às' HH:mm", { locale: ptBR })}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl bg-slate-50 p-2.5 text-center text-xs dark:bg-slate-950">
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Energia</p>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      {item.energy}/5
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Ansied.</p>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      {item.anxiety}/5
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Irritab.</p>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      {item.irritability}/5
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase text-slate-400">Impuls.</p>
                    <p className="font-bold text-slate-800 dark:text-slate-100">
                      {item.impulsivity}/5
                    </p>
                  </div>
                </div>

                <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <span className="font-semibold">Pensamentos:</span>{' '}
                  {getThoughtLabel(item.thoughts)}
                </p>

                {item.events && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">Acontecimentos:</span> {item.events}
                  </p>
                )}

                {item.notes && (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.notes}
                  </p>
                )}

                {item.tagsList.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {item.tagsList.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex justify-end gap-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <Link
                    to={`/humor/editar/${item.id}`}
                    aria-label="Editar registro"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Edit3 className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Excluir registro"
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

      {/* Nota informativa sem diagnóstico */}
      <p className="flex items-start gap-2 rounded-2xl bg-slate-100/80 p-3 text-[11px] text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-petrol-700" />
        <span>
          Estes indicadores são registros pessoais para organização e autoconhecimento. Não
          substituem avaliação médica ou psicológica.
        </span>
      </p>

      {/* Modal de confirmação de exclusão */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir registro?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover este registro de humor?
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
                onClick={handleDelete}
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