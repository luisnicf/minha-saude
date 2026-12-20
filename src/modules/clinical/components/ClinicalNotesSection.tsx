import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import {
  BookOpen,
  Calendar,
  CheckCircle2,
  Edit3,
  FileText,
  NotebookPen,
  Plus,
  Stethoscope,
  Trash2,
  X,
} from 'lucide-react';
import type { ExamAttachment } from '../../exams/types';
import { sortAppointmentsNewestFirst } from '../helpers';
import { clinicalRepository } from '../repository';
import {
  CLINICAL_NOTE_CATEGORY_LABELS,
  type ClinicalNote,
  type ClinicalNoteCategory,
  type ClinicalRecordBundle,
} from '../types';
import {
  ClinicalAttachmentList,
  ClinicalAttachmentPicker,
} from './ClinicalAttachmentsBlock';

function toLocalDateTimeInput(iso?: string): string {
  const date = iso ? parseISO(iso) : new Date();
  const valid = isValid(date) ? date : new Date();
  return format(valid, "yyyy-MM-dd'T'HH:mm");
}

function formatBrDateTime(iso: string): string {
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, "dd/MM/yyyy 'às' HH:mm") : iso;
}

interface Props {
  bundle: ClinicalRecordBundle;
  onChanged: () => Promise<void>;
}

