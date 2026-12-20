import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Calendar,
  Edit3,
  Moon,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ActiveProfileBadge } from '../../shared/components/ActiveProfileBadge';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { sleepRepository } from './repository';
import { formatDuration, type SleepEntry } from './types';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';

function averageMinutes(items: SleepEntry[]): string {
  if (items.length === 0) return '—';
  const total = items.reduce((sum, item) => sum + item.duration_minutes, 0);
  return formatDuration(Math.round(total / items.length));
}

function averageQuality(items: SleepEntry[]): string {
  if (items.length === 0) return '—';
  const total = items.reduce((sum, item) => sum + item.quality, 0);
  return (total / items.length).toFixed(1).replace('.', ',');
}

export function SleepPage() {
  const { activeProfileId } = useProfile();
  const { nowMs, refreshNow } = useCurrentTimestamp();
  const [entries, setEntries] = useState<SleepEntry[]>([]);
  const [moodEntries, setMoodEntries] = useState<MoodEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodDays, setPeriodDays] = useState<'7' | '30' | 'all'>('30');
  const [deleteTarget, setDeleteTarget] = useState<SleepEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sleeps, moods] = await Promise.all([
        sleepRepository.listEntries(undefined, activeProfileId),
        moodRepository.listEntries(undefined, activeProfileId),
      ]);
      setEntries(sleeps);
      setMoodEntries(moods);
      refreshNow();
    } catch (error) {
      console.error('Erro ao carregar registros de sono:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, refreshNow]);

  useEffect(() => {
    void Promise.resolve().then(() => loadData());
  }, [loadData]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await sleepRepository.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
    } catch (error) {
      console.error('Erro ao excluir registro de sono:', error);
    } finally {
      setDeleting(false);
    }
  }

  const stats7d = useMemo(() => {
    const cutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
    const recent = entries.filter(
      (e) => new Date(e.sleep_end).getTime() >= cutoff
    );
    return {
      duration: averageMinutes(recent),
      quality: averageQuality(recent),
    };
  }, [entries, nowMs]);

  const stats30d = useMemo(() => {
    const cutoff = nowMs - 30 * 24 * 60 * 60 * 1000;
    const recent = entries.filter(
      (e) => new Date(e.sleep_end).getTime() >= cutoff
    );
    return {
      duration: averageMinutes(recent),
      quality: averageQuality(recent),
    };
  }, [entries, nowMs]);

  const filteredEntries = useMemo(() => {
    if (periodDays === 'all') return entries;
    const cutoff = nowMs - Number(periodDays) * 24 * 60 * 60 * 1000;
    return entries.filter((e) => new Date(e.sleep_end).getTime() >= cutoff);
  }, [entries, periodDays, nowMs]);

  const sleepMoodPairs = useMemo(() => {
    return filteredEntries.slice(0, 5).map((sleep) => {
      const sleepEndMs = new Date(sleep.sleep_end).getTime();
      const sameDayMood = moodEntries.find((m) => {
        const moodMs = new Date(m.recorded_at).getTime();
        const diffHours = (moodMs - sleepEndMs) / (1000 * 60 * 60);
        return diffHours >= -6 && diffHours <= 18;
      });

      return {
        sleep,
        moodLabel: sameDayMood ? getMoodMeta(sameDayMood.mood).label : null,
      };
    });
  }, [filteredEntries, moodEntries]);

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Descanso e recuperação
            </p>
            <ActiveProfileBadge />
          </div>
          <h1 className="font-display text-2xl text-on-surface">
            Sono
          </h1>
        </div>

        <Link
          to="/sono/novo"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Registrar sono</span>
        </Link>
      </header>

      {/* Médias 7d e 30d */}
      <section aria-label="Médias de sono" className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs font-semibold text-secondary">
            <Moon className="h-4 w-4" aria-hidden="true" />
            <span>Média 7 dias</span>
          </div>
          <p className="mt-2 font-display text-xl text-on-surface font-tabular">
            {stats7d.duration}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant font-tabular">
            Qualidade: {stats7d.quality}/5
          </p>
        </div>

        <div className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs font-semibold text-secondary">
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Média 30 dias</span>
          </div>
          <p className="mt-2 font-display text-xl text-on-surface font-tabular">
            {stats30d.duration}
          </p>
          <p className="mt-1 text-xs text-on-surface-variant font-tabular">
            Qualidade: {stats30d.quality}/5
          </p>
        </div>
      </section>

      {/* Cruzamento visual Sono x Humor */}
      {sleepMoodPairs.length > 0 && (
        <section
          aria-label="Sono e humor próximo"
          className="rounded-xl bg-surface-container-low p-4 shadow-soft"
        >
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-secondary" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-on-surface">
              Sono x Humor próximo
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Acompanhamento observacional entre duração do sono e registros de humor próximos.
          </p>

          <ul className="mt-3 space-y-2">
            {sleepMoodPairs.map(({ sleep, moodLabel }) => (
              <li
                key={sleep.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2 text-xs"
              >
                <span className="font-tabular text-on-surface-variant">
                  {format(parseISO(sleep.sleep_end), 'dd/MM')} •{' '}
                  <strong className="text-on-surface">
                    {formatDuration(sleep.duration_minutes)}
                  </strong>
                </span>
                <span className="rounded-full bg-tint-lavender px-2.5 py-0.5 font-semibold text-secondary">
                  {moodLabel ?? 'Sem humor próximo'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Filtro */}
      <div className="flex gap-2">
        {(
          [
            { id: '7', label: '7 dias' },
            { id: '30', label: '30 dias' },
            { id: 'all', label: 'Todos' },
          ] as const
        ).map((tab) => {
          const active = periodDays === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriodDays(tab.id)}
              className={`min-h-[44px] rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-secondary text-secondary-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Lista */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 animate-pulse rounded-xl bg-surface-container-low"
            />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <section className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            <Moon className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg text-on-surface">
            Nenhuma noite registrada
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Registre horários de dormir e acordar para observar sua rotina de descanso.
          </p>
          <Link
            to="/sono/novo"
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Registrar sono</span>
          </Link>
        </section>
      ) : (
        <ul className="space-y-3">
          {filteredEntries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-display text-lg text-on-surface font-tabular">
                    {formatDuration(entry.duration_minutes)}
                  </p>
                  <p className="text-xs text-on-surface-variant font-tabular">
                    {format(parseISO(entry.sleep_start), 'dd/MM HH:mm', { locale: ptBR })} →{' '}
                    {format(parseISO(entry.sleep_end), 'dd/MM HH:mm', { locale: ptBR })}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Link
                    to={`/sono/${entry.id}/editar`}
                    aria-label="Editar registro de sono"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(entry)}
                    aria-label="Excluir registro de sono"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-on-surface-variant font-tabular">
                <span>Qualidade: {entry.quality}/5</span>
                <span>
                  {entry.awakenings_count}{' '}
                  {entry.awakenings_count === 1 ? 'despertar' : 'despertares'}
                </span>
                {entry.wake_feeling && <span>Sensação: {entry.wake_feeling}</span>}
              </div>

              {entry.notes && (
                <p className="mt-2 text-xs text-on-surface-variant">
                  {entry.notes}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-sleep-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2 id="delete-sleep-title" className="font-display text-lg text-on-surface">
              Remover registro de sono?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              Este registro será removido da sua lista ativa.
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
        </div>
      )}
    </div>
  );
}