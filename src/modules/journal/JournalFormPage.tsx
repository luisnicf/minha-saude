import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { journalRepository } from './repository';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';

function toLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const JournalFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [recordedAt, setRecordedAt] = useState(() =>
    toLocalInputDateTime(new Date().toISOString())
  );
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [moodEntryId, setMoodEntryId] = useState('');
  const [recentMoods, setRecentMoods] = useState<MoodEntry[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    moodRepository.listEntries(30).then(setRecentMoods);

    if (!id) return;
    journalRepository.getById(id).then((existing) => {
      if (!existing) return;
      setTitle(existing.title);
      setContent(existing.content);
      setRecordedAt(toLocalInputDateTime(existing.recorded_at));
      setTags(existing.tagsList);
      setMoodEntryId(existing.mood_entry_id ?? '');
    });
  }, [id]);

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase();
    if (!clean || tags.includes(clean)) {
      setTagInput('');
      return;
    }
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;

    setSaving(true);
    try {
      const payload = {
        title,
        content,
        recorded_at: new Date(recordedAt).toISOString(),
        tags,
        mood_entry_id: moodEntryId || null,
      };
      if (id) {
        await journalRepository.update(id, payload);
      } else {
        await journalRepository.create(payload);
      }
      navigate('/diario');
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
            {id ? 'Editar anotação' : 'Nova anotação'}
          </h1>
          <p className="text-xs text-slate-500">Espaço privado salvo apenas no aparelho</p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Título *
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Ex: Reflexões da semana, Sintomas observados..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Data e horário
            </label>
            <input
              type="datetime-local"
              value={recordedAt}
              onChange={(e) => setRecordedAt(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Anotação *
            </label>
            <textarea
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              required
              placeholder="Escreva seus pensamentos, dúvidas para a próxima consulta ou observações do dia..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Vincular a um registro de humor (opcional)
            </label>
            <select
              value={moodEntryId}
              onChange={(e) => setMoodEntryId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              <option value="">Nenhum</option>
              {recentMoods.map((m) => (
                <option key={m.id} value={m.id}>
                  {getMoodMeta(m.mood).label} —{' '}
                  {format(new Date(m.recorded_at), "dd/MM 'às' HH:mm", { locale: ptBR })}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Tags
            </label>
            <div className="flex gap-2">
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Ex: consulta, rotina, pessoal"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddTag}
                aria-label="Adicionar tag"
                className="rounded-xl bg-slate-200 px-3 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-petrol-50 px-2.5 py-1 text-xs font-medium text-petrol-700 dark:bg-petrol-900/40 dark:text-petrol-100"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : id ? 'Atualizar anotação' : 'Salvar anotação'}
        </button>
      </form>
    </div>
  );
};