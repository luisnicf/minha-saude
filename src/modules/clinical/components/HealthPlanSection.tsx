import { useCallback, useEffect, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  CheckCircle2,
  CreditCard,
  Edit3,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import type { ExamAttachment } from '../../exams/types';
import {
  documentsRepository,
  type HealthPlanRecord,
} from '../documentsRepository';
import { clinicalRepository } from '../repository';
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
  profileId: string;
  onChanged?: () => void;
}

export function HealthPlanSection({ profileId, onChanged }: Props) {
  const [plans, setPlans] = useState<HealthPlanRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<HealthPlanRecord | null>(null);

  const [operatorName, setOperatorName] = useState('');
  const [membershipNumber, setMembershipNumber] = useState('');
  const [planType, setPlanType] = useState('');
  const [holderName, setHolderName] = useState('');
  const [dependents, setDependents] = useState('');
  const [contractedAt, setContractedAt] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [supportPhone, setSupportPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HealthPlanRecord | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const list = await documentsRepository.listHealthPlans(profileId);
      setPlans(list);
    } catch {
      setErrorMsg('Não foi possível carregar os dados do plano de saúde.');
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadPlans());
  }, [loadPlans]);

  function resetForm() {
    setEditing(null);
    setOperatorName('');
    setMembershipNumber('');
    setPlanType('');
    setHolderName('');
    setDependents('');
    setContractedAt('');
    setValidUntil('');
    setSupportPhone('');
    setNotes('');
    setPendingFiles([]);
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(item: HealthPlanRecord) {
    setEditing(item);
    setOperatorName(item.operator_name);
    setMembershipNumber(item.membership_number);
    setPlanType(item.plan_type ?? '');
    setHolderName(item.holder_name ?? '');
    setDependents(item.dependents ?? '');
    setContractedAt(item.contracted_at ? item.contracted_at.slice(0, 10) : '');
    setValidUntil(item.valid_until ? item.valid_until.slice(0, 10) : '');
    setSupportPhone(item.support_phone ?? '');
    setNotes(item.notes ?? '');
    setPendingFiles([]);
    setErrorMsg(null);
    setFeedback(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    if (!operatorName.trim()) {
      setErrorMsg('Informe o nome da operadora.');
      return;
    }
    if (!membershipNumber.trim()) {
      setErrorMsg('Informe o número de identificação ou matrícula.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        profile_id: profileId,
        operator_name: operatorName.trim(),
        membership_number: membershipNumber.trim(),
        plan_type: planType.trim() || null,
        holder_name: holderName.trim() || null,
        dependents: dependents.trim() || null,
        contracted_at: contractedAt || null,
        valid_until: validUntil || null,
        support_phone: supportPhone.trim() || null,
        notes: notes.trim() || null,
      };

      if (editing) {
        await documentsRepository.updateHealthPlan(
          editing.id,
          payload,
          pendingFiles
        );
        setFeedback('Plano de saúde atualizado.');
      } else {
        await documentsRepository.createHealthPlan(payload, pendingFiles);
        setFeedback('Plano de saúde cadastrado.');
      }

      setShowForm(false);
      resetForm();
      await loadPlans();
      onChanged?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar o plano de saúde.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await documentsRepository.deleteHealthPlan(deleteTarget.id, profileId);
      setDeleteTarget(null);
      setFeedback('Plano de saúde excluído.');
      await loadPlans();
      onChanged?.();
    } catch {
      setErrorMsg('Não foi possível excluir o plano de saúde.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleRemoveAttachment(att: ExamAttachment) {
    await clinicalRepository.removeAttachment(att, profileId);
    await loadPlans();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-slate text-tertiary">
            <CreditCard className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Plano de saúde
            </h2>
            <p className="text-xs text-on-surface-variant">
              Identificação do convênio, carteirinha, QR Code e telefones úteis.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Adicionar plano</span>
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
          className="ms-glass-card space-y-4 rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-on-surface">
              {editing ? 'Editar plano de saúde' : 'Novo plano de saúde'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="Fechar formulário do plano de saúde"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full bg-surface-container text-on-surface-variant"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="hp-operator"
                className="block text-xs font-semibold text-on-surface"
              >
                Operadora *
              </label>
              <input
                id="hp-operator"
                type="text"
                required
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                placeholder="Ex.: Unimed, Bradesco Saúde, SUS..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-number"
                className="block text-xs font-semibold text-on-surface"
              >
                Número de identificação / matrícula *
              </label>
              <input
                id="hp-number"
                type="text"
                required
                value={membershipNumber}
                onChange={(e) => setMembershipNumber(e.target.value)}
                placeholder="Número da carteirinha"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-type"
                className="block text-xs font-semibold text-on-surface"
              >
                Tipo de plano
              </label>
              <input
                id="hp-type"
                type="text"
                value={planType}
                onChange={(e) => setPlanType(e.target.value)}
                placeholder="Ex.: Enfermaria, Apartamento, Nacional..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-holder"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome do titular
              </label>
              <input
                id="hp-holder"
                type="text"
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="Nome completo do titular"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-dependents"
                className="block text-xs font-semibold text-on-surface"
              >
                Dependentes (se aplicável)
              </label>
              <input
                id="hp-dependents"
                type="text"
                value={dependents}
                onChange={(e) => setDependents(e.target.value)}
                placeholder="Nomes separados por vírgula"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-phone"
                className="block text-xs font-semibold text-on-surface"
              >
                Telefone de atendimento
              </label>
              <input
                id="hp-phone"
                type="tel"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                placeholder="0800 ou central 24h"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-contracted"
                className="block text-xs font-semibold text-on-surface"
              >
                Data de contratação (opcional)
              </label>
              <input
                id="hp-contracted"
                type="date"
                value={contractedAt}
                onChange={(e) => setContractedAt(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="hp-valid"
                className="block text-xs font-semibold text-on-surface"
              >
                Validade (opcional)
              </label>
              <input
                id="hp-valid"
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="hp-notes"
              className="block text-xs font-semibold text-on-surface"
            >
              Observações
            </label>
            <textarea
              id="hp-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Cobertura, carências, observações adicionais..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-on-surface">
              Foto da carteirinha física, digital, QR Code ou comprovantes
            </p>
            <ClinicalAttachmentPicker
              pendingFiles={pendingFiles}
              onAddFiles={(files) =>
                setPendingFiles((prev) => [...prev, ...files])
              }
              onRemovePending={(idx) =>
                setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
              }
              onError={setErrorMsg}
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
              className="min-h-[44px] rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
            >
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar plano'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="ms-glass-card h-24 animate-pulse rounded-2xl" />
      ) : plans.length === 0 ? (
        <div className="ms-glass-subtle rounded-2xl p-5 text-center text-xs text-on-surface-variant">
          Nenhum plano de saúde cadastrado. Cadastre os dados da operadora e
          anexe sua carteirinha ou QR Code para acesso rápido em consultas.
        </div>
      ) : (
        <ul
          className={`grid grid-cols-1 gap-3 ${
            plans.length > 1 ? 'md:grid-cols-2' : ''
          }`}
        >
          {plans.map((plan) => (
            <li
              key={plan.id}
              className="ms-glass-card rounded-2xl p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-on-surface">
                      {plan.operator_name}
                    </h3>
                    {plan.plan_type && (
                      <span className="rounded-full bg-tint-slate px-2.5 py-0.5 text-[11px] font-semibold text-tertiary">
                        {plan.plan_type}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-tabular text-sm font-semibold tracking-wide text-primary">
                    {plan.membership_number}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(plan)}
                    aria-label={`Editar plano ${plan.operator_name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                  >
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(plan)}
                    aria-label={`Excluir plano ${plan.operator_name}`}
                    className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5 text-xs text-on-surface-variant sm:grid-cols-2">
                {plan.holder_name && (
                  <p>
                    <strong className="text-on-surface">Titular:</strong>{' '}
                    {plan.holder_name}
                  </p>
                )}
                {plan.dependents && (
                  <p>
                    <strong className="text-on-surface">Dependentes:</strong>{' '}
                    {plan.dependents}
                  </p>
                )}
                {plan.valid_until && (
                  <p className="font-tabular">
                    <strong className="font-sans text-on-surface">
                      Validade:
                    </strong>{' '}
                    {formatBrDate(plan.valid_until)}
                  </p>
                )}
                {plan.contracted_at && (
                  <p className="font-tabular">
                    <strong className="font-sans text-on-surface">
                      Contratação:
                    </strong>{' '}
                    {formatBrDate(plan.contracted_at)}
                  </p>
                )}
                {plan.support_phone && (
                  <p className="flex items-center gap-1.5 font-tabular">
                    <Phone className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>{plan.support_phone}</span>
                  </p>
                )}
              </div>

              {plan.notes && (
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  {plan.notes}
                </p>
              )}

              <ClinicalAttachmentList
                attachments={plan.attachments}
                onRemove={handleRemoveAttachment}
                compact
              />
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        preventClose={deleting}
        panelClassName="max-w-sm"
        ariaLabel="Confirmar exclusão do plano de saúde"
      >
        {deleteTarget && (
          <div>
            <h3 className="font-display text-lg text-on-surface">
              Excluir plano de saúde?
            </h3>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              Os dados e anexos de &ldquo;{deleteTarget.operator_name}&rdquo;
              serão removidos deste perfil.
            </p>
            <div className="mt-5 flex justify-end gap-2">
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
        )}
      </Modal>
    </div>
  );
}
