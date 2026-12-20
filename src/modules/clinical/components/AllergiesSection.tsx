import { useEffect, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { clinicalRepository } from '../repository';
import {
  ALLERGY_CATEGORY_META,
  ALLERGY_SEVERITY_META,
  ALLERGY_STATUS_LABELS,
  type AllergyCategory,
  type AllergySeverity,
  type AllergyStatus,
  type ClinicalAllergy,
  type ClinicalRecordBundle,
} from '../types';

function formatBrDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : iso;
}

interface Props {
  bundle: ClinicalRecordBundle;
  onChanged: () => Promise<void>;
}

export function AllergiesSection({ bundle, onChanged }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ClinicalAllergy | null>(null);

  const [substance, setSubstance] = useState('');
  const [category, setCategory] = useState<AllergyCategory>('medicamentosa');
  const [reactionType, setReactionType] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [severity, setSeverity] = useState<AllergySeverity>('moderada');
  const [identifiedAt, setIdentifiedAt] = useState('');
  const [status, setStatus] = useState<AllergyStatus>('ativa');
  const [notes, setNotes] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClinicalAllergy | null>(null);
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
    setSubstance('');
    setCategory('medicamentosa');
    setReactionType('');
    setSymptoms('');
    setSeverity('moderada');
    setIdentifiedAt('');
    setStatus('ativa');
    setNotes('');
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(item: ClinicalAllergy) {
    setEditing(item);
    setSubstance(item.substance);
    setCategory(item.category);
    setReactionType(item.reaction_type ?? '');
    setSymptoms(item.symptoms ?? '');
    setSeverity(item.severity);
    setIdentifiedAt(item.identified_at ?? '');
    setStatus(item.status);
    setNotes(item.notes ?? '');
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (!substance.trim()) {
      setErrorMsg('Informe a substância, alimento ou agente.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        profile_id: bundle.profileId,
        substance: substance.trim(),
        category,
        reaction_type: reactionType.trim() || null,
        symptoms: symptoms.trim() || null,
        severity,
        identified_at: identifiedAt || null,
        status,
        notes: notes.trim() || null,
      };

      if (editing) {
        await clinicalRepository.updateAllergy(editing.id, payload);
        setFeedback('Registro atualizado com sucesso.');
      } else {
        await clinicalRepository.createAllergy(payload);
        setFeedback('Alergia ou reação registrada.');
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
      await clinicalRepository.deleteAllergy(deleteTarget.id, bundle.profileId);
      setDeleteTarget(null);
      await onChanged();
      setFeedback('Registro removido.');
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
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-coral text-coral">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Alergias e reações adversas
            </h2>
            <p className="text-xs text-on-surface-variant">
              Separe alergias verdadeiras de efeitos colaterais e intolerâncias.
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
              {editing
                ? 'Editar alergia ou reação'
                : 'Nova alergia, reação adversa ou intolerância'}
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
                htmlFor="allergy-substance"
                className="block text-xs font-semibold text-on-surface"
              >
                Substância ou agente *
              </label>
              <input
                id="allergy-substance"
                type="text"
                required
                value={substance}
                onChange={(e) => setSubstance(e.target.value)}
                placeholder="Ex.: Dipirona, Penicilina, Camarão, Lactose..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="allergy-category"
                className="block text-xs font-semibold text-on-surface"
              >
                Classificação clínica
              </label>
              <select
                id="allergy-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as AllergyCategory)
                }
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {(Object.keys(ALLERGY_CATEGORY_META) as AllergyCategory[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {ALLERGY_CATEGORY_META[key].label}
                    </option>
                  )
                )}
              </select>
              <p className="mt-1 text-[11px] text-on-surface-variant">
                {ALLERGY_CATEGORY_META[category].description}
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="allergy-severity"
                className="block text-xs font-semibold text-on-surface"
              >
                Gravidade
              </label>
              <select
                id="allergy-severity"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as AllergySeverity)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {(Object.keys(ALLERGY_SEVERITY_META) as AllergySeverity[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {ALLERGY_SEVERITY_META[key].label}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="allergy-status"
                className="block text-xs font-semibold text-on-surface"
              >
                Situação
              </label>
              <select
                id="allergy-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as AllergyStatus)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              >
                {(Object.keys(ALLERGY_STATUS_LABELS) as AllergyStatus[]).map(
                  (key) => (
                    <option key={key} value={key}>
                      {ALLERGY_STATUS_LABELS[key]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="allergy-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Data de identificação
              </label>
              <input
                id="allergy-date"
                type="date"
                value={identifiedAt}
                onChange={(e) => setIdentifiedAt(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface font-tabular"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="allergy-reaction"
                className="block text-xs font-semibold text-on-surface"
              >
                Tipo de reação
              </label>
              <input
                id="allergy-reaction"
                type="text"
                value={reactionType}
                onChange={(e) => setReactionType(e.target.value)}
                placeholder="Ex.: Urticária, edema, anafilaxia, náusea..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="allergy-symptoms"
                className="block text-xs font-semibold text-on-surface"
              >
                Descrição dos sintomas
              </label>
              <input
                id="allergy-symptoms"
                type="text"
                value={symptoms}
                onChange={(e) => setSymptoms(e.target.value)}
                placeholder="Ex.: Placas vermelhas, falta de ar, inchaço..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="allergy-notes"
              className="block text-xs font-semibold text-on-surface"
            >
              Observações
            </label>
            <textarea
              id="allergy-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Condutas em caso de exposição, alternativas orientadas por médico..."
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

      {bundle.allergies.length === 0 ? (
        <div className="rounded-xl bg-surface-container-low p-6 text-center shadow-soft">
          <p className="text-sm font-semibold text-on-surface">
            Nenhuma alergia ou reação cadastrada
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Registre alergias a medicamentos, alimentos, agentes ambientais ou
            reações adversas relevantes.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {bundle.allergies.map((item) => {
            const isSevereActive =
              item.severity === 'grave' && item.status !== 'resolvida';
            const sevMeta = ALLERGY_SEVERITY_META[item.severity];
            const catMeta = ALLERGY_CATEGORY_META[item.category];

            return (
              <li
                key={item.id}
                className={`rounded-xl p-4 shadow-soft ${
                  isSevereActive
                    ? 'border border-coral/40 bg-tint-coral/60'
                    : 'bg-surface-container-low'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${sevMeta.badgeClass}`}
                      >
                        {isSevereActive && (
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{sevMeta.label}</span>
                      </span>
                      <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] font-medium text-on-surface-variant">
                        {catMeta.label}
                      </span>
                      <span className="rounded-full bg-surface-container px-2.5 py-0.5 text-[11px] text-on-surface-variant">
                        {ALLERGY_STATUS_LABELS[item.status]}
                      </span>
                    </div>

                    <h3 className="mt-1.5 text-base font-semibold text-on-surface">
                      {item.substance}
                    </h3>

                    {(item.reaction_type || item.identified_at) && (
                      <p className="mt-0.5 text-xs text-on-surface-variant">
                        {item.reaction_type
                          ? `Reação: ${item.reaction_type}`
                          : ''}
                        {item.reaction_type && item.identified_at ? ' • ' : ''}
                        {item.identified_at
                          ? `Identificada em ${formatBrDate(item.identified_at)}`
                          : ''}
                      </p>
                    )}

                    {item.symptoms && (
                      <p className="mt-1.5 text-xs leading-relaxed text-on-surface">
                        Sintomas: {item.symptoms}
                      </p>
                    )}
                    {item.notes && (
                      <p className="mt-1 text-xs text-on-surface-variant">
                        Obs.: {item.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => openEdit(item)}
                      aria-label={`Editar alergia ${item.substance}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Excluir alergia ${item.substance}`}
                      className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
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
          aria-label="Confirmar exclusão de alergia"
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
              Excluir registro?
            </h3>
            <p className="text-xs leading-relaxed text-on-surface-variant">
              Deseja remover <strong>{deleteTarget.substance}</strong> da lista
              de alergias e reações?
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