export function ClinicalNotesSection({ bundle, onChanged }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClinicalNote | null>(null);

  const [title, setTitle] = useState('');
  const [recordedAt, setRecordedAt] = useState(() => toLocalDateTimeInput());
  const [category, setCategory] = useState<ClinicalNoteCategory>('geral');
  const [content, setContent] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [appointmentId, setAppointmentId] = useState('');
  const [examId, setExamId] = useState('');
  const [journalEntryId, setJournalEntryId] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicalNote | null>(null);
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

  function resetForm() {
    setEditing(null);
    setTitle('');
    setRecordedAt(toLocalDateTimeInput());
    setCategory('geral');
    setContent('');
    setDoctorId('');
    setAppointmentId('');
    setExamId('');
    setJournalEntryId('');
    setPendingFiles([]);
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(note: ClinicalNote) {
    setEditing(note);
    setTitle(note.title);
    setRecordedAt(toLocalDateTimeInput(note.recorded_at));
    setCategory(note.category);
    setContent(note.content);
    setDoctorId(note.doctor_id ?? '');
    setAppointmentId(note.appointment_id ?? '');
    setExamId(note.exam_id ?? '');
    setJournalEntryId(note.journal_entry_id ?? '');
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
      setErrorMsg('Informe um título para a observação clínica.');
      return;
    }
    if (!content.trim()) {
      setErrorMsg('Escreva o conteúdo da observação clínica.');
      return;
    }
    const parsedDate = new Date(recordedAt);
    if (!recordedAt || Number.isNaN(parsedDate.getTime())) {
      setErrorMsg('Informe uma data e hora válidas.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        profile_id: bundle.profileId,
        title: title.trim(),
        recorded_at: parsedDate.toISOString(),
        category,
        content: content.trim(),
        doctor_id: doctorId || null,
        appointment_id: appointmentId || null,
        exam_id: examId || null,
        journal_entry_id: journalEntryId || null,
      };

      if (editing) {
        await clinicalRepository.updateClinicalNote(
          editing.id,
          payload,
          pendingFiles
        );
        setFeedback('Observação clínica atualizada.');
      } else {
        await clinicalRepository.createClinicalNote(payload, pendingFiles);
        setFeedback('Observação clínica salva.');
      }

      setShowForm(false);
      resetForm();
      await onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a observação.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await clinicalRepository.deleteClinicalNote(
        deleteTarget.id,
        bundle.profileId
      );
      setDeleteTarget(null);
      await onChanged();
      setFeedback('Observação clínica excluída.');
    } catch {
      setErrorMsg('Não foi possível excluir a observação.');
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
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            <NotebookPen className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Observações clínicas
            </h2>
            <p className="text-xs text-on-surface-variant">
              Anotações clínicas separadas do Diário pessoal, com vínculos opcionais.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Nova observação</span>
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
              {editing ? 'Editar observação clínica' : 'Nova observação clínica'}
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
                htmlFor="cn-title"
                className="block text-xs font-semibold text-on-surface"
              >
                Título *
              </label>
              <input
                id="cn-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex.: Orientações pós-consulta, evolução clínica..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="cn-category"
                className="block text-xs font-semibold text-on-surface"
              >
                Categoria
              </label>
              <select
                id="cn-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as ClinicalNoteCategory)
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {(
                  Object.keys(
                    CLINICAL_NOTE_CATEGORY_LABELS
                  ) as ClinicalNoteCategory[]
                ).map((k) => (
                  <option key={k} value={k}>
                    {CLINICAL_NOTE_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cn-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Data e hora
              </label>
              <input
                id="cn-date"
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface font-tabular"
              />
            </div>

            <div>
              <label
                htmlFor="cn-doctor"
                className="block text-xs font-semibold text-on-surface"
              >
                Profissional relacionado (opcional)
              </label>
              <select
                id="cn-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Nenhum</option>
                {bundle.doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                    {doc.specialty ? ` (${doc.specialty})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="cn-content"
              className="block text-xs font-semibold text-on-surface"
            >
              Conteúdo *
            </label>
            <textarea
              id="cn-content"
              rows={4}
              required
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Registre orientações médicas, evoluções ou pontos importantes para acompanhamento..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface"
            />
          </div>

          {/* Associações opcionais com outros módulos */}
          <div className="grid gap-3 rounded-xl bg-surface-container p-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="cn-appt"
                className="block text-[11px] font-semibold text-on-surface-variant"
              >
                Vincular consulta (opcional)
              </label>
              <select
                id="cn-appt"
                value={appointmentId}
                onChange={(e) => setAppointmentId(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs text-on-surface"
              >
                <option value="">Nenhuma</option>
                {sortAppointmentsNewestFirst(bundle.appointments)
                  .slice(0, 30)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cn-exam"
                className="block text-[11px] font-semibold text-on-surface-variant"
              >
                Vincular exame (opcional)
              </label>
              <select
                id="cn-exam"
                value={examId}
                onChange={(e) => setExamId(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs text-on-surface"
              >
                <option value="">Nenhum</option>
                {bundle.exams.slice(0, 30).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cn-journal"
                className="block text-[11px] font-semibold text-on-surface-variant"
              >
                Associar nota do Diário (opcional)
              </label>
              <select
                id="cn-journal"
                value={journalEntryId}
                onChange={(e) => setJournalEntryId(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2.5 text-xs text-on-surface"
              >
                <option value="">Não vincular</option>
                {bundle.journalEntries.slice(0, 30).map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title}
                  </option>
                ))}
              </select>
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
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar observação'}
            </button>
          </div>
        </form>
      )}

      {bundle.clinicalNotes.length === 0 ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Nenhuma observação clínica registrada
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Use este espaço para registrar orientações médicas, resumos de
            consulta e notas clínicas que deseja incluir no documento PDF.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {bundle.clinicalNotes.map((note) => (
            <li
              key={note.id}
              className="rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-tint-lavender px-2.5 py-0.5 text-[11px] font-semibold text-secondary">
                      {CLINICAL_NOTE_CATEGORY_LABELS[note.category]}
                    </span>
                    <span className="text-xs text-on-surface-variant font-tabular">
                      {formatBrDateTime(note.recorded_at)}
                    </span>
                  </div>

                  <h3 className="mt-1.5 text-base font-semibold text-on-surface">
                    {note.title}
                  </h3>

                  <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-on-surface">
                    {note.content}
                  </p>

                  {(note.doctor_name ||
                    note.appointment_title ||
                    note.exam_name ||
                    note.journal_entry_title) && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {note.doctor_name && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-on-surface-variant">
                          <Stethoscope className="h-3 w-3" aria-hidden="true" />
                          {note.doctor_name}
                        </span>
                      )}
                      {note.appointment_id && note.appointment_title && (
                        <Link
                          to={`/agenda/${note.appointment_id}/editar`}
                          className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-tertiary hover:underline"
                        >
                          <Calendar className="h-3 w-3" aria-hidden="true" />
                          {note.appointment_title}
                        </Link>
                      )}
                      {note.exam_id && note.exam_name && (
                        <Link
                          to={`/exames/${note.exam_id}/editar`}
                          className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-tertiary hover:underline"
                        >
                          <FileText className="h-3 w-3" aria-hidden="true" />
                          {note.exam_name}
                        </Link>
                      )}
                      {note.journal_entry_id && note.journal_entry_title && (
                        <Link
                          to={`/diario/${note.journal_entry_id}/editar`}
                          className="inline-flex items-center gap-1 rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-secondary hover:underline"
                        >
                          <BookOpen className="h-3 w-3" aria-hidden="true" />
                          Diário: {note.journal_entry_title}
                        </Link>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => openEdit(note)}
                    aria-label={`Editar observação ${note.title}`}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(note)}
                    aria-label={`Excluir observação ${note.title}`}
                    className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <ClinicalAttachmentList
                attachments={note.attachments}
                onRemove={handleRemoveAttachment}
                compact
              />
            </li>
          ))}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão de observação clínica"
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
              Excluir observação?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Deseja remover <strong>{deleteTarget.title}</strong> das
              observações clínicas?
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
