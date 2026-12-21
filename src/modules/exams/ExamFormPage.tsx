import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Paperclip, Save, Trash2 } from 'lucide-react';
import { suppressAutoLockTemporarily } from '../../core/security/appLockProvider';
import { formatFileSize } from '../../core/storage/attachmentStorage';
import {
  ALLOWED_ATTACHMENT_ACCEPT,
  validateAttachmentFile,
} from '../../core/storage/attachmentValidation';
import { appointmentsRepository } from '../appointments/repository';
import type {
  AppointmentWithDetails,
  Doctor,
  Location,
} from '../appointments/types';
import { useProfile } from '../profile/ProfileProvider';
import { examsRepository } from './repository';
import {
  EXAM_CATEGORIES,
  type ExamAttachment,
  type ExamStatus,
} from './types';

function todayDateInput(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function ExamFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [appointments, setAppointments] = useState<AppointmentWithDetails[]>([]);

  const [name, setName] = useState('');
  const [category, setCategory] = useState(EXAM_CATEGORIES[0]);
  const [status, setStatus] = useState<ExamStatus>('resultado_disponivel');
  const [requestedAt, setRequestedAt] = useState('');
  const [performedAt, setPerformedAt] = useState(() => todayDateInput());
  const [doctorId, setDoctorId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [appointmentId, setAppointmentId] = useState('');
  const [notes, setNotes] = useState('');

  const [existingAttachments, setExistingAttachments] = useState<ExamAttachment[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);

  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadForm = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    try {
      const [docs, locs, appts] = await Promise.all([
        appointmentsRepository.listDoctors(activeProfileId),
        appointmentsRepository.listLocations(activeProfileId),
        appointmentsRepository.listAppointments(activeProfileId),
      ]);
      setDoctors(docs);
      setLocations(locs);
      setAppointments(appts);

      if (id) {
        const exam = await examsRepository.getById(id, activeProfileId);
        if (!exam) {
          setNotFound(true);
          setErrorMessage('Exame não encontrado neste perfil.');
          return;
        }
        setName(exam.name);
        setCategory(exam.category || EXAM_CATEGORIES[0]);
        setStatus(exam.status);
        setRequestedAt(exam.requested_at ? exam.requested_at.slice(0, 10) : '');
        setPerformedAt(exam.performed_at ? exam.performed_at.slice(0, 10) : '');
        setDoctorId(exam.doctor_id ?? '');
        setLocationId(exam.location_id ?? '');
        setAppointmentId(exam.appointment_id ?? '');
        setNotes(exam.notes ?? '');
        setExistingAttachments(exam.attachments);
      }
    } catch (error) {
      console.error('Erro ao carregar formulário de exame:', error);
      setErrorMessage('Não foi possível carregar os dados do exame.');
    } finally {
      setLoading(false);
    }
  }, [id, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadForm());
  }, [loadForm]);

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (selected.length === 0) return;

    setErrorMessage(null);
    const valid: File[] = [];

    for (const file of selected) {
      const check = validateAttachmentFile(file);
      if (!check.valid) {
        setErrorMessage(
          check.error ?? 'Formato ou tamanho de arquivo não suportado.'
        );
        continue;
      }
      valid.push(file);
    }

    if (valid.length > 0) {
      setNewFiles((prev) => [...prev, ...valid]);
    }
  }

  function handleRemovePendingFile(index: number) {
    setNewFiles((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleDeleteExistingAttachment(att: ExamAttachment) {
    try {
      await examsRepository.removeAttachment(att, activeProfileId);
      setExistingAttachments((prev) => prev.filter((a) => a.id !== att.id));
    } catch (error) {
      console.error('Erro ao remover anexo:', error);
      setErrorMessage('Não foi possível remover o anexo.');
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!name.trim()) {
      setErrorMessage('Informe o nome do exame.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        category: category || undefined,
        status,
        requested_at: requestedAt || null,
        performed_at: performedAt || null,
        doctor_id: doctorId || null,
        location_id: locationId || null,
        appointment_id: appointmentId || null,
        notes: notes.trim() || undefined,
      };

      if (isEditing && id) {
        await examsRepository.update(id, payload, newFiles, activeProfileId);
      } else {
        await examsRepository.create(
          { ...payload, profile_id: activeProfileId },
          newFiles
        );
      }

      navigate('/exames', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar exame:', error);
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o exame.'
      );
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
            Registros e anexos
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar exame' : 'Novo exame'}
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
            Este exame pode ter sido excluído ou não existe neste perfil.
          </p>
          <button
            type="button"
            onClick={() => navigate('/exames', { replace: true })}
            className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
          >
            Voltar para exames
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="exam-name"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome do exame
              </label>
              <input
                id="exam-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Hemograma completo, Eletrocardiograma..."
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exam-category"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Categoria
                </label>
                <select
                  id="exam-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  {EXAM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="exam-status"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Etapa
                </label>
                <select
                  id="exam-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ExamStatus)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  <option value="solicitado">Solicitado</option>
                  <option value="agendado">Agendado</option>
                  <option value="realizado">Realizado</option>
                  <option value="resultado_disponivel">Resultado disponível</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="exam-requested"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Data de solicitação (opcional)
                </label>
                <input
                  id="exam-requested"
                  type="date"
                  value={requestedAt}
                  onChange={(e) => setRequestedAt(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                />
              </div>

              <div>
                <label
                  htmlFor="exam-performed"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Data de realização (opcional)
                </label>
                <input
                  id="exam-performed"
                  type="date"
                  value={performedAt}
                  onChange={(e) => setPerformedAt(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <div>
              <label
                htmlFor="exam-location"
                className="block text-xs font-semibold text-on-surface"
              >
                Local ou laboratório (opcional)
              </label>
              <select
                id="exam-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              >
                <option value="">Não informado</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="exam-doctor"
                className="block text-xs font-semibold text-on-surface"
              >
                Profissional solicitante (opcional)
              </label>
              <select
                id="exam-doctor"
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

            {appointments.length > 0 && (
              <div>
                <label
                  htmlFor="exam-appt"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Vincular a uma consulta (opcional)
                </label>
                <select
                  id="exam-appt"
                  value={appointmentId}
                  onChange={(e) => setAppointmentId(e.target.value)}
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
                >
                  <option value="">Nenhuma consulta vinculada</option>
                  {appointments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="exam-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações ou anotações pessoais (opcional)
              </label>
              <textarea
                id="exam-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: pontos para comentar na próxima consulta..."
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>
          </section>

          <section className="space-y-3 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-sm font-semibold text-on-surface">
              Anexos locais (PDF ou imagem, até 15 MB)
            </h2>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high">
              <Paperclip className="h-4 w-4 text-tertiary" aria-hidden="true" />
              <span>Selecionar arquivo</span>
              <input
                type="file"
                multiple
                accept={ALLOWED_ATTACHMENT_ACCEPT}
                onClick={() => suppressAutoLockTemporarily(90_000)}
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            {existingAttachments.length > 0 && (
              <ul className="space-y-2">
                {existingAttachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-surface-container px-3 py-2 text-xs"
                  >
                    <span className="truncate font-medium text-on-surface">
                      {att.file_name} ({formatFileSize(att.file_size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteExistingAttachment(att)}
                      aria-label={`Remover anexo ${att.file_name}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {newFiles.length > 0 && (
              <ul className="space-y-2">
                {newFiles.map((file, idx) => (
                  <li
                    key={`${file.name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-lg bg-tint-slate px-3 py-2 text-xs text-tertiary"
                  >
                    <span className="truncate font-medium">
                      {file.name} ({formatFileSize(file.size)})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemovePendingFile(idx)}
                      className="min-h-[36px] rounded-full px-2.5 text-xs font-semibold hover:bg-tertiary/10"
                    >
                      Remover
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>{saving ? 'Salvando...' : 'Salvar exame'}</span>
          </button>
        </form>
      )}
    </div>
  );
}