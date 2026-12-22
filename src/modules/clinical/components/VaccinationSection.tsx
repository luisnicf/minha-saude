import { useCallback, useEffect, useState } from 'react';
import { format, isValid, parseISO } from 'date-fns';
import {
  CheckCircle2,
  Edit3,
  Plus,
  Syringe,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '../../../shared/components/Modal';
import type { ExamAttachment } from '../../exams/types';
import {
  documentsRepository,
  type VaccineRecord,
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

export function VaccinationSection({ profileId, onChanged }: Props) {
  const [vaccines, setVaccines] = useState<VaccineRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<VaccineRecord | null>(null);

  const [name, setName] = useState('');
  const [appliedAt, setAppliedAt] = useState('');
  const [doseNumber, setDoseNumber] = useState('');
  const [totalDoses, setTotalDoses] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [locationName, setLocationName] = useState('');
  const [lotNumber, setLotNumber] = useState('');
  const [nextDoseDate, setNextDoseDate] = useState('');
  const [notes, setNotes] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<VaccineRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadVaccines = useCallback(async () => {
    setLoading(true);
    try {
      const list = await documentsRepository.listVaccines(profileId);
      setVaccines(list);
    } catch {
      setErrorMsg('Não foi possível carregar a carteira de vacinação.');
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadVaccines());
  }, [loadVaccines]);

  function resetForm() {
    setEditing(null);
    setName('');
    setAppliedAt('');
    setDoseNumber('');
    setTotalDoses('');
    setManufacturer('');
    setLocationName('');
    setLotNumber('');
    setNextDoseDate('');
    setNotes('');
    setPendingFiles([]);
    setErrorMsg(null);
  }

  function openNew() {
    resetForm();
    setFeedback(null);
    setShowForm(true);
  }

  function openEdit(item: VaccineRecord) {
    setEditing(item);
    setName(item.name);
    setAppliedAt(item.applied_at.slice(0, 10));
    setDoseNumber(
      item.dose_number !== null && item.dose_number !== undefined
        ? String(item.dose_number)
        : ''
    );
    setTotalDoses(
      item.total_doses !== null && item.total_doses !== undefined
        ? String(item.total_doses)
        : ''
    );
    setManufacturer(item.manufacturer ?? '');
    setLocationName(item.location_name ?? '');
    setLotNumber(item.lot_number ?? '');
    setNextDoseDate(item.next_dose_date ? item.next_dose_date.slice(0, 10) : '');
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

    if (!name.trim()) {
      setErrorMsg('Informe o nome da vacina.');
      return;
    }
    if (!appliedAt.trim()) {
      setErrorMsg('Informe a data de aplicação.');
      return;
    }

    const parsedDose = doseNumber.trim() ? Number(doseNumber) : null;
    const parsedTotal = totalDoses.trim() ? Number(totalDoses) : null;

    setSaving(true);
    try {
      const payload = {
        profile_id: profileId,
        name: name.trim(),
        applied_at: appliedAt,
        dose_number: parsedDose,
        total_doses: parsedTotal,
        manufacturer: manufacturer.trim() || null,
        location_name: locationName.trim() || null,
        lot_number: lotNumber.trim() || null,
        next_dose_date: nextDoseDate || null,
        notes: notes.trim() || null,
      };

      if (editing) {
        await documentsRepository.updateVaccine(
          editing.id,
          payload,
          pendingFiles
        );
        setFeedback('Registro de vacina atualizado.');
      } else {
        await documentsRepository.createVaccine(payload, pendingFiles);
        setFeedback('Vacina adicionada à carteira.');
      }

      setShowForm(false);
      resetForm();
      await loadVaccines();
      onChanged?.();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar o registro da vacina.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await documentsRepository.deleteVaccine(deleteTarget.id, profileId);
      setDeleteTarget(null);
      setFeedback('Registro de vacina excluído.');
      await loadVaccines();
      onChanged?.();
    } catch {
      setErrorMsg('Não foi possível excluir o registro da vacina.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleRemoveAttachment(att: ExamAttachment) {
    await clinicalRepository.removeAttachment(att, profileId);
    await loadVaccines();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-sage text-primary">
            <Syringe className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-on-surface">
              Carteira de vacinação
            </h2>
            <p className="text-xs text-on-surface-variant">
              Histórico pessoal de vacinas, doses e comprovantes anexados.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Adicionar vacina</span>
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
              {editing ? 'Editar registro de vacina' : 'Nova vacina'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="Fechar formulário de vacina"
              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full bg-surface-container text-on-surface-variant"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="vac-name"
                className="block text-xs font-semibold text-on-surface"
              >
                Nome da vacina *
              </label>
              <input
                id="vac-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Influenza, Hepatite B, COVID-19..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Data de aplicação *
              </label>
              <input
                id="vac-date"
                type="date"
                required
                value={appliedAt}
                onChange={(e) => setAppliedAt(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-dose"
                className="block text-xs font-semibold text-on-surface"
              >
                Número da dose (opcional)
              </label>
              <input
                id="vac-dose"
                type="number"
                min={1}
                max={20}
                value={doseNumber}
                onChange={(e) => setDoseNumber(e.target.value)}
                placeholder="Ex.: 1"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-total"
                className="block text-xs font-semibold text-on-surface"
              >
                Total de doses (opcional)
              </label>
              <input
                id="vac-total"
                type="number"
                min={1}
                max={20}
                value={totalDoses}
                onChange={(e) => setTotalDoses(e.target.value)}
                placeholder="Ex.: 3"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-manufacturer"
                className="block text-xs font-semibold text-on-surface"
              >
                Fabricante / Laboratório
              </label>
              <input
                id="vac-manufacturer"
                type="text"
                value={manufacturer}
                onChange={(e) => setManufacturer(e.target.value)}
                placeholder="Ex.: Butantan, Fiocruz..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-location"
                className="block text-xs font-semibold text-on-surface"
              >
                Local de aplicação
              </label>
              <input
                id="vac-location"
                type="text"
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="Ex.: UBS Centro, Clínica..."
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-lot"
                className="block text-xs font-semibold text-on-surface"
              >
                Lote
              </label>
              <input
                id="vac-lot"
                type="text"
                value={lotNumber}
                onChange={(e) => setLotNumber(e.target.value)}
                placeholder="Código do lote"
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="vac-next-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Próxima dose prevista (opcional)
              </label>
              <input
                id="vac-next-date"
                type="date"
                value={nextDoseDate}
                onChange={(e) => setNextDoseDate(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm font-tabular text-on-surface"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="vac-notes"
              className="block text-xs font-semibold text-on-surface"
            >
              Observações
            </label>
            <textarea
              id="vac-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Reações locais, profissional aplicador ou anotações..."
              className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3 text-sm text-on-surface"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-on-surface">
              Foto da carteira física, digital ou comprovante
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
              {saving ? 'Salvando...' : editing ? 'Salvar alterações' : 'Salvar vacina'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="ms-glass-card h-24 animate-pulse rounded-2xl" />
      ) : vaccines.length === 0 ? (
        <div className="ms-glass-subtle rounded-2xl p-5 text-center text-xs text-on-surface-variant">
          Nenhuma vacina registrada ainda. Toque em &ldquo;Adicionar vacina&rdquo;
          para montar seu histórico e anexar fotos da carteira de vacinação.
        </div>
      ) : (
        <ul
          className={`grid grid-cols-1 gap-3 ${
            vaccines.length > 1 ? 'md:grid-cols-2' : ''
          }`}
        >
          {vaccines.map((vac) => {
            const doseLabel =
              vac.dose_number && vac.total_doses
                ? `Dose ${vac.dose_number} de ${vac.total_doses}`
                : vac.dose_number
                  ? `Dose ${vac.dose_number}`
                  : null;
            return (
              <li
                key={vac.id}
                className="ms-glass-card rounded-2xl p-4 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-on-surface">
                        {vac.name}
                      </h3>
                      {doseLabel && (
                        <span className="rounded-full bg-tint-sage px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          {doseLabel}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant font-tabular">
                      Aplicada em {formatBrDate(vac.applied_at)}
                      {vac.next_dose_date
                        ? ` • Próxima prevista: ${formatBrDate(vac.next_dose_date)}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(vac)}
                      aria-label={`Editar vacina ${vac.name}`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      <Edit3 className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(vac)}
                      aria-label={`Excluir vacina ${vac.name}`}
                      className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {(vac.manufacturer || vac.location_name || vac.lot_number) && (
                  <p className="text-xs text-on-surface-variant">
                    {[
                      vac.manufacturer ? `Lab.: ${vac.manufacturer}` : null,
                      vac.location_name ? `Local: ${vac.location_name}` : null,
                      vac.lot_number ? `Lote: ${vac.lot_number}` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                )}

                {vac.notes && (
                  <p className="text-xs leading-relaxed text-on-surface-variant">
                    {vac.notes}
                  </p>
                )}

                <ClinicalAttachmentList
                  attachments={vac.attachments}
                  onRemove={handleRemoveAttachment}
                  compact
                />
              </li>
            );
          })}
        </ul>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        preventClose={deleting}
        panelClassName="max-w-sm"
        ariaLabel="Confirmar exclusão de vacina"
      >
        {deleteTarget && (
          <div>
            <h3 className="font-display text-lg text-on-surface">
              Excluir vacina?
            </h3>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              O registro &ldquo;{deleteTarget.name}&rdquo; e seus anexos serão
              removidos desta carteira.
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
