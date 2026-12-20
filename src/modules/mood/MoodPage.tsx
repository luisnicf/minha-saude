import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Calendar,
  Edit3,
  Plus,
  Smile,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { ActiveProfileBadge } from '../../shared/components/ActiveProfileBadge';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { moodRepository } from './repository';
import { getMoodMeta, getThoughtLabel, type MoodEntry } from './types';

function average(values: number[]): string {
  if (values.length === 0) return '—';
  const sum = values.reduce((acc, n) => acc + n, 0);
  return (sum / values.length).toFixed(1).replace('.', ',');
}

export function MoodPage() {
  const { activeProfileId } = useProfile();
  const { nowMs, refreshNow } = useCurrentTimestamp();
  const [entries, setEntries] = useState<MoodEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodDays, setPeriodDays] = useState<'7' | '30' | 'all'>('30');
  const [deleteTarget, setDeleteTarget] = useState<MoodEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const list = await moodRepository.listEntries(undefined, activeProfileId);
      setEntries(list);
      refreshNow();
    } catch (error) {
      console.error('Erro ao carregar registros de humor:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, refreshNow]);

  useEffect(() => {
    void Promise.resolve().then(() => loadEntries());
  }, [loadEntries]);

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await moodRepository.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadEntries();
    } catch (error) {
      console.error('Erro ao remover registro de humor:', error);
    } finally {
      setDeleting(false);
    }
  }

  const stats7d = useMemo(() => {
    const cutoff = nowMs - 7 * 24 * 60 * 60 * 1000;
    const recent = entries.filter(
      (e) => new Date(e.recorded_at).getTime() >= cutoff
    );
    return {
      count: recent.length,
      energy: average(recent.map((e) => e.energy)),
      anxiety: average(recent.map((e) => e.anxiety)),
      irritability: average(recent.map((e) => e.irritability)),
    };
  }, [entries, nowMs]);

  const stats30d = useMemo(() => {
    const cutoff = nowMs - 30 * 24 * 60 * 60 * 1000;
    const recent = entries.filter(
      (e) => new Date(e.recorded_at).getTime() >= cutoff
    );
    return {
      count: recent.length,
      energy: average(recent.map((e) => e.energy)),
      anxiety: average(recent.map((e) => e.anxiety)),
    };
  }, [entries, nowMs]);

  const filteredEntries = useMemo(() => {
    if (periodDays === 'all') return entries;
    const cutoff = nowMs - Number(periodDays) * 24 * 60 * 60 * 1000;
    return entries.filter((e) => new Date(e.recorded_at).getTime() >= cutoff);
  }, [entries, periodDays, nowMs]);

  return (
    <div className="space-y-6 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
              Bem-estar emocional
            </p>
            <ActiveProfileBadge />
          </div>
          <h1 className="font-display text-2xl text-on-surface">
            Humor
          </h1>
        </div>

        <Link
          to="/humor/novo"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Registrar humor</span>
        </Link>
      </header>

      {/* Médias 7d e 30d */}
      <section aria-label="Médias de humor" className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs font-semibold text-secondary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Últimos 7 dias</span>
          </div>
          <p className="mt-2 font-display text-2xl text-on-surface font-tabular">
            {stats7d.count}
          </p>
          <p className="text-xs text-on-surface-variant">registros</p>
          <p className="mt-2 text-xs text-on-surface-variant font-tabular">
            Energia {stats7d.energy} • Ansiedade {stats7d.anxiety}
          </p>
        </div>

        <div className="rounded-xl bg-surface-container-low p-4 shadow-soft">
          <div className="flex items-center gap-2 text-xs font-semibold text-secondary">
            <Calendar className="h-4 w-4" aria-hidden="true" />
            <span>Últimos 30 dias</span>
          </div>
          <p className="mt-2 font-display text-2xl text-on-surface font-tabular">
            {stats30d.count}
          </p>
          <p className="text-xs text-on-surface-variant">registros</p>
          <p className="mt-2 text-xs text-on-surface-variant font-tabular">
            Energia {stats30d.energy} • Ansiedade {stats30d.anxiety}
          </p>
        </div>
      </section>

      {/* Gráfico de barras simples das escalas recentes */}
      {filteredEntries.length > 0 && (
        <section
          aria-label="Intensidade recente de energia e ansiedade"
          className="rounded-xl bg-surface-container-low p-4 shadow-soft"
        >
          <h2 className="text-sm font-semibold text-on-surface">
            Registros recentes (escala 1 a 5)
          </h2>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Comparação visual de energia (lavanda) e ansiedade (coral) nos últimos registros.
          </p>

          <div className="mt-4 grid grid-cols-7 gap-2 items-end h-28">
            {filteredEntries
              .slice(0, 7)
              .reverse()
              .map((entry) => {
                const energyPct = Math.min(100, Math.max(15, (entry.energy / 5) * 100));
                const anxietyPct = Math.min(100, Math.max(15, (entry.anxiety / 5) * 100));
                return (
                  <div
                    key={entry.id}
                    className="flex flex-col items-center gap-1 h-full justify-end"
                  >
                    <div className="flex items-end gap-1 h-20 w-full justify-center">
                      <div
                        style={{ height: `${energyPct}%` }}
                        title={`Energia ${entry.energy}/5`}
                        className="w-2.5 rounded-t-full bg-secondary"
                      />
                      <div
                        style={{ height: `${anxietyPct}%` }}
                        title={`Ansiedade ${entry.anxiety}/5`}
                        className="w-2.5 rounded-t-full bg-coral"
                      />
                    </div>
                    <span className="text-[10px] text-on-surface-variant font-tabular">
                      {format(parseISO(entry.recorded_at), 'dd/MM')}
                    </span>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {/* Filtro de período */}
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

      {/* Lista de registros */}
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
            <Smile className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg text-on-surface">
            Nenhum registro de humor
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Acompanhe como você se sente ao longo dos dias sem julgamentos.
          </p>
          <Link
            to="/humor/novo"
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Registrar agora</span>
          </Link>
        </section>
      ) : (
        <ul className="space-y-3">
          {filteredEntries.map((entry) => {
            const meta = getMoodMeta(entry.mood);
            return (
              <li
                key={entry.id}
                className="rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${meta.badgeClass}`}
                    >
                      {meta.label}
                    </span>
                    <p className="mt-1.5 text-xs text-on-surface-variant font-tabular">
                      {format(parseISO(entry.recorded_at), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Link
                      to={`/humor/${entry.id}/editar`}
                      aria-label="Editar registro de humor"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(entry)}
                      aria-label="Excluir registro de humor"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-3 text-xs text-on-surface-variant font-tabular">
                  <span>Energia: {entry.energy}/5</span>
                  <span>Ansiedade: {entry.anxiety}/5</span>
                  <span>Irritabilidade: {entry.irritability}/5</span>
                  <span>Impulsividade: {entry.impulsivity}/5</span>
                  <span className="font-sans">
                    Pensamentos: {getThoughtLabel(entry.thoughts)}
                  </span>
                </div>

                {entry.events && (
                  <p className="mt-2 rounded-lg bg-surface-container px-3 py-1.5 text-xs text-on-surface-variant">
                    <span className="font-semibold text-on-surface">
                      Contexto:{' '}
                    </span>
                    {entry.events}
                  </p>
                )}

                {entry.notes && (
                  <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
                    {entry.notes}
                  </p>
                )}

                {entry.tagsList.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {entry.tagsList.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant"
                      >
                        <Tag className="h-3 w-3" aria-hidden="true" />
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-mood-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2 id="delete-mood-title" className="font-display text-lg text-on-surface">
              Remover registro de humor?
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