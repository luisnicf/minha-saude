import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../profile/ProfileProvider';
import { format } from 'date-fns';
import { ArrowLeft, Clock, Plus, Save, X } from 'lucide-react';
import { appointmentsRepository } from '../appointments/repository';
import type { Doctor } from '../appointments/types';
import { medicationsRepository } from './repository';
import {
  getSuggestedSchedulesForFrequency,
  isSosFrequency,
  MEDICATION_FREQUENCIES,
  MEDICATION_PRESENTATIONS,
  MEDICATION_ROUTES,
} from './types';

function todayIsoDate(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function MedicationFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [name, setName] = useState('');
  const [presentation, setPresentation] = useState(MEDICATION_PRESENTATIONS[0]);
  const [dosage, setDosage] = useState('');
  const [route, setRoute] = useState(MEDICATION_ROUTES[0]);
  const [frequency, setFrequency] = useState<string>(MEDICATION_FREQUENCIES[0]);
  const [schedules, setSchedules] = useState<string[]>(['08:00']);
  const [newScheduleTime, setNewScheduleTime] = useState('20:00');
  const [startDate, setStartDate] = useState(() => todayIsoDate());
  const [endDate, setEndDate] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isSos = isSosFrequency(frequency);

  const loadForm = useCallback(async () => {
    setLoading(true);
    try {
      const docs = await appointmentsRepository.listDoctors(activeProfileId);
      setDoctors(docs);

      if (id) {
        const med = await medicationsRepository.getById(id, activeProfileId);
        if (!med) {
          setNotFound(true);
          setErrorMessage('Medicamento não encontrado.');
          return;
        }
        setName(med.name);
        setPresentation(med.presentation || MEDICATION_PRESENTATIONS[0]);
        setDosage(med.dosage);
        setRoute(med.route || MEDICATION_ROUTES[0]);
        setFrequency(med.frequency);
        if (isSosFrequency(med.frequency)) {
          setSchedules([]);
        } else {
          setSchedules(
            med.schedulesList.length > 0 ? med.schedulesList : ['08:00']
          );
        }
        setStartDate(med.start_date || todayIsoDate());
        setEndDate(med.end_date ?? '');
        setDoctorId(med.doctor_id ?? '');
        setIsActive(med.is_active);
        setNotes(med.notes ?? '');
      }
    } catch (error) {
      console.error('Erro ao carregar medicamento:', error);
      setErrorMessage('Não foi possível carregar os dados do medicamento.');
    } finally {
      setLoading(false);
    }
  }, [id, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadForm());
  }, [loadForm]);

  function handleFrequencyChange(nextFrequency: string) {
    setFrequency(nextFrequency);
    const suggested = getSuggestedSchedulesForFrequency(nextFrequency);
    if (suggested !== null) {
      setSchedules(suggested);
    } else if (schedules.length === 0) {
      setSchedules(['08:00']);
    }
  }

  function handleAddSchedule() {
    if (!newScheduleTime) return;
    setSchedules((prev) => [...new Set([...prev, newScheduleTime])].sort());
  }

  function handleRemoveSchedule(timeToRemove: string) {
    setSchedules((prev) => prev.filter((t) => t !== timeToRemove));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Informe o nome do medicamento.');
      return;
    }

    if (!dosage.trim()) {
      setErrorMessage('Informe a dose ou concentração.');
      return;
    }

    const effectiveStart = startDate || todayIsoDate();
    if (endDate && endDate < effectiveStart) {
      setErrorMessage(
        'A data de término não pode ser anterior à data de início.'
      );
      return;
    }

    if (!isSos && schedules.length === 0) {
      setErrorMessage(
        'Adicione ao menos um horário programado ou selecione "Se necessário (SOS)".'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        presentation: presentation || undefined,
        dosage: dosage.trim(),
        route: route || undefined,
        frequency,
        schedules: isSos ? [] : schedules,
        start_date: effectiveStart,
        end_date: endDate || null,
        doctor_id: doctorId || null,
        is_active: isActive,
        notes: notes.trim() || undefined,
      };

      if (isEditing && id) {
        await medicationsRepository.update(id, payload, activeProfileId);
      } else {
        await medicationsRepository.create({ ...payload, profile_id: activeProfileId });
      }

      navigate('/medicamentos', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar medicamento:', error);
      setErrorMessage('Não foi possível salvar o medicamento.');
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
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Rotina terapêutica
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar medicamento' : 'Novo medicamento'}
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
            Este medicamento pode ter sido excluído ou não existe neste perfil.
          </p>
          <button
            type="button"
            onClick={() => navigate('/medicamentos', { replace: true })}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Voltar para medicamentos
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="med-name"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome do medicamento
              </label>
              <input
                id="med-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Losartana, Vitamina D..."
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="med-dosage"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Dosagem / quantidade
                </label>
                <input
                  id="med-dosage"
                  type="text"
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  placeholder="Ex.: 50 mg ou 1 comprimido"
                  required
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
                />
              </div>

              <div>
                <label
                  htmlFor="med-presentation"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Apresentação
                </label>
                <select
                  id="med-presentation"
                  value={presentation}
                  onChange={(e) => setPresentation(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  {MEDICATION_PRESENTATIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="med-route"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Via de uso
                </label>
                <select
                  id="med-route"
                  value={route}
                  onChange={(e) => setRoute(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  {MEDICATION_ROUTES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="med-frequency"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Frequência
                </label>
                <select
                  id="med-frequency"
                  value={frequency}
                  onChange={(e) => handleFrequencyChange(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  {MEDICATION_FREQUENCIES.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Horários (somente para medicamentos com uso programado) */}
          <section className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              {isSos ? 'Uso sob demanda (SOS)' : 'Horários programados'}
            </h2>

            {isSos ? (
              <p className="rounded-lg bg-surface-container p-3 text-xs leading-relaxed text-on-surface-variant">
                Medicamentos cadastrados como{' '}
                <strong className="text-on-surface">Se necessário (SOS)</strong>{' '}
                não possuem horários fixos e não geram alarmes diários. Você
                poderá registrar cada dose avulsa manualmente na tela de
                Medicamentos sempre que utilizar.
              </p>
            ) : (
              <>
                <p className="text-xs text-on-surface-variant">
                  Os horários sugeridos podem ser ajustados ou personalizados
                  livremente abaixo.
                </p>

                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={newScheduleTime}
                    onChange={(e) => setNewScheduleTime(e.target.value)}
                    aria-label="Novo horário de dose"
                    className="min-h-[48px] rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                  />
                  <button
                    type="button"
                    onClick={handleAddSchedule}
                    className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>Adicionar horário</span>
                  </button>
                </div>

                {schedules.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {schedules.map((time) => (
                      <span
                        key={time}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-tint-sage pl-3 pr-1.5 text-xs font-semibold text-primary font-tabular"
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{time}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveSchedule(time)}
                          aria-label={`Remover horário ${time}`}
                          className="flex h-7 w-7 items-center justify-center rounded-full hover:bg-primary/15"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Período, profissional e status */}
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="med-start"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Data de início
                </label>
                <input
                  id="med-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="med-end"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Data de término (opcional)
                </label>
                <input
                  id="med-end"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="med-doctor"
                className="block text-xs font-semibold text-on-surface"
              >
                Profissional que prescreveu (opcional)
              </label>
              <select
                id="med-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                <option value="">Não informado</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex min-h-[44px] items-center gap-2.5 text-sm font-medium text-on-surface">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 rounded accent-primary"
              />
              <span>
                {isSos
                  ? 'Medicamento ativo (disponível para registro de dose SOS)'
                  : 'Medicamento ativo (habilita lembretes e doses de hoje)'}
              </span>
            </label>

            <div>
              <label
                htmlFor="med-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Orientações ou observações (opcional)
              </label>
              <textarea
                id="med-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: tomar após o café da manhã..."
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
            <span>{saving ? 'Salvando...' : 'Salvar medicamento'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
