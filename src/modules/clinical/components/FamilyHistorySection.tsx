import { useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Plus, Trash2, Users, X } from 'lucide-react';
import { clinicalRepository } from '../repository';
import {
  FAMILY_RELATIONSHIPS,
  RELATIVE_STATUS_LABELS,
  type ClinicalRecordBundle,
  type FamilyHistoryEntry,
  type RelativeStatus,
} from '../types';

interface Props {
  bundle: ClinicalRecordBundle;
  onChanged: () => Promise<void>;
}

export function FamilyHistorySection({ bundle, onChanged }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<FamilyHistoryEntry | null>(null);

  const [relationship, setRelationship] = useState<string>(
    FAMILY_RELATIONSHIPS[0]
  );
  const [conditionName, setConditionName] = useState('');
  const [onsetAge, setOnsetAge] = useState('');
  const [relativeStatus, setRelativeStatus] = useState<string>('');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FamilyHistoryEntry | null>(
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

  function resetForm() {
    setEditing(null);
    setRelationship(FAMILY_RELATIONSHIPS[0]);
    setConditionName('');
    setOnsetAge('');
    setRelativeStatus('');
    setNotes('');
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(item: FamilyHistoryEntry) {
    setEditing(item);
    setRelationship(item.relationship);
    setConditionName(item.condition_name);
    setOnsetAge(
      item.onset_age !== null && item.onset_age !== undefined
        ? String(item.onset_age)
        : ''
    );
    setRelativeStatus(item.relative_status ?? '');
    setNotes(item.notes ?? '');
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (!conditionName.trim()) {
      setErrorMsg('Informe a condição ou doença registrada na família.');
      return;
    }

    const parsedAge = onsetAge.trim() ? Number(onsetAge) : null;
    if (onsetAge.trim() && (parsedAge === null || Number.isNaN(parsedAge))) {
      setErrorMsg('Informe uma idade aproximada válida (em anos).');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        profile_id: bundle.profileId,
        relationship,
        condition_name: conditionName.trim(),
        onset_age: parsedAge,
        relative_status: (relativeStatus || null) as RelativeStatus | null,
        notes: notes.trim() || null,
      };

      if (editing) {
        await clinicalRepository.updateFamilyHistory(editing.id, payload);
        setFeedback('Antecedente familiar atualizado.');
      } else {
        await clinicalRepository.createFamilyHistory(payload);
        setFeedback('Antecedente familiar adicionado.');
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
      await clinicalRepository.deleteFamilyHistory(
        deleteTarget.id,
        bundle.profileId
      );
      setDeleteTarget(null);
      await onChanged();
      setFeedback('Registro removido do histórico familiar.');
    } catch {
      setErrorMsg('Não foi possível excluir o registro.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-lavender text-secondary">
            <Users className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Histórico familiar
            </h2>
            <p className="text-xs text-on-surface-variant">
              Condições presentes na família informadas apenas quando conhecidas.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Adicionar</span>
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
              {editing ? 'Editar antecedente familiar' : 'Novo antecedente familiar'}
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
                htmlFor="fam-rel"
                className="block text-xs font-semibold text-on-surface"
              >
                Parentesco *
              </label>
              <select
                id="fam-rel"
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {FAMILY_RELATIONSHIPS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fam-condition"
                className="block text-xs font-semibold text-on-surface"
              >
                Condição ou doença *
              </label>
              <input
                id="fam-condition"
                type="text"
                required
                value={conditionName}
                onChange={(e) => setConditionName(e.target.value)}
                placeholder="Ex.: Diabetes tipo 2, Hipertensão, Infarto..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="fam-age"
                className="block text-xs font-semibold text-on-surface"
              >
                Idade aproximada de início (opcional)
              </label>
              <input
                id="fam-age"
                type="number"
                min={0}
                max={120}
                value={onsetAge}
                onChange={(e) => setOnsetAge(e.target.value)}
                placeholder="Ex.: 55"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface font-tabular"
              />
            </div>

            <div>
              <label
                htmlFor="fam-status"
                className="block text-xs font-semibold text-on-surface"
              >
                Situação do familiar (opcional)
              </label>
              <select
                id="fam-status"
                value={relativeStatus}
                onChange={(e) => setRelativeStatus(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                <option value="">Não informar</option>
                {(Object.keys(RELATIVE_STATUS_LABELS) as RelativeStatus[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {RELATIVE_STATUS_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="fam-notes"
              className="block text-xs font-semibold text-on-surface"
            >
              Observações
            </label>
            <textarea
              id="fam-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Detalhes adicionais informados pela família..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
            />
          </div>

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
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar registro'}
            </button>
          </div>
        </form>
      )}

      {bundle.familyHistory.length === 0 ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Nenhum antecedente familiar registrado
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Adicione condições conhecidas na família quando relevante para
            rastreamento preventivo e consultas médicas.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {bundle.familyHistory.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-2 rounded-xl bg-surface-container-low p-4 shadow-soft"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-tint-lavender px-2.5 py-0.5 text-[11px] font-semibold text-secondary">
                    {item.relationship}
                  </span>
                  {item.onset_age !== null && item.onset_age !== undefined && (
                    <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-on-surface-variant font-tabular">
                      Início aprox.: {item.onset_age} anos
                    </span>
                  )}
                  {item.relative_status &&
                    item.relative_status !== 'desconhecido' && (
                      <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-on-surface-variant">
                        {RELATIVE_STATUS_LABELS[item.relative_status]}
                      </span>
                    )}
                </div>

                <h3 className="mt-1.5 text-sm font-semibold text-on-surface">
                  {item.condition_name}
                </h3>
                {item.notes && (
                  <p className="mt-1 text-xs text-on-surface-variant">
                    {item.notes}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => openEdit(item)}
                  aria-label={`Editar antecedente ${item.condition_name}`}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                >
                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(item)}
                  aria-label={`Excluir antecedente ${item.condition_name}`}
                  className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar exclusão de histórico familiar"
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
              Excluir antecedente?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Deseja remover{' '}
              <strong>
                {deleteTarget.relationship}: {deleteTarget.condition_name}
              </strong>{' '}
              do histórico familiar?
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
