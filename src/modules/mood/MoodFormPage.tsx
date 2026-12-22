import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../profile/ProfileProvider';
import { format } from 'date-fns';
import { ArrowLeft, Save } from 'lucide-react';
import { moodRepository } from './repository';
import {
  MOOD_OPTIONS,
  THOUGHT_OPTIONS,
  type MoodLevel,
  type ThoughtSpeed,
} from './types';

function toLocalDateTimeInput(isoString?: string | null): string {
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  }
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

function parseTagsInput(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
    ),
  ];
}

export function MoodFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const [recordedAt, setRecordedAt] = useState<string>(() =>
    toLocalDateTimeInput()
  );
  const [mood, setMood] = useState<MoodLevel>('bem');
  const [energy, setEnergy] = useState<number>(3);
  const [anxiety, setAnxiety] = useState<number>(2);
  const [irritability, setIrritability] = useState<number>(2);
  const [thoughts, setThoughts] = useState<ThoughtSpeed>('normais');
  const [impulsivity, setImpulsivity] = useState<number>(2);
  const [events, setEvents] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [tagsText, setTagsText] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(isEditing);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadEntry = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const existing = await moodRepository.getById(id, activeProfileId);
      if (!existing) {
        setNotFound(true);
        setErrorMessage('Registro de humor não encontrado.');
        return;
      }
      setRecordedAt(toLocalDateTimeInput(existing.recorded_at));
      setMood(existing.mood);
      setEnergy(existing.energy);
      setAnxiety(existing.anxiety);
      setIrritability(existing.irritability);
      setThoughts(existing.thoughts);
      setImpulsivity(existing.impulsivity);
      setEvents(existing.events ?? '');
      setNotes(existing.notes ?? '');
      setTagsText(existing.tagsList.join(', '));
    } catch (error) {
      console.error('Erro ao carregar registro de humor:', error);
      setErrorMessage('Não foi possível carregar os dados do registro.');
    } finally {
      setLoading(false);
    }
  }, [id, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadEntry());
  }, [loadEntry]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsedDate = new Date(recordedAt);
    if (!recordedAt || Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('Informe uma data e hora válidas.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        recorded_at: parsedDate.toISOString(),
        mood,
        energy,
        anxiety,
        irritability,
        thoughts,
        impulsivity,
        events: events.trim() || undefined,
        notes: notes.trim() || undefined,
        tags: parseTagsInput(tagsText),
      };

      if (isEditing && id) {
        await moodRepository.update(id, payload, activeProfileId);
      } else {
        await moodRepository.create({ ...payload, profile_id: activeProfileId });
      }

      navigate('/humor', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar registro de humor:', error);
      setErrorMessage('Não foi possível salvar o registro de humor.');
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
          <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
            Bem-estar emocional
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar humor' : 'Registrar humor'}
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

      {loading ? (
        <div className="h-56 animate-pulse rounded-xl bg-surface-container-low" />
      ) : notFound ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Registro indisponível para edição
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Este registro de humor pode ter sido excluído ou não existe neste perfil.
          </p>
          <button
            type="button"
            onClick={() => navigate('/humor', { replace: true })}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Voltar para humor
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* Estado de humor */}
          <section className="space-y-2.5 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Como você está se sentindo?
            </h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {MOOD_OPTIONS.map((opt) => {
                const selected = mood === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMood(opt.value)}
                    aria-pressed={selected}
                    className={`min-h-[48px] rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                      selected
                        ? 'bg-secondary text-secondary-foreground'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Escalas 1 a 5 */}
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Intensidade percebida (1 a 5)
            </h2>

            {(
              [
                {
                  label: 'Energia',
                  value: energy,
                  setter: setEnergy,
                },
                {
                  label: 'Ansiedade',
                  value: anxiety,
                  setter: setAnxiety,
                },
                {
                  label: 'Irritabilidade',
                  value: irritability,
                  setter: setIrritability,
                },
                {
                  label: 'Impulsividade',
                  value: impulsivity,
                  setter: setImpulsivity,
                },
              ] as const
            ).map((scaleItem) => (
              <div key={scaleItem.label} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-on-surface">
                    {scaleItem.label}
                  </span>
                  <span className="font-tabular font-semibold text-secondary">
                    {scaleItem.value}/5
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => {
                    const active = scaleItem.value === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        onClick={() => scaleItem.setter(num)}
                        aria-label={`${scaleItem.label} nível ${num}`}
                        aria-pressed={active}
                        className={`min-h-[44px] rounded-full text-xs font-semibold font-tabular transition-colors ${
                          active
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                        }`}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>

          {/* Ritmo dos pensamentos e data/hora */}
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="mood-thoughts"
                className="block text-xs font-semibold text-on-surface"
              >
                Ritmo dos pensamentos
              </label>
              <select
                id="mood-thoughts"
                value={thoughts}
                onChange={(e) => setThoughts(e.target.value as ThoughtSpeed)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                {THOUGHT_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mood-recorded-at"
                className="block text-xs font-semibold text-on-surface"
              >
                Data e hora do registro
              </label>
              <input
                id="mood-recorded-at"
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="mood-events"
                className="block text-xs font-semibold text-on-surface"
              >
                Contexto ou eventos do dia (opcional)
              </label>
              <input
                id="mood-events"
                type="text"
                value={events}
                onChange={(e) => setEvents(e.target.value)}
                placeholder="Ex.: reunião, caminhada, descanso..."
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div>
              <label
                htmlFor="mood-tags"
                className="block text-xs font-semibold text-on-surface"
              >
                Marcadores separados por vírgula (opcional)
              </label>
              <input
                id="mood-tags"
                type="text"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="Ex.: trabalho, foco, cansaço"
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div>
              <label
                htmlFor="mood-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações pessoais (opcional)
              </label>
              <textarea
                id="mood-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Anotações livres para seu acompanhamento..."
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>
          </section>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Salvando...' : 'Salvar registro de humor'}</span>
          </button>
        </form>
      )}
    </div>
  );
}