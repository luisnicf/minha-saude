import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useProfile } from '../profile/ProfileProvider';
import { format } from 'date-fns';
import { ArrowLeft, Plus, Save } from 'lucide-react';
import { appointmentsRepository } from './repository';
import type {
  AppointmentStatus,
  AppointmentWithDetails,
  Doctor,
  Location,
  LocationType,
} from './types';

function toLocalDateTime(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  }
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

export function AppointmentFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [allAppointments, setAllAppointments] = useState<AppointmentWithDetails[]>([]);

  const [title, setTitle] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [dateTime, setDateTime] = useState(() => toLocalDateTime());
  const [reason, setReason] = useState('');
  const [preparation, setPreparation] = useState('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<AppointmentStatus>('agendada');
  const [parentAppointmentId, setParentAppointmentId] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState<string>('60');

  const [showNewDoctor, setShowNewDoctor] = useState(false);
  const [newDoctorName, setNewDoctorName] = useState('');
  const [newDoctorSpecialty, setNewDoctorSpecialty] = useState('');

  const [showNewLocation, setShowNewLocation] = useState(false);
  const [newLocationName, setNewLocationName] = useState('');
  const [newLocationType, setNewLocationType] = useState<LocationType>('clinica');
  const [newLocationAddress, setNewLocationAddress] = useState('');

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadFormData = useCallback(async () => {
    setLoading(true);
    try {
      const [docs, locs, appts] = await Promise.all([
        appointmentsRepository.listDoctors(activeProfileId),
        appointmentsRepository.listLocations(activeProfileId),
        appointmentsRepository.listAppointments(),
      ]);
      setDoctors(docs);
      setLocations(locs);
      setAllAppointments(appts.filter((a) => a.id !== id));

      if (id) {
        const current = await appointmentsRepository.getAppointmentById(id, activeProfileId);
        if (!current) {
          setNotFound(true);
          setErrorMessage('Consulta não encontrada.');
          return;
        }
        setTitle(current.title);
        setDoctorId(current.doctor_id ?? '');
        setLocationId(current.location_id ?? '');
        setDateTime(toLocalDateTime(current.date_time));
        setReason(current.reason ?? '');
        setPreparation(current.preparation ?? '');
        setNotes(current.notes ?? '');
        setStatus(current.status);
        setParentAppointmentId(current.parent_appointment_id ?? '');
        setReminderMinutes(
          current.reminder_minutes !== null &&
            current.reminder_minutes !== undefined
            ? String(current.reminder_minutes)
            : ''
        );
      }
    } catch (error) {
      console.error('Erro ao carregar formulário de consulta:', error);
      setErrorMessage('Não foi possível carregar os dados da consulta.');
    } finally {
      setLoading(false);
    }
  }, [id, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadFormData());
  }, [loadFormData]);

  async function handleAddDoctor() {
    if (!newDoctorName.trim()) return;
    try {
      const created = await appointmentsRepository.createDoctor({
        name: newDoctorName.trim(),
        specialty: newDoctorSpecialty.trim() || undefined,
      });
      setDoctors((prev) => [...prev, created]);
      setDoctorId(created.id);
      setNewDoctorName('');
      setNewDoctorSpecialty('');
      setShowNewDoctor(false);
    } catch (error) {
      console.error('Erro ao cadastrar profissional:', error);
    }
  }

  async function handleAddLocation() {
    if (!newLocationName.trim()) return;
    try {
      const created = await appointmentsRepository.createLocation({
        name: newLocationName.trim(),
        type: newLocationType,
        address: newLocationAddress.trim() || undefined,
      });
      setLocations((prev) => [...prev, created]);
      setLocationId(created.id);
      setNewLocationName('');
      setNewLocationAddress('');
      setShowNewLocation(false);
    } catch (error) {
      console.error('Erro ao cadastrar local:', error);
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!title.trim()) {
      setErrorMessage('Informe o título ou especialidade da consulta.');
      return;
    }

    const parsedDate = new Date(dateTime);
    if (!dateTime || Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('Informe uma data e hora válidas.');
      return;
    }

    const parsedReminder =
      reminderMinutes === '' ? null : Number(reminderMinutes);

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        doctor_id: doctorId || null,
        location_id: locationId || null,
        date_time: parsedDate.toISOString(),
        reason: reason.trim() || undefined,
        preparation: preparation.trim() || undefined,
        notes: notes.trim() || undefined,
        status,
        parent_appointment_id: parentAppointmentId || null,
        reminder_minutes: parsedReminder,
      };

      if (isEditing && id) {
        await appointmentsRepository.updateAppointment(id, payload, activeProfileId);
      } else {
        await appointmentsRepository.createAppointment({ ...payload, profile_id: activeProfileId });
      }

      navigate('/agenda', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar consulta:', error);
      setErrorMessage('Não foi possível salvar a consulta.');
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
            Agenda e consultas
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar consulta' : 'Nova consulta'}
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
            Esta consulta pode ter sido excluída ou não existe neste perfil.
          </p>
          <button
            type="button"
            onClick={() => navigate('/agenda', { replace: true })}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Voltar para consultas
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="appt-title"
                className="block text-xs font-semibold text-on-surface"
              >
                Título ou motivo principal
              </label>
              <input
                id="appt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Cardiologia, retorno de exames, odontologia"
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="appt-datetime"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Data e hora
                </label>
                <input
                  id="appt-datetime"
                  type="datetime-local"
                  value={dateTime}
                  onChange={(e) => setDateTime(e.target.value)}
                  required
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="appt-status"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Situação
                </label>
                <select
                  id="appt-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AppointmentStatus)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  <option value="agendada">Agendada</option>
                  <option value="realizada">Realizada</option>
                  <option value="cancelada">Cancelada</option>
                  <option value="nao_compareceu">Não compareceu</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="appt-reminder"
                className="block text-xs font-semibold text-on-surface"
              >
                Lembrete local antes da consulta
              </label>
              <select
                id="appt-reminder"
                value={reminderMinutes}
                onChange={(e) => setReminderMinutes(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                <option value="">Sem lembrete</option>
                <option value="15">15 minutos antes</option>
                <option value="30">30 minutos antes</option>
                <option value="60">1 hora antes</option>
                <option value="120">2 horas antes</option>
                <option value="1440">1 dia antes</option>
              </select>
            </div>
          </section>

          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="appt-doctor"
                  className="text-xs font-semibold text-on-surface"
                >
                  Profissional (opcional)
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewDoctor((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-tertiary hover:bg-surface-container"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Novo</span>
                </button>
              </div>

              <select
                id="appt-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                <option value="">Não informado</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                    {d.specialty ? ` • ${d.specialty}` : ''}
                  </option>
                ))}
              </select>

              {showNewDoctor && (
                <div className="mt-2.5 space-y-2 rounded-xl bg-surface-container p-3">
                  <input
                    type="text"
                    value={newDoctorName}
                    onChange={(e) => setNewDoctorName(e.target.value)}
                    placeholder="Nome do profissional"
                    className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  />
                  <input
                    type="text"
                    value={newDoctorSpecialty}
                    onChange={(e) => setNewDoctorSpecialty(e.target.value)}
                    placeholder="Especialidade (opcional)"
                    className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddDoctor()}
                    className="min-h-[44px] rounded-full bg-tertiary px-4 py-2 text-xs font-semibold text-tertiary-foreground"
                  >
                    Adicionar profissional
                  </button>
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="appt-location"
                  className="text-xs font-semibold text-on-surface"
                >
                  Local ou unidade (opcional)
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewLocation((v) => !v)}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full px-2.5 text-xs font-semibold text-tertiary hover:bg-surface-container"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Novo</span>
                </button>
              </div>

              <select
                id="appt-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="mt-1 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                <option value="">Não informado</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>

              {showNewLocation && (
                <div className="mt-2.5 space-y-2 rounded-xl bg-surface-container p-3">
                  <input
                    type="text"
                    value={newLocationName}
                    onChange={(e) => setNewLocationName(e.target.value)}
                    placeholder="Nome da clínica, hospital ou laboratório"
                    className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  />
                  <select
                    value={newLocationType}
                    onChange={(e) =>
                      setNewLocationType(e.target.value as LocationType)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  >
                    <option value="clinica">Clínica</option>
                    <option value="hospital">Hospital</option>
                    <option value="laboratorio">Laboratório</option>
                    <option value="consultorio">Consultório</option>
                  </select>
                  <input
                    type="text"
                    value={newLocationAddress}
                    onChange={(e) => setNewLocationAddress(e.target.value)}
                    placeholder="Endereço (opcional)"
                    className="min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddLocation()}
                    className="min-h-[44px] rounded-full bg-tertiary px-4 py-2 text-xs font-semibold text-tertiary-foreground"
                  >
                    Adicionar local
                  </button>
                </div>
              )}
            </div>

            {allAppointments.length > 0 && (
              <div>
                <label
                  htmlFor="appt-parent"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Vincular como retorno de consulta anterior (opcional)
                </label>
                <select
                  id="appt-parent"
                  value={parentAppointmentId}
                  onChange={(e) => setParentAppointmentId(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  <option value="">Nenhum vínculo</option>
                  {allAppointments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="appt-reason"
                className="block text-xs font-semibold text-on-surface"
              >
                Motivo / queixas para levar (opcional)
              </label>
              <input
                id="appt-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Ex.: revisar exames recentes, ajustar dose..."
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div>
              <label
                htmlFor="appt-prep"
                className="block text-xs font-semibold text-on-surface"
              >
                Preparo ou documentos necessários (opcional)
              </label>
              <textarea
                id="appt-prep"
                rows={2}
                value={preparation}
                onChange={(e) => setPreparation(e.target.value)}
                placeholder="Ex.: levar receitas anteriores, documento..."
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div>
              <label
                htmlFor="appt-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações adicionais (opcional)
              </label>
              <textarea
                id="appt-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface"
              />
            </div>
          </section>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Salvando...' : 'Salvar consulta'}</span>
          </button>
        </form>
      )}
    </div>
  );
}