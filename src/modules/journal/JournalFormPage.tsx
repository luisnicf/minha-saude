import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../profile/ProfileProvider';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { ArrowLeft, Save } from 'lucide-react';
import { moodRepository } from '../mood/repository';
import { getMoodMeta, type MoodEntry } from '../mood/types';
import { journalRepository } from './repository';

function toLocalDateTime(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  }
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

function parseTags(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    ),
  ];
}

export function JournalFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [recordedAt, setRecordedAt] = useState(() => toLocalDateTime());
  const [tagsText, setTagsText] = useState('');
  const [moodEntryId, setMoodEntryId] = useState<string>('');
  const [moodOptions, setMoodOptions] = useState<MoodEntry[]>([]);
  const [moodOptionsProfileId, setMoodOptionsProfileId] = useState<
    string | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [loadedFormTarget, setLoadedFormTarget] = useState<{
    profileId: string;
    id: string | undefined;
  } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const currentMoodOptions =
    moodOptionsProfileId === activeProfileId ? moodOptions : [];
  const currentMoodEntryId = currentMoodOptions.some(
    (moodEntry) => moodEntry.id === moodEntryId
  )
    ? moodEntryId
    : '';
  const loadingForm =
    loading ||
    loadedFormTarget?.profileId !== activeProfileId ||
    loadedFormTarget?.id !== id;

  useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      try {
        const moods = await moodRepository.listEntries(
          undefined,
          activeProfileId
        );
        if (cancelled) return;
        setNotFound(false);
        setErrorMessage(null);
        setMoodEntryId('');
        setMoodOptions(moods);
        setMoodOptionsProfileId(activeProfileId);

        if (id) {
          const existing = await journalRepository.getById(id, activeProfileId);
          if (cancelled) return;
          if (!existing) {
            setNotFound(true);
            setErrorMessage('Anotação não encontrada.');
            return;
          }
          setTitle(existing.title);
          setContent(existing.content);
          setRecordedAt(toLocalDateTime(existing.recorded_at));
          setTagsText(existing.tagsList.join(', '));
          setMoodEntryId(
            existing.mood_entry_id &&
              moods.some((moodEntry) => moodEntry.id === existing.mood_entry_id)
              ? existing.mood_entry_id
              : ''
          );
        }
      } catch (error) {
        if (!cancelled) {
          setNotFound(false);
          setMoodOptions([]);
          setMoodOptionsProfileId(activeProfileId);
          console.error('Erro ao carregar formulário do diário:', error);
          setErrorMessage('Não foi possível carregar os dados da anotação.');
        }
      } finally {
        if (!cancelled) {
          setLoadedFormTarget({ profileId: activeProfileId, id });
          setLoading(false);
        }
      }
    };

    void Promise.resolve().then(loadData);
    return () => {
      cancelled = true;
    };
  }, [id, activeProfileId]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!title.trim()) {
      setErrorMessage('Informe um título para a anotação.');
      return;
    }

    if (!content.trim()) {
      setErrorMessage('Escreva o conteúdo da sua anotação.');
      return;
    }

    const parsedDate = new Date(recordedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('Informe uma data e hora válidas.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        content: content.trim(),
        recorded_at: parsedDate.toISOString(),
        tags: parseTags(tagsText),
        mood_entry_id: currentMoodEntryId || null,
      };

      if (isEditing && id) {
        await journalRepository.update(id, payload, activeProfileId);
      } else {
        await journalRepository.create({ ...payload, profile_id: activeProfileId });
      }

      navigate('/diario', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar anotação do diário:', error);
      setErrorMessage('Não foi possível salvar a anotação.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Voltar"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-surface-container-low text-on-surface shadow-soft transition-colors hover:bg-surface-container"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-tertiary">
            Anotações pessoais
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar anotação' : 'Nova anotação'}
          </h1>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral p-4 text-xs font-semibold text-coral shadow-soft"
        >
          {errorMessage}
        </div>
      )}

      {loadingForm ? (
        <div className="h-56 animate-pulse rounded-xl bg-surface-container-low" />
      ) : notFound ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Registro indisponível para edição
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Esta anotação pode ter sido excluída ou não existe neste perfil.
          </p>
          <button
            type="button"
            onClick={() => navigate('/diario', { replace: true })}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Voltar para o diário
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="journal-title"
                className="block text-xs font-semibold text-on-surface"
              >
                Título
              </label>
              <input
                id="journal-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Observações do dia ou dúvidas para a consulta"
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div>
              <label
                htmlFor="journal-content"
                className="block text-xs font-semibold text-on-surface"
              >
                Anotação
              </label>
              <textarea
                id="journal-content"
                rows={5}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Escreva livremente..."
                required
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div>
              <label
                htmlFor="journal-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Data e hora
              </label>
              <input
                id="journal-date"
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="journal-mood-link"
                className="block text-xs font-semibold text-on-surface"
              >
                Vincular a um registro de humor (opcional)
              </label>
              <select
                id="journal-mood-link"
                value={currentMoodEntryId}
                onChange={(e) => setMoodEntryId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                <option value="">Sem vínculo de humor</option>
                {currentMoodOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {getMoodMeta(m.mood).label} —{' '}
                    {format(parseISO(m.recorded_at), 'dd/MM/yyyy HH:mm', {
                      locale: ptBR,
                    })}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="journal-tags"
                className="block text-xs font-semibold text-on-surface"
              >
                Marcadores separados por vírgula (opcional)
              </label>
              <input
                id="journal-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Ex.: consulta, rotina, sintomas"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>
          </section>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Salvando...' : 'Salvar anotação'}</span>
          </button>
        </form>
      )}
    </div>
  );
}