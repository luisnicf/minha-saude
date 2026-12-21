import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  HeartPulse,
  Phone,
  Plus,
  Stethoscope,
  Trash2,
} from 'lucide-react';
import { clinicalRepository } from '../../clinical/repository';
import {
  ALLERGY_CATEGORY_META,
  ALLERGY_SEVERITY_META,
  CONDITION_STATUS_META,
  type AllergyCategory,
  type AllergySeverity,
  type ClinicalAllergy,
  type ClinicalCondition,
  type ConditionStatus,
  type MedicalHistoryEvent,
  type MedicalHistoryEventType,
} from '../../clinical/types';
import type { Profile } from '../../profile/types';
import { onboardingService } from '../onboardingService';

interface Props {
  profile: Profile;
  onBack: () => void;
  onContinueToSecurity: (clinicalSavedPartially: boolean) => Promise<void>;
}

const HISTORY_QUICK_TYPES: { value: MedicalHistoryEventType; label: string }[] =
  [
    { value: 'cirurgia', label: 'Cirurgia' },
    { value: 'internacao', label: 'Internação' },
    { value: 'procedimento', label: 'Procedimento' },
    { value: 'emergencia', label: 'Atendimento de emergência' },
  ];

export function StepClinicalInfo({
  profile,
  onBack,
  onContinueToSecurity,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [allergies, setAllergies] = useState<ClinicalAllergy[]>([]);
  const [conditions, setConditions] = useState<ClinicalCondition[]>([]);
  const [historyEvents, setHistoryEvents] = useState<MedicalHistoryEvent[]>([]);

  // Campos rápidos — Alergia / Reação adversa
  const [allergySubstance, setAllergySubstance] = useState('');
  const [allergyCategory, setAllergyCategory] =
    useState<AllergyCategory>('medicamentosa');
  const [allergySeverity, setAllergySeverity] =
    useState<AllergySeverity>('moderada');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [addingAllergy, setAddingAllergy] = useState(false);

  // Campos rápidos — Condição / Diagnóstico
  const [condName, setCondName] = useState('');
  const [condStatus, setCondStatus] = useState<ConditionStatus>('ativa');
  const [addingCond, setAddingCond] = useState(false);

  // Campos rápidos — Cirurgia / Internação
  const [histType, setHistType] = useState<MedicalHistoryEventType>('cirurgia');
  const [histTitle, setHistTitle] = useState('');
  const [histDate, setHistDate] = useState('');
  const [addingHist, setAddingHist] = useState(false);

  // Contato de emergência
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyRelation, setEmergencyRelation] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  const [savingStep, setSavingStep] = useState<'full' | 'partial' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [idRow, allergyRows, condRows, histRows] = await Promise.all([
          clinicalRepository.getIdentification(profile.id),
          clinicalRepository.listAllergies(profile.id),
          clinicalRepository.listConditions(profile.id),
          clinicalRepository.listMedicalHistory(profile.id),
        ]);
        if (!active) return;
        setAllergies(allergyRows);
        setConditions(condRows);
        setHistoryEvents(histRows);
        if (idRow) {
          setEmergencyName(idRow.emergency_contact_name ?? '');
          setEmergencyRelation(idRow.emergency_contact_relation ?? '');
          setEmergencyPhone(idRow.emergency_contact_phone ?? '');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [profile.id]);

  async function handleAddAllergy() {
    if (!allergySubstance.trim()) return;
    setAddingAllergy(true);
    setErrorMsg(null);
    try {
      await clinicalRepository.createAllergy({
        profile_id: profile.id,
        substance: allergySubstance.trim(),
        category: allergyCategory,
        severity: allergySeverity,
        reaction_type: allergyReaction.trim() || null,
        status: 'ativa',
      });
      const updated = await clinicalRepository.listAllergies(profile.id);
      setAllergies(updated);
      setAllergySubstance('');
      setAllergyReaction('');
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Erro ao adicionar alergia.'
      );
    } finally {
      setAddingAllergy(false);
    }
  }

  async function handleRemoveAllergy(id: string) {
    try {
      await clinicalRepository.deleteAllergy(id, profile.id);
      setAllergies((prev) => prev.filter((a) => a.id !== id));
    } catch {
      setErrorMsg('Não foi possível remover o item.');
    }
  }

  async function handleAddCondition() {
    if (!condName.trim()) return;
    setAddingCond(true);
    setErrorMsg(null);
    try {
      await clinicalRepository.createCondition({
        profile_id: profile.id,
        name: condName.trim(),
        status: condStatus,
      });
      const updated = await clinicalRepository.listConditions(profile.id);
      setConditions(updated);
      setCondName('');
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Erro ao adicionar condição.'
      );
    } finally {
      setAddingCond(false);
    }
  }

  async function handleRemoveCondition(id: string) {
    try {
      await clinicalRepository.deleteCondition(id, profile.id);
      setConditions((prev) => prev.filter((c) => c.id !== id));
    } catch {
      setErrorMsg('Não foi possível remover a condição.');
    }
  }

  async function handleAddHistory() {
    if (!histTitle.trim()) return;
    setAddingHist(true);
    setErrorMsg(null);
    try {
      await clinicalRepository.createMedicalHistoryEvent({
        profile_id: profile.id,
        event_type: histType,
        title: histTitle.trim(),
        start_date: histDate.trim() || null,
      });
      const updated = await clinicalRepository.listMedicalHistory(profile.id);
      setHistoryEvents(updated);
      setHistTitle('');
      setHistDate('');
    } catch (error) {
      setErrorMsg(
        error instanceof Error ? error.message : 'Erro ao adicionar registro.'
      );
    } finally {
      setAddingHist(false);
    }
  }

  async function handleRemoveHistory(id: string) {
    try {
      await clinicalRepository.deleteMedicalHistoryEvent(id, profile.id);
      setHistoryEvents((prev) => prev.filter((h) => h.id !== id));
    } catch {
      setErrorMsg('Não foi possível remover o registro do histórico.');
    }
  }

  async function handleFinishStep(isPartial: boolean) {
    setSavingStep(isPartial ? 'partial' : 'full');
    setErrorMsg(null);
    try {
      await onboardingService.saveStepClinicalProgress(profile.id, {
        name: emergencyName,
        relation: emergencyRelation,
        phone: emergencyPhone,
      });
      await onContinueToSecurity(isPartial);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar o progresso clínico.'
      );
    } finally {
      setSavingStep(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-surface-container-low p-6 text-center text-xs text-on-surface-variant shadow-soft">
        Carregando informações clínicas...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-lavender text-secondary">
          <Stethoscope className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg text-on-surface">
            Etapa 2: Informações clínicas iniciais
          </h2>
          <p className="text-xs text-on-surface-variant">
            Todos os itens abaixo são opcionais. Se não souber algum dado, pode
            avançar e completar depois na Ficha Clínica.
          </p>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral px-3.5 py-2.5 text-xs font-medium text-coral"
        >
          {errorMsg}
        </div>
      )}

      {/* 1. Alergias e reações adversas */}
      <section className="space-y-3 rounded-2xl bg-surface-container-low p-4 shadow-soft">
        <div className="flex items-center gap-2">
          <AlertTriangle
            className="h-4 w-4 text-coral"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-on-surface">
            Alergias e reações adversas ({allergies.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="text"
            value={allergySubstance}
            onChange={(e) => setAllergySubstance(e.target.value)}
            placeholder="Substância (ex.: Dipirona, Penicilina, Camarão)"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <select
            value={allergyCategory}
            onChange={(e) =>
              setAllergyCategory(e.target.value as AllergyCategory)
            }
            aria-label="Categoria da alergia ou reação"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {(Object.keys(ALLERGY_CATEGORY_META) as AllergyCategory[]).map(
              (cat) => (
                <option key={cat} value={cat}>
                  {ALLERGY_CATEGORY_META[cat].label}
                </option>
              )
            )}
          </select>
          <select
            value={allergySeverity}
            onChange={(e) =>
              setAllergySeverity(e.target.value as AllergySeverity)
            }
            aria-label="Gravidade da alergia"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {(Object.keys(ALLERGY_SEVERITY_META) as AllergySeverity[]).map(
              (sev) => (
                <option key={sev} value={sev}>
                  Gravidade: {ALLERGY_SEVERITY_META[sev].label}
                </option>
              )
            )}
          </select>
          <input
            type="text"
            value={allergyReaction}
            onChange={(e) => setAllergyReaction(e.target.value)}
            placeholder="Sintoma ou reação (opcional)"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <button
          type="button"
          disabled={addingAllergy || !allergySubstance.trim()}
          onClick={() => void handleAddAllergy()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-tint-sage px-3.5 py-1.5 text-xs font-semibold text-primary disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{addingAllergy ? 'Adicionando...' : 'Adicionar alergia'}</span>
        </button>

        {allergies.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {allergies.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-background px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-on-surface">
                    {item.substance}
                  </span>{' '}
                  <span className="text-on-surface-variant">
                    ({ALLERGY_CATEGORY_META[item.category].label} •{' '}
                    {ALLERGY_SEVERITY_META[item.severity].label})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveAllergy(item.id)}
                  aria-label={`Remover ${item.substance}`}
                  className="p-1 text-on-surface-variant hover:text-coral"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Condições de saúde e diagnósticos */}
      <section className="space-y-3 rounded-2xl bg-surface-container-low p-4 shadow-soft">
        <div className="flex items-center gap-2">
          <HeartPulse
            className="h-4 w-4 text-primary"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-on-surface">
            Condições de saúde e diagnósticos ({conditions.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={condName}
            onChange={(e) => setCondName(e.target.value)}
            placeholder="Ex.: Hipertensão, Asma, Diabetes"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40 sm:col-span-2"
          />
          <select
            value={condStatus}
            onChange={(e) => setCondStatus(e.target.value as ConditionStatus)}
            aria-label="Situação da condição"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {(Object.keys(CONDITION_STATUS_META) as ConditionStatus[]).map(
              (st) => (
                <option key={st} value={st}>
                  {CONDITION_STATUS_META[st].label}
                </option>
              )
            )}
          </select>
        </div>

        <button
          type="button"
          disabled={addingCond || !condName.trim()}
          onClick={() => void handleAddCondition()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-tint-sage px-3.5 py-1.5 text-xs font-semibold text-primary disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{addingCond ? 'Adicionando...' : 'Adicionar condição'}</span>
        </button>

        {conditions.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {conditions.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-background px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-on-surface">
                    {item.name}
                  </span>{' '}
                  <span className="text-on-surface-variant">
                    ({CONDITION_STATUS_META[item.status].label})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveCondition(item.id)}
                  aria-label={`Remover ${item.name}`}
                  className="p-1 text-on-surface-variant hover:text-coral"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 3. Histórico de cirurgias e internações */}
      <section className="space-y-3 rounded-2xl bg-surface-container-low p-4 shadow-soft">
        <div className="flex items-center gap-2">
          <Building2
            className="h-4 w-4 text-tertiary"
            aria-hidden="true"
          />
          <h3 className="text-sm font-semibold text-on-surface">
            Cirurgias e internações anteriores ({historyEvents.length})
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <select
            value={histType}
            onChange={(e) =>
              setHistType(e.target.value as MedicalHistoryEventType)
            }
            aria-label="Tipo de evento médico"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          >
            {HISTORY_QUICK_TYPES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={histTitle}
            onChange={(e) => setHistTitle(e.target.value)}
            placeholder="Ex.: Apendicectomia, Internação pneumonia"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40 sm:col-span-2"
          />
          <input
            type="date"
            value={histDate}
            onChange={(e) => setHistDate(e.target.value)}
            aria-label="Data aproximada (opcional)"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>

        <button
          type="button"
          disabled={addingHist || !histTitle.trim()}
          onClick={() => void handleAddHistory()}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-tint-sage px-3.5 py-1.5 text-xs font-semibold text-primary disabled:opacity-45"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{addingHist ? 'Adicionando...' : 'Adicionar ocorrência'}</span>
        </button>

        {historyEvents.length > 0 && (
          <ul className="space-y-1.5 pt-1">
            {historyEvents.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-background px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-on-surface">
                    {item.title}
                  </span>
                  {item.start_date && (
                    <span className="text-on-surface-variant">
                      {' '}
                      • {item.start_date}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleRemoveHistory(item.id)}
                  aria-label={`Remover ${item.title}`}
                  className="p-1 text-on-surface-variant hover:text-coral"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Contato de emergência */}
      <section className="space-y-3 rounded-2xl bg-surface-container-low p-4 shadow-soft">
        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 text-primary" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-on-surface">
            Contato de emergência (opcional)
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            value={emergencyName}
            onChange={(e) => setEmergencyName(e.target.value)}
            placeholder="Nome do contato"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <input
            type="text"
            value={emergencyRelation}
            onChange={(e) => setEmergencyRelation(e.target.value)}
            placeholder="Vínculo (ex.: Mãe, Cônjuge)"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <input
            type="tel"
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
            placeholder="Telefone"
            className="w-full rounded-xl bg-background px-3 py-2 text-xs text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>
      </section>

      <div className="space-y-2.5 pt-1">
        <div className="flex gap-2">
          <button
            type="button"
            disabled={savingStep !== null}
            onClick={onBack}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-full bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Voltar</span>
          </button>

          <button
            type="button"
            disabled={savingStep !== null}
            onClick={() => void handleFinishStep(false)}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
          >
            <span>
              {savingStep === 'full'
                ? 'Salvando...'
                : 'Continuar para segurança'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          disabled={savingStep !== null}
          onClick={() => void handleFinishStep(true)}
          className="min-h-[44px] w-full rounded-full bg-surface-container-low px-4 py-2 text-xs font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
        >
          {savingStep === 'partial'
            ? 'Salvando...'
            : 'Salvar parcialmente e completar informações clínicas depois'}
        </button>
      </div>
    </div>
  );
}
