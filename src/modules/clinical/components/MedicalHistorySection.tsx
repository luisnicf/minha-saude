import { useEffect, useMemo, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  ArrowDownUp,
  Building2,
  CheckCircle2,
  Edit3,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ExamAttachment } from '../../exams/types';
import { clinicalRepository } from '../repository';
import {
  MEDICAL_HISTORY_TYPE_LABELS,
  type ClinicalRecordBundle,
  type MedicalHistoryEvent,
  type MedicalHistoryEventType,
} from '../types';
import {
  ClinicalAttachmentList,
  ClinicalAttachmentPicker,
} from './ClinicalAttachmentsBlock';

function formatBrDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : iso;
}

interface Props {
  bundle: ClinicalRecordBundle;
  onChanged: () => Promise<void>;
}

export function MedicalHistorySection({ bundle, onChanged }: Props) {
  const [filterType, setFilterType] = useState<'all' | MedicalHistoryEventType>(
    'all'
  );
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MedicalHistoryEvent | null>(null);

  const [eventType, setEventType] =
    useState<MedicalHistoryEventType>('internacao');
  const [title, setTitle] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [locationId, setLocationId] = useState('');
  const [facilityName, setFacilityName] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [doctorNameFree, setDoctorNameFree] = useState('');
  const [description, setDescription] = useState('');
  const [outcome, setOutcome] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MedicalHistoryEvent | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!deleteTarget) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !deleting) {
        setDeleteTarget(null);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [deleteTarget, deleting]);

  const visibleEvents = useMemo(() => {
    const filtered = bundle.medicalHistory.filter((ev) =>
      filterType === 'all' ? true : ev.event_type === filterType
    );
    return [...filtered].sort((a, b) => {
      const timeA = new Date(a.start_date || a.created_at).getTime();
      const timeB = new Date(b.start_date || b.created_at).getTime();
      return sortOrder === 'desc' ? timeB - timeA : timeA - timeB;
    });
  }, [bundle.medicalHistory, filterType, sortOrder]);

  function resetForm() {
    setEditing(null);
    setEventType('internacao');
    setTitle('');
    setStartDate('');
    setEndDate('');
    setLocationId('');
    setFacilityName('');
    setDoctorId('');
    setDoctorNameFree('');
    setDescription('');
    setOutcome('');
    setNotes('');
    setPendingFiles([]);
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(ev: MedicalHistoryEvent) {
    setEditing(ev);
    setEventType(ev.event_type);
    setTitle(ev.title);
    setStartDate(ev.start_date ?? '');
    setEndDate(ev.end_date ?? '');
    setLocationId(ev.location_id ?? '');
    setFacilityName(ev.facility_name ?? '');
    setDoctorId(ev.doctor_id ?? '');
    setDoctorNameFree(ev.doctor_name_free ?? '');
    setDescription(ev.description ?? '');
    setOutcome(ev.outcome ?? '');
    setNotes(ev.notes ?? '');
    setPendingFiles([]);
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (!title.trim()) {
      setErrorMsg('Informe o título da ocorrência.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        profile_id: bundle.profileId,
        event_type: eventType,
        title: title.trim(),
        start_date: startDate || null,
        end_date: endDate || null,
        location_id: locationId || null,
        facility_name: locationId ? null : facilityName.trim() || null,
        doctor_id: doctorId || null,
        doctor_name_free: doctorId ? null : doctorNameFree.trim() || null,
        description: description.trim() || null,
        outcome: outcome.trim() || null,
        notes: notes.trim() || null,
      };

      if (editing) {
        await clinicalRepository.updateMedicalHistoryEvent(
          editing.id,
          payload,
          pendingFiles
        );
        setFeedback('Ocorrência atualizada com sucesso.');
      } else {
        await clinicalRepository.createMedicalHistoryEvent(payload, pendingFiles);
        setFeedback('Ocorrência adicionada ao histórico médico.');
      }

      setShowForm(false);
      resetForm();
      await onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o registro.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await clinicalRepository.deleteMedicalHistoryEvent(
        deleteTarget.id,
        bundle.profileId
      );
      setDeleteTarget(null);
      await onChanged();
      setFeedback('Registro removido do histórico médico.');
    } catch {
      setErrorMsg('Não foi possível excluir o registro.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleRemoveAttachment(att: ExamAttachment) {
    await clinicalRepository.removeAttachment(att, bundle.profileId);
    await onChanged();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <Building2 className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Histórico médico
            </h2>
            <p className="text-xs text-on-surface-variant">
              Internações, cirurgias, procedimentos, emergências e eventos relevantes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Registrar evento</span>
        </button>
      </div>

      {/* Filtros e ordenação */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`min-h-[38px] shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              filterType === 'all'
                ? 'bg-tertiary text-tertiary-foreground'
                : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            Todos ({bundle.medicalHistory.length})
          </button>
          {(
            Object.keys(
              MEDICAL_HISTORY_TYPE_LABELS
            ) as MedicalHistoryEventType[]
          ).map((typeKey) => (
            <button
              key={typeKey}
              type="button"
              onClick={() => setFilterType(typeKey)}
              className={`min-h-[38px] shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                filterType === typeKey
                  ? 'bg-tertiary text-tertiary-foreground'
                  : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              {MEDICAL_HISTORY_TYPE_LABELS[typeKey]}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
        >
          <ArrowDownUp className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{sortOrder === 'desc' ? 'Mais recentes' : 'Mais antigos'}</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-tint-sage p-3 text-xs font-semibold text-success shadow-soft"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral p-3 text-xs font-semibold text-coral shadow-soft"
        >
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-on-surface">
              {editing ? 'Editar ocorrência médica' : 'Nova ocorrência médica'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="Fechar formulário"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-surface-container text-on-surface-variant"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mh-type"
                className="block text-xs font-semibold text-on-surface"
              >
                Tipo de ocorrência
              </label>
              <select
                id="mh-type"
                value={eventType}
                onChange={(e) =>
                  setEventType(e.target.value as MedicalHistoryEventType)
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {(
                  Object.keys(
                    MEDICAL_HISTORY_TYPE_LABELS
                  ) as MedicalHistoryEventType[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {MEDICAL_HISTORY_TYPE_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="mh-title"
                className="block text-xs font-semibold text-on-surface"
              >
                Título *
              </label>
              <input
                id="mh-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Apendicectomia, Internação por pneumonia..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mh-start"
                className="block text-xs font-semibold text-on-surface"
              >
                Data inicial
              </label>
              <input
                id="mh-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface font-tabular"
              />
            </div>

            <div>
              <label
                htmlFor="mh-end"
                className="block text-xs font-semibold text-on-surface"
              >
                Data final / alta (opcional)
              </label>
              <input
                id="mh-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface font-tabular"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mh-location"
                className="block text-xs font-semibold text-on-surface"
              >
                Hospital ou estabelecimento cadastrado
              </label>
              <select
                id="mh-location"
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Informar manualmente ou omitir</option>
                {bundle.locations.map((loc) => (
                  <option key={loc.id} value={loc.id}>
                    {loc.name}
                  </option>
                ))}
              </select>
              {!locationId && (
                <input
                  type="text"
                  value={facilityName}
                  onChange={(e) => setFacilityName(e.target.value)}
                  placeholder="Nome do hospital ou clínica (opcional)"
                  className="mt-2 min-h-[40px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                />
              )}
            </div>

            <div>
              <label
                htmlFor="mh-doctor"
                className="block text-xs font-semibold text-on-surface"
              >
                Profissional responsável
              </label>
              <select
                id="mh-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Informar manualmente ou omitir</option>
                {bundle.doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                    {doc.specialty ? ` (${doc.specialty})` : ''}
                  </option>
                ))}
              </select>
              {!doctorId && (
                <input
                  type="text"
                  value={doctorNameFree}
                  onChange={(e) => setDoctorNameFree(e.target.value)}
                  placeholder="Nome do profissional (opcional)"
                  className="mt-2 min-h-[40px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                />
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="mh-desc"
              className="block text-xs font-semibold text-on-surface"
            >
              Descrição
            </label>
            <textarea
              id="mh-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Motivo, procedimento realizado ou contexto clínico..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="mh-outcome"
                className="block text-xs font-semibold text-on-surface"
              >
                Resultado ou evolução
              </label>
              <input
                id="mh-outcome"
                type="text"
                value={outcome}
                onChange={(e) => setOutcome(e.target.value)}
                placeholder="Ex.: Alta sem intercorrências, recuperação completa..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="mh-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações
              </label>
              <input
                id="mh-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observações complementares..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>
          </div>

          <ClinicalAttachmentPicker
            pendingFiles={pendingFiles}
            onAddFiles={(files) => setPendingFiles((prev) => [...prev, ...files])}
            onRemovePending={(idx) =>
              setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
            }
            onError={setErrorMsg}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-60"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar evento'}
            </button>
          </div>
        </form>
      )}

      {visibleEvents.length === 0 ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Nenhuma ocorrência encontrada
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Registre internações, cirurgias, procedimentos ou atendimentos de
            emergência para montar uma linha clínica completa.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleEvents.map((ev) => {
            const startLabel = formatBrDate(ev.start_date);
            const endLabel = formatBrDate(ev.end_date);
            const facility = ev.location_name || ev.facility_name;
            const doctor = ev.doctor_name || ev.doctor_name_free;

            return (
              <li
                key={ev.id}
                className="rounded-xl bg-surface-container-low p-4 shadow-soft"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-tint-slate px-2.5 py-0.5 text-[11px] font-semibold text-tertiary">
                        {MEDICAL_HISTORY_TYPE_LABELS[ev.event_type]}
                      </span>
                      {startLabel && (
                        <span className="text-xs text-on-surface-variant font-tabular">
                          {startLabel}
                          {endLabel && endLabel !== startLabel
                            ? ` a ${endLabel}`
                            : ''}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1.5 text-base font-semibold text-on-surface">
                      {ev.title}
                    </h3>

                    {(facility || doctor) && (
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        {facility ? `Local: ${facility}` : ''}
                        {facility && doctor ? ' • ' : ''}
                        {doctor ? `Profissional: ${doctor}` : ''}
                      </p>
                    )}

                    {ev.description && (
                      <p className="mt-2 text-xs leading-relaxed text-on-surface">
                        {ev.description}
                      </p>
                    )}
                    {ev.outcome && (
                      <p className="mt-1 text-xs text-primary">
                        <strong>Evolução:</strong> {ev.outcome}
                      </p>
                    )}
                    {ev.notes && (
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Obs.: {ev.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      aria-label={`Editar evento ${ev.title}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ev)}
                      aria-label={`Excluir evento ${ev.title}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <ClinicalAttachmentList
                  attachments={ev.attachments}
                  onRemove={handleRemoveAttachment}
                  compact
                />
              </li>
            );
          })}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão de ocorrência médica"
          className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/40 p-5"
          onClick={() => {
            if (!deleting) setDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-sm space-y-4 rounded-xl bg-surface-container-lowest p-5 shadow-soft-elevated"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg text-on-surface">
              Excluir ocorrência?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Deseja remover <strong>{deleteTarget.title}</strong> do histórico
              médico?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-xs font-semibold text-coral-foreground disabled:opacity-60"
              >
                {deleting ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
