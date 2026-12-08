import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Plus, BookOpen, Search, Edit3, Trash2, Smile } from 'lucide-react';
import { journalRepository } from './repository';
import type { JournalEntry } from './types';

export const JournalPage: React.FC = () => {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [period, setPeriod] = useState<number>(0);
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null);

  const loadEntries = async () => {
    const data = await journalRepository.listEntries();
    setEntries(data);
  };

  useEffect(() => {
    loadEntries();
  }, []);

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const term = searchQuery.trim().toLowerCase();

  const filtered = entries.filter((item) => {
    if (period > 0 && now - new Date(item.recorded_at).getTime() > period * dayMs) {
      return false;
    }
    if (!term) return true;
    return (
      item.title.toLowerCase().includes(term) ||
      item.content.toLowerCase().includes(term) ||
      item.tagsList.some((tag) => tag.includes(term))
    );
  });

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await journalRepository.delete(deleteTarget.id);
    setDeleteTarget(null);
    loadEntries();
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Diário</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Anotações privadas e reflexões
          </p>
        </div>
        <Link
          to="/diario/novo"
          className="flex items-center gap-1.5 rounded-2xl bg-petrol-700 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-petrol-800 active:scale-95"
        >
          <Plus className="h-4 w-4" /> Escrever
        </Link>
      </header>

      {/* Busca */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Pesquisar por título, texto ou #tag..."
          className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
        />
      </div>

      {/* Filtro por período */}
      <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-200/70 p-1 dark:bg-slate-900">
        {[
          { label: 'Tudo', days: 0 },
          { label: '7 dias', days: 7 },
          { label: '30 dias', days: 30 },
          { label: '90 dias', days: 90 },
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

      {/* Lista */}
      {filtered.length === 0 ? (
        <div className="rounded-card bg-white p-8 text-center shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <BookOpen className="mx-auto h-10 w-10 text-slate-300 dark:text-slate-700" />
          <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
            {searchQuery ? 'Nenhuma anotação encontrada' : 'Seu diário ainda está vazio'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Todas as anotações ficam armazenadas localmente com privacidade no seu aparelho.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {item.title}
                </h2>
                <span className="shrink-0 text-xs text-slate-400">
                  {format(new Date(item.recorded_at), "dd 'de' MMM, HH:mm", {
                    locale: ptBR,
                  })}
                </span>
              </div>

              {item.mood_label && (
                <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-petrol-50 px-2.5 py-0.5 text-[11px] font-medium text-petrol-700 dark:bg-petrol-900/40 dark:text-petrol-100">
                  <Smile className="h-3 w-3" /> Humor: {item.mood_label}
                </p>
              )}

              <p className="mt-2.5 whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {item.content}
              </p>

              {item.tagsList.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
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
                  to={`/diario/editar/${item.id}`}
                  aria-label="Editar anotação"
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <Edit3 className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label="Excluir anotação"
                  className="text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Excluir anotação?
            </h3>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              Tem certeza que deseja remover <strong>{deleteTarget.title}</strong>?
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