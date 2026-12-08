import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Moon } from 'lucide-react';
import { sleepRepository } from './repository';
import { formatDuration, WAKE_FEELINGS } from './types';

function toLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function defaultSleepRange() {
  const end = new Date();
  end.setHours(7, 0, 0, 0);
  const start = new Date(end.getTime() - 8 * 60 * 60 * 1000);
  return {
    start: toLocalInputDateTime(start.toISOString()),
    end: toLocalInputDateTime(end.toISOString()),
  };
}

export const SleepFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const defaults = defaultSleepRange();
  const [sleepStart, setSleepStart] = useState(defaults.start);
  const [sleepEnd, setSleepEnd] = useState(defaults.end);
  const [quality, setQuality] = useState(4);
  const [awakeningsCount, setAwakeningsCount] = useState(0);
  const [wakeFeeling, setWakeFeeling] = useState('Descansado(a)');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    sleepRepository.getById(id).then((existing) => {
      if (!existing) return;
      setSleepStart(toLocalInputDateTime(existing.sleep_start));
      setSleepEnd(toLocalInputDateTime(existing.sleep_end));
      setQuality(existing.quality);
      setAwakeningsCount(existing.awakenings_count);
      setWakeFeeling(existing.wake_feeling ?? '');
      setNotes(existing.notes ?? '');
    });
  }, [id]);

  const startMs = new Date(sleepStart).getTime();
  const endMs = new Date(sleepEnd).getTime();
  const durationMinutes =
    !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs
      ? Math.round((endMs - startMs) / 60000)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (durationMinutes <= 0) return;

    setSaving(true);
    try {
      const payload = {
        sleep_start: new Date(sleepStart).toISOString(),
        sleep_end: new Date(sleepEnd).toISOString(),
        duration_minutes: durationMinutes,
        quality,
        awakenings_count: awakeningsCount,
        wake_feeling: wakeFeeling,
        notes,
      };
      if (id) {
        await sleepRepository.update(id, payload);
      } else {
        await sleepRepository.create(payload);
      }
      navigate('/sono');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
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
            {id ? 'Editar registro de sono' : 'Registrar sono'}
          </h1>
          <p className="text-xs text-slate-500">Horários e qualidade do descanso</p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Horário em que foi dormir
            </label>
            <input
              type="datetime-local"
              value={sleepStart}
              onChange={(e) => setSleepStart(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Horário em que acordou
            </label>
            <input
              type="datetime-local"
              value={sleepEnd}
              onChange={(e) => setSleepEnd(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {/* Duração total calculada */}
          <div className="flex items-center justify-between rounded-2xl bg-indigo-50/80 px-4 py-3 dark:bg-indigo-950/40">
            <span className="flex items-center gap-2 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
              <Moon className="h-4 w-4" /> Duração total
            </span>
            <span className="text-base font-bold text-indigo-700 dark:text-indigo-100">
              {durationMinutes > 0 ? formatDuration(durationMinutes) : 'Horário inválido'}
            </span>
          </div>
        </section>

        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold uppercase text-slate-500">
                Qualidade do sono
              </label>
              <span className="text-xs font-bold text-petrol-700 dark:text-petrol-100">
                {quality}/5
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setQuality(num)}
                  className={`rounded-xl py-2.5 text-xs font-bold transition ${
                    quality === num
                      ? 'bg-petrol-700 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {num}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Despertares noturnos
            </label>
            <div className="grid grid-cols-5 gap-2">
              {[0, 1, 2, 3, 4].map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setAwakeningsCount(count)}
                  className={`rounded-xl py-2 text-xs font-bold transition ${
                    awakeningsCount === count
                      ? 'bg-petrol-700 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {count === 4 ? '4+' : count}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
              Sensação ao acordar
            </label>
            <div className="flex flex-wrap gap-2">
              {WAKE_FEELINGS.map((feeling) => (
                <button
                  key={feeling}
                  type="button"
                  onClick={() => setWakeFeeling(feeling)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    wakeFeeling === feeling
                      ? 'bg-petrol-700 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {feeling}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Observações
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Demorei a pegar no sono, acordei antes do despertador..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={saving || durationMinutes <= 0}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : id ? 'Atualizar sono' : 'Salvar registro de sono'}
        </button>
      </form>
    </div>
  );
};