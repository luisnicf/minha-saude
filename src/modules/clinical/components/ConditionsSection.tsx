import { useEffect, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Edit3,
  HeartPulse,
  History,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { ExamAttachment } from '../../exams/types';
import { clinicalRepository } from '../repository';
import {
  CONDITION_CATEGORIES,
  CONDITION_SEVERITY_LABELS,
  CONDITION_STATUS_META,
  type ClinicalCondition,
  type ClinicalConditionHistoryEntry,
  type ClinicalRecordBundle,
  type ConditionSeverity,
  type ConditionStatus,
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

export function ConditionsSection({ bundle, onChanged }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClinicalCondition | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [diagnosedAt, setDiagnosedAt] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [status, setStatus] = useState<ConditionStatus>('ativa');
  const [severity, setSeverity] = useState<string>('');
  const [cidCode, setCidCode] = useState('');
  const [cidDescription, setCidDescription] = useState('');
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ClinicalCondition | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(
    null
  );
  const [historyItems, setHistoryItems] = useState<
    Record<string, ClinicalConditionHistoryEntry[]>
  >({});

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

  const archivedCount = bundle.conditions.filter((c) => Boolean(c.archived_at)).length;
  const visibleConditions = bundle.conditions.filter((c) =>
    showArchived ? true : !c.archived_at
  );

  function resetForm() {
    setEditing(null);
    setName('');
    setCategory('');
    setDiagnosedAt('');
    setDoctorId('');
    setStatus('ativa');
    setSeverity('');
    setCidCode('');
    setCidDescription('');
    setDescription('');
    setNotes('');
    setPendingFiles([]);
    setErrorMsg(null);
  }

  function openNewForm() {
    resetForm();
    setShowForm(true);
    setFeedback(null);
  }

  function openEditForm(cond: ClinicalCondition) {
    setEditing(cond);
    setName(cond.name);
    setCategory(cond.category ?? '');
    setDiagnosedAt(cond.diagnosed_at ?? '');
    setDoctorId(cond.doctor_id ?? '');
    setStatus(cond.status);
    setSeverity(cond.severity ?? '');
    setCidCode(cond.cid_code ?? '');
    setCidDescription(cond.cid_description ?? '');
    setDescription(cond.description ?? '');
    setNotes(cond.notes ?? '');
    setPendingFiles([]);
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (!name.trim()) {
      setErrorMsg('Informe o nome da condição ou diagnóstico.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        profile_id: bundle.profileId,
        name: name.trim(),
        category: category || null,
        diagnosed_at: diagnosedAt || null,
        doctor_id: doctorId || null,
        status,
        severity: (severity || null) as ConditionSeverity | null,
        cid_code: cidCode.trim() || null,
        cid_description: cidDescription.trim() || null,
        description: description.trim() || null,
        notes: notes.trim() || null,
      };

      if (editing) {
        await clinicalRepository.updateCondition(editing.id, payload, pendingFiles);
        if (expandedHistoryId === editing.id) {
          const updatedHistory = await clinicalRepository.listConditionHistory(
            editing.id,
            bundle.profileId
          );
          setHistoryItems((prev) => ({ ...prev, [editing.id]: updatedHistory }));
        }
        setFeedback('Diagnóstico atualizado com sucesso.');
      } else {
        await clinicalRepository.createCondition(payload, pendingFiles);
        setFeedback('Diagnóstico adicionado à ficha clínica.');
      }

      setShowForm(false);
      resetForm();
      await onChanged();
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o diagnóstico.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleArchive(cond: ClinicalCondition) {
    setFeedback(null);
    setErrorMsg(null);
    try {
      const nextArchived = !cond.archived_at;
      await clinicalRepository.setConditionArchived(
        cond.id,
        nextArchived,
        bundle.profileId
      );
      if (expandedHistoryId === cond.id) {
        const updatedHistory = await clinicalRepository.listConditionHistory(
          cond.id,
          bundle.profileId
        );
        setHistoryItems((prev) => ({ ...prev, [cond.id]: updatedHistory }));
      }
      await onChanged();
      setFeedback(
        nextArchived ? 'Diagnóstico arquivado.' : 'Diagnóstico reativado.'
      );
    } catch {
      setErrorMsg('Não foi possível atualizar o arquivamento.');
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await clinicalRepository.deleteCondition(deleteTarget.id, bundle.profileId);
      setDeleteTarget(null);
      await onChanged();
      setFeedback('Diagnóstico excluído.');
    } catch {
      setErrorMsg('Não foi possível excluir o diagnóstico.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleToggleHistory(conditionId: string) {
    if (expandedHistoryId === conditionId) {
      setExpandedHistoryId(null);
      return;
    }
    setExpandedHistoryId(conditionId);
    const list = await clinicalRepository.listConditionHistory(
      conditionId,
      bundle.profileId
    );
    setHistoryItems((prev) => ({ ...prev, [conditionId]: list }));
  }

  async function handleRemoveAttachment(att: ExamAttachment) {
    await clinicalRepository.removeAttachment(att, bundle.profileId);
    await onChanged();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-coral text-coral">
            <HeartPulse className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Problemas de saúde e diagnósticos
            </h2>
            <p className="text-xs text-on-surface-variant">
              Cadastre condições clínicas com ou sem código CID.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {archivedCount > 0 && (
            <button
              type="button"
              onClick={() => setShowArchived((v) => !v)}
              className="min-h-[40px] rounded-full bg-surface-container-low px-3.5 py-1.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container"
            >
              {showArchived
                ? 'Ocultar arquivados'
                : `Arquivados (${archivedCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Adicionar</span>
          </button>
        </div>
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
              {editing ? 'Editar condição clínica' : 'Nova condição ou diagnóstico'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="Fechar formulário"
              className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full bg-surface-container text-on-surface-variant hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="cond-name"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome da condição *
              </label>
              <input
                id="cond-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Hipertensão arterial, Asma, Hipotireoidismo..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="cond-category"
                className="block text-xs font-semibold text-on-surface"
              >
                Categoria
              </label>
              <select
                id="cond-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Selecionar (opcional)</option>
                {CONDITION_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="cond-status"
                className="block text-xs font-semibold text-on-surface"
              >
                Situação
              </label>
              <select
                id="cond-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ConditionStatus)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {(Object.keys(CONDITION_STATUS_META) as ConditionStatus[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {CONDITION_STATUS_META[key].label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="cond-severity"
                className="block text-xs font-semibold text-on-surface"
              >
                Gravidade (opcional)
              </label>
              <select
                id="cond-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Não aplicável</option>
                {(
                  Object.keys(CONDITION_SEVERITY_LABELS) as ConditionSeverity[]
                ).map((key) => (
                  <option key={key} value={key}>
                    {CONDITION_SEVERITY_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cond-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Data do diagnóstico
              </label>
              <input
                id="cond-date"
                type="date"
                value={diagnosedAt}
                onChange={(e) => setDiagnosedAt(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface font-tabular"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="cond-doctor"
                className="block text-xs font-semibold text-on-surface"
              >
                Profissional responsável
              </label>
              <select
                id="cond-doctor"
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Não vinculado</option>
                {bundle.doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                    {doc.specialty ? ` (${doc.specialty})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="cond-cid-code"
                className="block text-xs font-semibold text-on-surface"
              >
                Código CID (opcional)
              </label>
              <input
                id="cond-cid-code"
                type="text"
                value={cidCode}
                onChange={(e) => setCidCode(e.target.value)}
                placeholder="Ex.: I10, J45"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface font-tabular"
              />
            </div>

            <div>
              <label
                htmlFor="cond-cid-desc"
                className="block text-xs font-semibold text-on-surface"
              >
                Descrição do CID (opcional)
              </label>
              <input
                id="cond-cid-desc"
                type="text"
                value={cidDescription}
                onChange={(e) => setCidDescription(e.target.value)}
                placeholder="Descrição opcional"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="cond-desc"
              className="block text-xs font-semibold text-on-surface"
            >
              Descrição clínica
            </label>
            <textarea
              id="cond-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Detalhes do quadro, sintomas principais ou acompanhamento..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
            />
          </div>

          <div>
            <label
              htmlFor="cond-notes"
              className="block text-xs font-semibold text-on-surface"
            >
              Observações
            </label>
            <textarea
              id="cond-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Condutas, recomendações ou lembretes relevantes..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
            />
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
              {saving
                ? 'Salvando...'
                : editing
                  ? 'Salvar alterações'
                  : 'Salvar condição'}
            </button>
          </div>
        </form>
      )}

      {visibleConditions.length === 0 ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Nenhum problema de saúde registrado
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Adicione diagnósticos ativos, controlados ou em investigação para
            manter seu histórico sempre à mão nas consultas.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleConditions.map((cond) => {
            const statusMeta = CONDITION_STATUS_META[cond.status];
            const isArchived = Boolean(cond.archived_at);
            const historyOpen = expandedHistoryId === cond.id;

            return (
              <li
                key={cond.id}
                className={`rounded-xl bg-surface-container-low p-4 shadow-soft ${
                  isArchived ? 'opacity-75' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                      {cond.severity && (
                        <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant">
                          {CONDITION_SEVERITY_LABELS[cond.severity]}
                        </span>
                      )}
                      {cond.category && (
                        <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-on-surface-variant">
                          {cond.category}
                        </span>
                      )}
                      {isArchived && (
                        <span className="rounded-full bg-surface-container-high px-2.5 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                          Arquivado
                        </span>
                      )}
                    </div>

                    <h3 className="mt-1.5 text-base font-semibold text-on-surface">
                      {cond.name}
                    </h3>

                    {cond.cid_code && (
                      <p className="text-xs text-on-surface-variant font-tabular">
                        CID: <strong>{cond.cid_code}</strong>
                        {cond.cid_description ? ` — ${cond.cid_description}` : ''}
                      </p>
                    )}

                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-on-surface-variant">
                      {cond.diagnosed_at && (
                        <span className="font-tabular">
                          Diagnóstico: {formatBrDate(cond.diagnosed_at)}
                        </span>
                      )}
                      {cond.doctor_name && (
                        <span>Profissional: {cond.doctor_name}</span>
                      )}
                    </div>

                    {cond.description && (
                      <p className="mt-2 text-xs leading-relaxed text-on-surface">
                        {cond.description}
                      </p>
                    )}
                    {cond.notes && (
                      <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                        Obs.: {cond.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEditForm(cond)}
                      aria-label={`Editar diagnóstico ${cond.name}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleArchive(cond)}
                      aria-label={
                        isArchived
                          ? `Restaurar diagnóstico ${cond.name}`
                          : `Arquivar diagnóstico ${cond.name}`
                      }
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      {isArchived ? (
                        <ArchiveRestore className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Archive className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(cond)}
                      aria-label={`Excluir diagnóstico ${cond.name}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <ClinicalAttachmentList
                  attachments={cond.attachments}
                  onRemove={handleRemoveAttachment}
                  compact
                />

                <div className="mt-2.5 border-t border-outline-variant/40 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleHistory(cond.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-tertiary hover:underline"
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {historyOpen
                        ? 'Ocultar histórico de alterações'
                        : 'Ver histórico de alterações'}
                    </span>
                  </button>

                  {historyOpen && (
                    <ul className="mt-2 space-y-1.5 rounded-lg bg-surface-container p-3 text-xs">
                      {(historyItems[cond.id] ?? []).length === 0 ? (
                        <li className="text-on-surface-variant">
                          Nenhuma alteração registrada.
                        </li>
                      ) : (
                        (historyItems[cond.id] ?? []).map((h) => (
                          <li key={h.id} className="text-on-surface-variant">
                            <span className="font-tabular font-semibold text-on-surface">
                              {formatBrDate(h.recorded_at)}
                            </span>{' '}
                            — {h.change_summary}
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão de diagnóstico"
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
              Excluir diagnóstico?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Deseja remover <strong>{deleteTarget.name}</strong> da ficha
              clínica? Você também pode optar por arquivá-lo para manter o
              histórico.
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
