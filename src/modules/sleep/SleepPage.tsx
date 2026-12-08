import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Plus, Moon, Edit3, Trash2, Info } from 'lucide-react';
import { sleepRepository } from './repository';
import { formatDuration, type SleepEntry } from './types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';

export const SleepPage: React.FC = () => {
  const [entries, setEntries] = useState<SleepEntry[]>([]);
  const [moodEntries, setMoodEntries] = useState<MoodEntry[]>([]);
  const [period, setPeriod] = useState<number>(30);
  const [deleteTarget, setDeleteTarget] = useState<SleepEntry | null>(null);

  const loadData = async () => {
    const [sleepData, moodData] = await Promise.all([
      sleepRepository.listEntries(),
      moodRepository.listEntries(),
    ]);
    setEntries(sleepData);
    setMoodEntries(moodData);
  };

  useEffect(() => {
    loadData();
  }, []);

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const filtered =
    period === 0
      ? entries
      : entries.filter((e) => now - new Date(e.sleep_end).getTime() <= period * dayMs);

  const last7 = entries.filter((e) => now - new Date(e.sleep_end).getTime() <= 7 * dayMs);
  const last30 = entries.filter((e) => now - new Date(e.sleep_end).getTime() <= 30 * dayMs);

  const avgDuration = (list: SleepEntry[]) => {
    if (list.length === 0) return '—';
    const total = list.reduce((acc, item) => acc + item.duration_minutes, 0);
    return formatDuration(total / list.length);
  };

  const avgQuality = (list: SleepEntry[]) => {
    if (list.length === 0) return '—';
    const total = list.reduce((acc, item) => acc + item.quality, 0);
    return `${(total / list.length).toFixed(1)}/5`;
  };

  const chartItems = [...filtered].slice(0, 10).reverse();

  // Cruzamento visual Sono x Humor por dia
  const moodByDate = new Map<string, MoodEntry>();
  for (const m of moodEntries) {
    const key = format(new Date(m.recorded_at), 'yyyy-MM-dd');
    if (!moodByDate.has(key)) moodByDate.set(key, m);
  }

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await sleepRepository.delete(deleteTarget.id);
    setDeleteTarget(null);
    loadData();
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Sono</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Rotina e qualidade do descanso
          </p>
        </div>
        <Link
          to="/sono/novo"
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <Plus className="h-4 w-4" /> Registrar
        </Link>
      </header>

      {/* Médias Semanais e Mensais */}
      {entries.length > 0 && (
        <section className="grid grid-cols-2 gap-3">
          <div className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
            <h2 className="text-xs font-semibold uppercase text-slate-500">
              Média semanal (7d)
            </h2>
            <p className="mt-2 text-lg font-bold text-indigo-600 dark:text-indigo-300">
              {avgDuration(last7)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Qualidade média: <strong>{avgQuality(last7)}</strong>
            </p>
          </div>

          <div className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
            <h2 className="text-xs font-semibold uppercase text-slate-500">
              Média mensal (30d)
            </h2>
            <p className="mt-2 text-lg font-bold text-petrol-700 dark:text-petrol-100">
              {avgDuration(last30)}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              Qualidade média: <strong>{avgQuality(last30)}</strong>
            </p>
          </div>
        </section>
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

      {/* Gráfico + Comparação visual com Humor */}
      {chartItems.length > 0 && (
        <section className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Duração do sono × Humor no dia
            </h2>
            <span className="text-[11px] text-slate-400">Meta ref: 8h</span>
          </div>
          <div className="flex h-32 items-end gap-2 pt-2">
            {chartItems.map((item) => {
              const dateKey = format(new Date(item.sleep_end), 'yyyy-MM-dd');
              const pairedMood = moodByDate.get(dateKey);
              const moodMeta = pairedMood ? getMoodMeta(pairedMood.mood) : null;
              const pct = Math.min(100, Math.max(20, (item.duration_minutes / 600) * 100));
              return (
                <div key={item.id} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-20 w-full items-end justify-center">
                    <div
                      title={`${formatDuration(item.duration_minutes)} • Qualidade ${item.quality}/5`}
                      style={{ height: `${pct}%` }}
                      className="w-full max-w-[18px] rounded-t-lg bg-indigo-500 transition-all"
                    />
                  </div>
                  <span
                    title={moodMeta ? `Humor no dia: ${moodMeta.label}` : 'Sem humor registrado'}
                    className={`h-2 w-2 rounded-full ${
                      moodMeta ? moodMeta.barClass : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                  />
                  <span className="text-[10px] text-slate-400">
                    {format(new Date(item.sleep_end), 'dd/MM')}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-slate-400">
            O ponto colorido abaixo de cada barra indica o humor registrado no respectivo dia.
          </p>
        </section>
      )}

      {/* Histórico */}
      {filtered.length === 0 ? (
        <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <Moon className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Nenhum registro de sono neste período
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Toque em "Registrar" para acompanhar seus horários e qualidade de descanso.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const startObj = new Date(item.sleep_start);
            const endObj = new Date(item.sleep_end);
            return (
              <article
                key={item.id}
                className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200">
                      {formatDuration(item.duration_minutes)}
                    </span>
                    <span className="ml-2 text-xs font-medium text-slate-500">
                      Qualidade {item.quality}/5
                    </span>
                  </div>
                  <span className="text-xs text-slate-500">
                    {format(endObj, "dd 'de' MMM", { locale: ptBR })}
                  </span>
                </div>

                <p className="mt-2.5 text-xs text-slate-600 dark:text-slate-300">
                  Dormiu às <strong>{format(startObj, 'HH:mm')}</strong> • Acordou às{' '}
                  <strong>{format(endObj, 'HH:mm')}</strong>
                </p>

                <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span>Despertares: {item.awakenings_count}</span>
                  {item.wake_feeling && <span>• Ao acordar: {item.wake_feeling}</span>}
                </div>

                {item.notes && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {item.notes}
                  </p>
                )}

                <div className="mt-3 flex justify-end gap-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                  <Link
                    to={`/sono/editar/${item.id}`}
                    aria-label="Editar registro de sono"
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <Edit3 className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(item)}
                    aria-label="Excluir registro de sono"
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

      <p className="flex items-start gap-2 rounded-2xl bg-slate-100/80 p-3 text-[11px] text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" />
        <span>
          Acompanhe seus padrões pessoais de sono ao longo das semanas. Este histórico não
          constitui avaliação médica.
        </span>
      </p>

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir registro de sono?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover este registro?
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