import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { format, isValid, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Activity,
  ArrowLeft,
  Baby,
  Calendar,
  CheckCircle2,
  Edit3,
  FileText,
  HeartHandshake,
  HeartPulse,
  Pill,
  Plus,
  ShieldCheck,
  Syringe,
  Trash2,
  X,
} from 'lucide-react';
import { Modal } from '../../shared/components/Modal';
import { appointmentsRepository } from '../appointments/repository';
import type { AppointmentWithDetails } from '../appointments/types';
import {
  documentsRepository,
  type VaccineRecord,
} from '../clinical/documentsRepository';
import {
  getActiveClinicalConditions,
  getLocalTodayIsoDate,
  isMedicationCurrentlyInUse,
} from '../clinical/helpers';
import { clinicalRepository } from '../clinical/repository';
import type { ClinicalCondition, ClinicalProfile } from '../clinical/types';
import { examsRepository } from '../exams/repository';
import type { ExamWithDetails } from '../exams/types';
import { medicationsRepository } from '../medications/repository';
import type { Medication } from '../medications/types';
import { physicalRepository } from '../physical/repository';
import type {
  BloodPressureEntry,
  HeartRateEntry,
  WeightEntry,
} from '../physical/types';
import { useProfile } from '../profile/ProfileProvider';
import {
  specializedRepository,
  type SpecializedModuleKey,
  type SpecializedRecord,
} from './specializedRepository';
import { resolveBackNavigationTarget } from './navigationHelpers';
import { WomensHealthView } from './WomensHealthView';

export type SpecializedModuleSlug =
  | 'saude-mulher'
  | 'saude-homem'
  | 'saude-infantil'
  | 'saude-idoso'
  | 'saude-feminina-masculina';

interface SpecializedModuleViewProps {
  moduleSlug: SpecializedModuleSlug;
}

interface ModuleConfig {
  key: SpecializedModuleKey;
  title: string;
  eyebrow: string;
  description: string;
  accentIconClass: string;
  icon: typeof Baby;
  recordTypes: { value: string; label: string }[];
  recordSectionTitle: string;
  recordPlaceholder: string;
}

const MODULE_CONFIGS: Record<
  Exclude<SpecializedModuleSlug, 'saude-mulher' | 'saude-feminina-masculina'>,
  ModuleConfig
> = {
  'saude-homem': {
    key: 'saude_homem',
    title: 'Saúde do Homem',
    eyebrow: 'Módulo opcional • Acompanhamento preventivo',
    description:
      'Acompanhamento de exames preventivos, consultas, indicadores físicos, hábitos e sintomas.',
    accentIconClass: 'bg-tint-slate text-tertiary',
    icon: ShieldCheck,
    recordTypes: [
      { value: 'preventivo', label: 'Acompanhamento preventivo' },
      { value: 'habito', label: 'Hábito e bem-estar' },
      { value: 'sintoma', label: 'Sintoma registrado' },
    ],
    recordSectionTitle: 'Registros preventivos, hábitos e sintomas',
    recordPlaceholder: 'Ex.: Check-up anual, atividade física, sintoma...',
  },
  'saude-infantil': {
    key: 'saude_infantil',
    title: 'Saúde da Criança',
    eyebrow: 'Módulo opcional • Crescimento e desenvolvimento',
    description:
      'Crescimento (peso e altura), carteira de vacinação vinculada, desenvolvimento, consultas e informações para responsáveis.',
    accentIconClass: 'bg-tint-sage text-primary',
    icon: Baby,
    recordTypes: [
      { value: 'desenvolvimento', label: 'Marco de desenvolvimento' },
      { value: 'responsavel', label: 'Informação para responsáveis' },
      { value: 'rotina', label: 'Rotina e alimentação' },
    ],
    recordSectionTitle: 'Desenvolvimento e notas para responsáveis',
    recordPlaceholder: 'Ex.: Primeira consulta pediátrica, marco motor, escola...',
  },
  'saude-idoso': {
    key: 'saude_idoso',
    title: 'Saúde do Idoso',
    eyebrow: 'Módulo opcional • Cuidado contínuo',
    description:
      'Condições clínicas, medicamentos, pressão arterial, mobilidade, histórico de quedas e contatos de cuidadores.',
    accentIconClass: 'bg-tint-lavender text-secondary',
    icon: HeartHandshake,
    recordTypes: [
      { value: 'mobilidade', label: 'Mobilidade e funcionalidade' },
      { value: 'queda', label: 'Registro de queda' },
      { value: 'cuidador', label: 'Cuidador ou responsável' },
    ],
    recordSectionTitle: 'Mobilidade, quedas e cuidadores',
    recordPlaceholder: 'Ex.: Caminhada assistida, contato do cuidador...',
  },
};

