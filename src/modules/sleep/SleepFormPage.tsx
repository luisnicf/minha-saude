import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../profile/ProfileProvider';
import { format } from 'date-fns';
import { ArrowLeft, Save } from 'lucide-react';
import { sleepRepository } from './repository';
import { formatDuration, WAKE_FEELINGS } from './types';

function toLocalDateTime(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  }
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

function defaultSleepStart(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  d.setHours(23, 0, 0, 0);
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

function defaultSleepEnd(): string {
  const d = new Date();
  d.setHours(7, 0, 0, 0);
  return format(d, "yyyy-MM-dd'T'HH:mm");
}

export function SleepFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const [sleepStart, setSleepStart] = useState<string>(() => defaultSleepStart());
  const [sleepEnd, setSleepEnd] = useState<string>(() => defaultSleepEnd());
  const [quality, setQuality] = useState<number>(4);
  const [awakeningsCount, setAwakeningsCount] = useState<number>(0);
  const [wakeFeeling, setWakeFeeling] = useState<string>('Descansado(a)');
  const [notes, setNotes] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(isEditing);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadEntry = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const existing = await sleepRepository.getById(id, activeProfileId);
      if (!existing) {
        setNotFound(true);
        setErrorMessage('Registro de sono não encontrado.');
        return;
      }
      setSleepStart(toLocalDateTime(existing.sleep_start));
      setSleepEnd(toLocalDateTime(existing.sleep_end));
      setQuality(existing.quality);
      setAwakeningsCount(existing.awakenings_count);
      setWakeFeeling(existing.wake_feeling || 'Descansado(a)');
      setNotes(existing.notes ?? '');
    } catch (error) {
      console.error('Erro ao carregar sono:', error);
      setErrorMessage('Não foi possível carregar o registro de sono.');
    } finally {
      setLoading(false);
    }
  }, [id, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadEntry());
  }, [loadEntry]);

  const computedMinutes = useMemo(() => {
    const startMs = new Date(sleepStart).getTime();
    const endMs = new Date(sleepEnd).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
      return 0;
    }
    return Math.round((endMs - startMs) / (1000 * 60));
  }, [sleepStart, sleepEnd]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const startDate = new Date(sleepStart);
    const endDate = new Date(sleepEnd);

    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setErrorMessage('Informe horários válidos de início e término.');
      return;
    }

    if (endDate.getTime() <= startDate.getTime()) {
      setErrorMessage('O horário de acordar deve ser posterior ao horário de dormir.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        sleep_start: startDate.toISOString(),
        sleep_end: endDate.toISOString(),
        duration_minutes: computedMinutes,
        quality,
        awakenings_count: Math.max(0, Math.floor(awakeningsCount)),
        wake_feeling: wakeFeeling || undefined,
        notes: notes.trim() || undefined,
      };

      if (isEditing && id) {
        await sleepRepository.update(id, payload, activeProfileId);
      } else {
        await sleepRepository.create({ ...payload, profile_id: activeProfileId });
      }

      navigate('/sono', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar registro de sono:', error);
      setErrorMessage('Não foi possível salvar o registro de sono.');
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
            Descanso e recuperação
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar sono' : 'Registrar sono'}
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
            Este registro de sono pode ter sido excluído ou não existe neste perfil.
          </p>
          <button
            type="button"
            onClick={() => navigate('/sono', { replace: true })}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Voltar para sono
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="sleep-start"
                className="block text-xs font-semibold text-on-surface"
              >
                Início do sono
              </label>
              <input
                id="sleep-start"
                type="datetime-local"
                value={sleepStart}
                onChange={(e) => setSleepStart(e.target.value)}
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="sleep-end"
                className="block text-xs font-semibold text-on-surface"
              >
                Fim do sono / horário de acordar
              </label>
              <input
                id="sleep-end"
                type="datetime-local"
                value={sleepEnd}
                onChange={(e) => setSleepEnd(e.target.value)}
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div className="rounded-xl bg-tint-lavender p-3.5">
              <p className="text-xs font-semibold text-secondary">
                Duração calculada
              </p>
              <p className="mt-0.5 font-display text-xl text-on-surface font-tabular">
                {computedMinutes > 0 ? formatDuration(computedMinutes) : '—'}
              </p>
            </div>
          </section>

          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-on-surface">
                  Qualidade percebida (1 a 5)
                </span>
                <span className="font-tabular font-semibold text-secondary">
                  {quality}/5
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((num) => {
                  const active = quality === num;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setQuality(num)}
                      aria-label={`Qualidade do sono ${num}`}
                      aria-pressed={active}
                      className={`min-h-[44px] rounded-full text-xs font-semibold font-tabular transition-colors ${
                        active
                          ? 'bg-secondary text-secondary-foreground'
                          : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {num}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="sleep-awakenings"
                className="block text-xs font-semibold text-on-surface"
              >
                Número de despertares
              </label>
              <input
                id="sleep-awakenings"
                type="number"
                min={0}
                max={30}
                value={awakeningsCount}
                onChange={(e) => setAwakeningsCount(Number(e.target.value))}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="sleep-feeling"
                className="block text-xs font-semibold text-on-surface"
              >
                Sensação ao acordar
              </label>
              <select
                id="sleep-feeling"
                value={wakeFeeling}
                onChange={(e) => setWakeFeeling(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                {WAKE_FEELINGS.map((feeling) => (
                  <option key={feeling} value={feeling}>
                    {feeling}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="sleep-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações (opcional)
              </label>
              <textarea
                id="sleep-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: acordou cedo, ruído externo, leitura antes de dormir..."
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
            <span>{saving ? 'Salvando...' : 'Salvar registro de sono'}</span>
          </button>
        </form>
      )}
    </div>
  );
}