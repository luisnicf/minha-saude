import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  BookOpen,
  Edit3,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import { ActiveProfileBadge } from '../../shared/components/ActiveProfileBadge';
import { useCurrentTimestamp } from '../../shared/hooks/useCurrentTimestamp';
import { useProfile } from '../profile/ProfileProvider';
import { journalRepository } from './repository';
import type { JournalEntry } from './types';

export function JournalPage() {
  const { activeProfileId } = useProfile();
  const { nowMs, refreshNow } = useCurrentTimestamp();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [periodDays, setPeriodDays] = useState<'7' | '30' | 'all'>('all');
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const list = await journalRepository.listEntries(activeProfileId);
      setEntries(list);
      refreshNow();
    } catch (error) {
      console.error('Erro ao carregar diário:', error);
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
      await journalRepository.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadEntries();
    } catch (error) {
      console.error('Erro ao excluir anotação do diário:', error);
    } finally {
      setDeleting(false);
    }
  }

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const cutoff =
      periodDays === 'all'
        ? null
        : nowMs - Number(periodDays) * 24 * 60 * 60 * 1000;

    return entries.filter((entry) => {
      if (cutoff !== null && new Date(entry.recorded_at).getTime() < cutoff) {
        return false;
      }
      if (!q) return true;
      const inTitle = entry.title.toLowerCase().includes(q);
      const inContent = entry.content.toLowerCase().includes(q);
      const inTags = entry.tagsList.some((t) => t.toLowerCase().includes(q));
      return inTitle || inContent || inTags;
    });
  }, [entries, search, periodDays, nowMs]);

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-tertiary">
              Anotações pessoais
            </p>
            <ActiveProfileBadge />
          </div>
          <h1 className="font-display text-2xl text-on-surface">
            Diário
          </h1>
        </div>

        <Link
          to="/diario/novo"
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova nota</span>
        </Link>
      </header>

      {/* Busca e filtro */}
      <section className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-variant"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, texto ou marcador..."
            aria-label="Buscar anotações no diário"
            className="min-h-[48px] w-full rounded-full border border-outline-variant bg-surface-container-lowest pl-10 pr-4 text-sm text-on-surface placeholder:text-on-surface-variant"
          />
        </div>

        <div className="flex gap-2">
          {(
            [
              { id: 'all', label: 'Tudo' },
              { id: '7', label: '7 dias' },
              { id: '30', label: '30 dias' },
            ] as const
          ).map((tab) => {
            const active = periodDays === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPeriodDays(tab.id)}
                className={`min-h-[44px] rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-tertiary text-tertiary-foreground'
                    : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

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
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <BookOpen className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg text-on-surface">
            Nenhuma nota encontrada
          </h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Escreva observações do dia a dia, percepções ou pontos para levar à consulta.
          </p>
          <Link
            to="/diario/novo"
            className="mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Criar anotação</span>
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
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-on-surface-variant font-tabular">
                      {format(parseISO(entry.recorded_at), "dd/MM/yyyy 'às' HH:mm", {
                        locale: ptBR,
                      })}
                    </span>
                    {entry.mood_label && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-tint-lavender px-2.5 py-0.5 text-[11px] font-semibold text-secondary">
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        Humor: {entry.mood_label}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-on-surface">
                    {entry.title}
                  </h2>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <Link
                    to={`/diario/${entry.id}/editar`}
                    aria-label={`Editar anotação ${entry.title}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(entry)}
                    aria-label={`Excluir anotação ${entry.title}`}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-on-surface-variant">
                {entry.content}
              </p>

              {entry.tagsList.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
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
          ))}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-journal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
        >
          <div className="w-full max-w-sm rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated">
            <h2 id="delete-journal-title" className="font-display text-lg text-on-surface">
              Remover anotação?
            </h2>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              A anotação &ldquo;{deleteTarget.title}&rdquo; será removida da lista ativa.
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