function formatBrDate(iso?: string | null): string {
  if (!iso) return '--/--/----';
  const parsed = parseISO(iso);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy', { locale: ptBR }) : iso;
}

export function SpecializedModuleView({
  moduleSlug,
}: SpecializedModuleViewProps) {
  if (
    moduleSlug === 'saude-mulher' ||
    moduleSlug === 'saude-feminina-masculina'
  ) {
    return <WomensHealthView />;
  }

  return <StandardSpecializedView moduleSlug={moduleSlug} />;
}

function StandardSpecializedView({
  moduleSlug,
}: {
  moduleSlug: Exclude<
    SpecializedModuleSlug,
    'saude-mulher' | 'saude-feminina-masculina'
  >;
}) {
  const navigate = useNavigate();
  const { activeProfile, activeProfileId, modules, setModuleEnabled } =
    useProfile();

  function handleBack() {
    const idx =
      typeof window !== 'undefined' &&
      window.history.state &&
      typeof (window.history.state as { idx?: unknown }).idx === 'number'
        ? (window.history.state as { idx: number }).idx
        : 0;
    const target = resolveBackNavigationTarget(idx, '/perfil');
    if (target === 'back') {
      navigate(-1);
    } else {
      navigate(target, { replace: true });
    }
  }
  const meta = MODULE_CONFIGS[moduleSlug];
  const IconComp = meta.icon;

  const isEnabled = modules.some(
    (m) => m.module_key === meta.key && m.enabled
  );

  const [loading, setLoading] = useState(true);
  const [identification, setIdentification] = useState<ClinicalProfile | null>(
    null
  );
  const [conditions, setConditions] = useState<ClinicalCondition[]>([]);
  const [weights, setWeights] = useState<WeightEntry[]>([]);
  const [bloodPressures, setBloodPressures] = useState<BloodPressureEntry[]>(
    []
  );
  const [heartRates, setHeartRates] = useState<HeartRateEntry[]>([]);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [appointments, setAppointments] = useState<AppointmentWithDetails[]>(
    []
  );
  const [exams, setExams] = useState<ExamWithDetails[]>([]);
  const [vaccines, setVaccines] = useState<VaccineRecord[]>([]);
  const [records, setRecords] = useState<SpecializedRecord[]>([]);

  const [showRecordForm, setShowRecordForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<SpecializedRecord | null>(
    null
  );
  const [recordType, setRecordType] = useState(meta.recordTypes[0].value);
  const [recordTitle, setRecordTitle] = useState('');
  const [recordDate, setRecordDate] = useState(() =>
    format(new Date(), 'yyyy-MM-dd')
  );
  const [recordDetail, setRecordDetail] = useState('');
  const [recordNotes, setRecordNotes] = useState('');
  const [savingRecord, setSavingRecord] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<SpecializedRecord | null>(
    null
  );
  const [deletingRecord, setDeletingRecord] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadModuleData = useCallback(async () => {
    setLoading(true);
    try {
      const todayStr = getLocalTodayIsoDate();
      const [
        idData,
        condList,
        wList,
        bpList,
        hrList,
        medList,
        apptList,
        examList,
        vacList,
        specRecords,
      ] = await Promise.all([
        clinicalRepository.getIdentification(activeProfileId),
        clinicalRepository.listConditions(activeProfileId),
        physicalRepository.listWeights(activeProfileId),
        physicalRepository.listBloodPressures(activeProfileId),
        physicalRepository.listHeartRates(activeProfileId),
        medicationsRepository.listMedications(activeProfileId),
        appointmentsRepository.listAppointments(activeProfileId, {
          order: 'desc',
        }),
        examsRepository.listExams(activeProfileId),
        documentsRepository.listVaccines(activeProfileId),
        specializedRepository.listRecords(meta.key, activeProfileId),
      ]);

      setIdentification(idData);
      setConditions(getActiveClinicalConditions(condList));
      setWeights(wList.slice(0, 4));
      setBloodPressures(bpList.slice(0, 3));
      setHeartRates(hrList.slice(0, 3));
      setMedications(
        medList.filter((m) => isMedicationCurrentlyInUse(m, todayStr))
      );
      setAppointments(apptList.slice(0, 4));
      setExams(examList.slice(0, 4));
      setVaccines(vacList.slice(0, 4));
      setRecords(specRecords);
    } catch (error) {
      console.error('Erro ao carregar dados do módulo especializado:', error);
    } finally {
      setLoading(false);
    }
  }, [activeProfileId, meta.key]);

  useEffect(() => {
    void Promise.resolve().then(() => loadModuleData());
  }, [loadModuleData]);

  function resetRecordForm() {
    setEditingRecord(null);
    setRecordType(meta.recordTypes[0].value);
    setRecordTitle('');
    setRecordDate(format(new Date(), 'yyyy-MM-dd'));
    setRecordDetail('');
    setRecordNotes('');
    setErrorMsg(null);
  }

  function openNewRecord() {
    resetRecordForm();
    setFeedback(null);
    setShowRecordForm(true);
  }

  function openEditRecord(rec: SpecializedRecord) {
    setEditingRecord(rec);
    setRecordType(rec.record_type);
    setRecordTitle(rec.title);
    setRecordDate(rec.recorded_at.slice(0, 10));
    setRecordDetail(rec.value_primary ?? '');
    setRecordNotes(rec.notes ?? '');
    setErrorMsg(null);
    setFeedback(null);
    setShowRecordForm(true);
  }

  async function handleSaveRecord(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    if (!recordTitle.trim()) {
      setErrorMsg('Informe um título para o registro.');
      return;
    }

    setSavingRecord(true);
    try {
      if (editingRecord) {
        await specializedRepository.updateRecord(editingRecord.id, {
          profile_id: activeProfileId,
          record_type: recordType,
          title: recordTitle.trim(),
          recorded_at: recordDate,
          value_primary: recordDetail.trim() || null,
          notes: recordNotes.trim() || null,
        });
        setFeedback('Registro atualizado com sucesso.');
      } else {
        await specializedRepository.createRecord({
          profile_id: activeProfileId,
          module_key: meta.key,
          record_type: recordType,
          title: recordTitle.trim(),
          recorded_at: recordDate,
          value_primary: recordDetail.trim() || null,
          notes: recordNotes.trim() || null,
        });
        setFeedback('Registro adicionado ao módulo.');
      }
      resetRecordForm();
      setShowRecordForm(false);
      await loadModuleData();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível salvar o registro.'
      );
    } finally {
      setSavingRecord(false);
    }
  }

  async function handleConfirmDeleteRecord() {
    if (!deleteTarget) return;
    setDeletingRecord(true);
    setErrorMsg(null);
    try {
      await specializedRepository.deleteRecord(deleteTarget.id, activeProfileId);
      setDeleteTarget(null);
      setFeedback('Registro removido.');
      await loadModuleData();
    } catch {
      setErrorMsg('Não foi possível excluir o registro.');
    } finally {
      setDeletingRecord(false);
    }
  }

  return (
    <div className="space-y-5 px-4 pt-4 pb-10 sm:px-5">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="ms-glass-subtle inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container-lowest/90"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar</span>
          </button>

          <span className="rounded-full bg-surface-container px-3 py-1 text-xs font-semibold text-on-surface-variant">
            {activeProfile?.name ?? 'Perfil'}
          </span>
        </div>

        <div className="flex items-start gap-3">
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${meta.accentIconClass}`}
          >
            <IconComp className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              {meta.eyebrow}
            </p>
            <h1 className="font-display text-2xl text-on-surface">
              {meta.title}
            </h1>
            <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
              {meta.description}
            </p>
          </div>
        </div>
      </header>

      {!isEnabled && (
        <section className="ms-glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
          <p className="text-xs text-on-surface-variant">
            Este módulo está desativado para o perfil atual. Seus registros
            continuam preservados.
          </p>
          <button
            type="button"
            onClick={() => void setModuleEnabled(meta.key, true)}
            className="min-h-[40px] rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            Ativar módulo
          </button>
        </section>
      )}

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

      {/* Ações rápidas integradas aos repositórios centrais */}
      <section
        aria-label="Atalhos rápidos do módulo"
        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
      >
        <Link
          to="/saude-fisica/novo"
          className="ms-glass-subtle flex min-h-[46px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-lowest/85"
        >
          <Plus className="h-4 w-4 text-coral" aria-hidden="true" />
          <span>Indicador físico</span>
        </Link>
        <Link
          to="/exames/novo"
          className="ms-glass-subtle flex min-h-[46px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-lowest/85"
        >
          <Plus className="h-4 w-4 text-tertiary" aria-hidden="true" />
          <span>Novo exame</span>
        </Link>
        <Link
          to="/agenda/novo"
          className="ms-glass-subtle flex min-h-[46px] items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-lowest/85"
        >
          <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Nova consulta</span>
        </Link>
      </section>

      {loading ? (
        <div className="space-y-3">
          <div className="ms-glass-card h-28 animate-pulse rounded-2xl" />
          <div className="ms-glass-card h-28 animate-pulse rounded-2xl" />
        </div>
      ) : (
        <div className="space-y-4">
          {/* Registros específicos do módulo (persistidos em specialized_records) */}
          <section className="ms-glass-card space-y-3 rounded-2xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-on-surface">
                {meta.recordSectionTitle}
              </h2>
              <button
                type="button"
                onClick={openNewRecord}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-primary px-3.5 py-1 text-xs font-semibold text-primary-foreground shadow-soft hover:bg-primary-container"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Adicionar</span>
              </button>
            </div>

            {showRecordForm && (
              <form
                onSubmit={(e) => void handleSaveRecord(e)}
                className="space-y-3 rounded-xl bg-surface-container/75 p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-primary">
                    {editingRecord
                      ? 'Editar registro do módulo'
                      : 'Novo registro no módulo'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecordForm(false);
                      resetRecordForm();
                    }}
                    aria-label="Fechar"
                    className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-container-lowest text-on-surface-variant"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="spec-type"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Categoria
                    </label>
                    <select
                      id="spec-type"
                      value={recordType}
                      onChange={(e) => setRecordType(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                    >
                      {meta.recordTypes.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="spec-date"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Data
                    </label>
                    <input
                      id="spec-date"
                      type="date"
                      value={recordDate}
                      onChange={(e) => setRecordDate(e.target.value)}
                      className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs font-tabular text-on-surface"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="spec-title"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Título *
                  </label>
                  <input
                    id="spec-title"
                    type="text"
                    required
                    value={recordTitle}
                    onChange={(e) => setRecordTitle(e.target.value)}
                    placeholder={meta.recordPlaceholder}
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  />
                </div>

                <div>
                  <label
                    htmlFor="spec-detail"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Detalhe / contato / resultado (opcional)
                  </label>
                  <input
                    id="spec-detail"
                    type="text"
                    value={recordDetail}
                    onChange={(e) => setRecordDetail(e.target.value)}
                    placeholder="Informação complementar"
                    className="mt-1 min-h-[42px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-xs text-on-surface"
                  />
                </div>

                <div>
                  <label
                    htmlFor="spec-notes"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Observações (opcional)
                  </label>
                  <textarea
                    id="spec-notes"
                    rows={2}
                    value={recordNotes}
                    onChange={(e) => setRecordNotes(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-2.5 text-xs text-on-surface"
                  />
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRecordForm(false);
                      resetRecordForm();
                    }}
                    className="min-h-[38px] rounded-full bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingRecord}
                    className="min-h-[38px] rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                  >
                    {savingRecord
                      ? 'Salvando...'
                      : editingRecord
                        ? 'Salvar alterações'
                        : 'Salvar'}
                  </button>
                </div>
              </form>
            )}

            {records.length === 0 ? (
              <p className="text-xs text-on-surface-variant">
                Nenhum registro específico adicionado ainda.
              </p>
            ) : (
              <ul className="space-y-2">
                {records.map((rec) => {
                  const typeLabel =
                    meta.recordTypes.find((t) => t.value === rec.record_type)
                      ?.label ?? rec.record_type;
                  return (
                    <li
                      key={rec.id}
                      className="flex items-start justify-between gap-2 rounded-xl bg-surface-container/75 p-3"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-tint-sage px-2 py-0.5 text-[10px] font-semibold text-primary">
                            {typeLabel}
                          </span>
                          <span className="font-tabular text-[11px] text-on-surface-variant">
                            {formatBrDate(rec.recorded_at)}
                          </span>
                        </div>
                        <p className="text-xs font-semibold text-on-surface">
                          {rec.title}
                        </p>
                        {rec.value_primary && (
                          <p className="text-xs text-on-surface-variant">
                            {rec.value_primary}
                          </p>
                        )}
                        {rec.notes && (
                          <p className="text-[11px] text-on-surface-variant">
                            {rec.notes}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditRecord(rec)}
                          aria-label={`Editar registro ${rec.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          aria-label={`Excluir registro ${rec.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-full text-on-surface-variant hover:bg-tint-coral hover:text-coral"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Saúde da Criança: Carteira de vacinação vinculada */}
          {moduleSlug === 'saude-infantil' && (
            <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Syringe className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Carteira de vacinação ({vaccines.length})
                  </h2>
                </div>
                <Link
                  to="/ficha-clinica?secao=vacinas"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Abrir carteira
                </Link>
              </div>
              {vaccines.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Nenhuma vacina registrada ainda neste perfil.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {vaccines.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between rounded-xl bg-surface-container/70 px-3 py-2"
                    >
                      <span className="font-semibold text-on-surface">
                        {v.name}
                      </span>
                      <span className="font-tabular text-on-surface-variant">
                        {formatBrDate(v.applied_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Saúde do Idoso: Condições clínicas vinculadas do prontuário */}
          {moduleSlug === 'saude-idoso' && (
            <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HeartPulse
                    className="h-4 w-4 text-secondary"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Diagnósticos em acompanhamento ({conditions.length})
                  </h2>
                </div>
                <Link
                  to="/ficha-clinica?secao=diagnosticos"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Prontuário
                </Link>
              </div>
              {conditions.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Nenhum diagnóstico ativo registrado no prontuário.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {conditions.slice(0, 4).map((c) => (
                    <li
                      key={c.id}
                      className="flex items-center justify-between rounded-xl bg-surface-container/70 px-3 py-2"
                    >
                      <span className="font-semibold text-on-surface">
                        {c.name}
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        {c.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Indicadores físicos (Crescimento / Pressão / Frequência) */}
          <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-coral" aria-hidden="true" />
                <h2 className="text-sm font-semibold text-on-surface">
                  {moduleSlug === 'saude-infantil'
                    ? 'Crescimento (peso e altura)'
                    : 'Indicadores físicos recentes'}
                </h2>
              </div>
              <Link
                to="/saude-fisica"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Ver histórico
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-2 font-tabular text-xs sm:grid-cols-3">
              {identification?.height_cm && (
                <div className="rounded-xl bg-surface-container/75 px-3 py-2">
                  <p className="font-sans text-[10px] uppercase text-on-surface-variant">
                    Altura atual
                  </p>
                  <p className="mt-0.5 font-semibold text-on-surface">
                    {String(identification.height_cm).replace('.', ',')} cm
                  </p>
                </div>
              )}
              {weights[0] && (
                <div className="rounded-xl bg-surface-container/75 px-3 py-2">
                  <p className="font-sans text-[10px] uppercase text-on-surface-variant">
                    Último peso
                  </p>
                  <p className="mt-0.5 font-semibold text-on-surface">
                    {String(weights[0].weight_kg).replace('.', ',')} kg
                  </p>
                </div>
              )}
              {bloodPressures[0] && (
                <div className="rounded-xl bg-surface-container/75 px-3 py-2">
                  <p className="font-sans text-[10px] uppercase text-on-surface-variant">
                    Última PA
                  </p>
                  <p className="mt-0.5 font-semibold text-on-surface">
                    {bloodPressures[0].systolic}/{bloodPressures[0].diastolic}{' '}
                    mmHg
                  </p>
                </div>
              )}
              {heartRates[0] && (
                <div className="rounded-xl bg-surface-container/75 px-3 py-2">
                  <p className="font-sans text-[10px] uppercase text-on-surface-variant">
                    Última FC
                  </p>
                  <p className="mt-0.5 font-semibold text-on-surface">
                    {heartRates[0].bpm} bpm
                  </p>
                </div>
              )}
            </div>
            {!identification?.height_cm &&
              !weights[0] &&
              !bloodPressures[0] &&
              !heartRates[0] && (
                <p className="text-xs text-on-surface-variant">
                  Nenhum indicador físico registrado ainda.
                </p>
              )}
          </section>

          {/* Medicamentos ativos (Criança e Idoso) */}
          {(moduleSlug === 'saude-infantil' || moduleSlug === 'saude-idoso') && (
            <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Pill className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Medicamentos em uso ({medications.length})
                  </h2>
                </div>
                <Link
                  to="/medicamentos"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Gerenciar
                </Link>
              </div>
              {medications.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Nenhum medicamento em uso cadastrado.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {medications.slice(0, 4).map((med) => (
                    <li
                      key={med.id}
                      className="flex items-center justify-between rounded-xl bg-surface-container/70 px-3 py-2"
                    >
                      <span className="truncate font-semibold text-on-surface">
                        {med.name} ({med.dosage})
                      </span>
                      <span className="shrink-0 font-tabular text-on-surface-variant">
                        {med.schedulesList.join(', ') || med.frequency}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Consultas e Exames vinculados */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Calendar
                    className="h-4 w-4 text-tertiary"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Consultas ({appointments.length})
                  </h2>
                </div>
                <Link
                  to="/agenda"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Agenda
                </Link>
              </div>
              {appointments.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Nenhuma consulta registrada.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {appointments.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-surface-container/70 px-3 py-2"
                    >
                      <span className="truncate font-semibold text-on-surface">
                        {a.title}
                      </span>
                      <span className="shrink-0 font-tabular text-on-surface-variant">
                        {formatBrDate(a.date_time)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="ms-glass-card space-y-2.5 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileText
                    className="h-4 w-4 text-tertiary"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-on-surface">
                    Exames ({exams.length})
                  </h2>
                </div>
                <Link
                  to="/exames"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Exames
                </Link>
              </div>
              {exams.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Nenhum exame registrado.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {exams.map((ex) => (
                    <li
                      key={ex.id}
                      className="flex items-center justify-between gap-2 rounded-xl bg-surface-container/70 px-3 py-2"
                    >
                      <span className="truncate font-semibold text-on-surface">
                        {ex.name}
                      </span>
                      <span className="shrink-0 font-tabular text-on-surface-variant">
                        {formatBrDate(ex.performed_at || ex.requested_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        preventClose={deletingRecord}
        panelClassName="max-w-sm"
        ariaLabel="Confirmar exclusão de registro"
      >
        {deleteTarget && (
          <div>
            <h3 className="font-display text-lg text-on-surface">
              Excluir registro?
            </h3>
            <p className="mt-1.5 text-sm text-on-surface-variant">
              O registro &ldquo;{deleteTarget.title}&rdquo; será removido deste
              módulo.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                disabled={deletingRecord}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[44px] rounded-full bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deletingRecord}
                onClick={() => void handleConfirmDeleteRecord()}
                className="min-h-[44px] rounded-full bg-coral px-4 py-2 text-xs font-semibold text-coral-foreground disabled:opacity-60"
              >
                {deletingRecord ? 'Excluindo...' : 'Excluir'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
