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
  X,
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
import {
  ONBOARDING_BTN_GLASS_CLASS,
  ONBOARDING_BTN_PRIMARY_CLASS,
  ONBOARDING_COMPACT_FIELD_CLASS,
  OnboardingGlassCard,
} from '../components/OnboardingShell';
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

  // Card 1 — Alergia / Reação adversa
  const [allergySubstance, setAllergySubstance] = useState('');
  const [allergyCategory, setAllergyCategory] =
    useState<AllergyCategory>('medicamentosa');
  const [allergySeverity, setAllergySeverity] =
    useState<AllergySeverity>('moderada');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [addingAllergy, setAddingAllergy] = useState(false);

  // Card 2 — Condição / Diagnóstico
  const [condName, setCondName] = useState('');
  const [condStatus, setCondStatus] = useState<ConditionStatus>('ativa');
  const [addingCond, setAddingCond] = useState(false);

  // Card 3 — Cirurgia / Internação
  const [histType, setHistType] = useState<MedicalHistoryEventType>('cirurgia');
  const [histTitle, setHistTitle] = useState('');
  const [histDate, setHistDate] = useState('');
  const [addingHist, setAddingHist] = useState(false);

  // Card 4 — Contato de emergência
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
      <OnboardingGlassCard className="p-6 text-center text-xs text-[#4A5C55]">
        Carregando informações clínicas...
      </OnboardingGlassCard>
    );
  }

  const cardAddBtnClass =
    'inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-full border border-[#DCE5DF] bg-[#F7FAF8] px-3 text-xs font-semibold text-[#0E6B4E] transition-colors duration-150 hover:bg-[#EFF4F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#005139] disabled:opacity-45';

  return (
    <div className="flex flex-col gap-3">
      {/* Título da etapa */}
      <section className="flex items-center gap-3">
        <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8A45D]/45 bg-[#F7FAF8]/90 text-[#0E6B4E]">
          <Stethoscope className="h-[18px] w-[18px]" aria-hidden="true" />
        </div>
        <h1 className="font-display text-xl leading-snug font-semibold tracking-tight text-[#083D2D]">
          Etapa 2: Informações Clínicas Iniciais
        </h1>
      </section>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-[16px] border border-[#BA1A1A]/20 bg-[#FFDAD6]/80 px-4 py-2.5 text-xs font-medium text-[#93000A]"
        >
          {errorMsg}
        </div>
      )}

      {/* Cartão 1: Alergias e reações adversas */}
      <OnboardingGlassCard className="flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <AlertTriangle
              className="h-[18px] w-[18px] shrink-0 text-[#A66E14]"
              aria-hidden="true"
            />
            <h2 className="text-[13px] leading-snug font-semibold text-[#083D2D]">
              Alergias e reações adversas
            </h2>
          </div>
          <button
            type="button"
            disabled={addingAllergy || !allergySubstance.trim()}
            onClick={() => void handleAddAllergy()}
            className={cardAddBtnClass}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{addingAllergy ? 'Salvando...' : 'Adicionar'}</span>
          </button>
        </div>

        <input
          type="text"
          value={allergySubstance}
          onChange={(e) => setAllergySubstance(e.target.value)}
          placeholder="Substância (ex.: Dipirona, Penicilina)"
          aria-label="Substância da alergia ou reação"
          className={ONBOARDING_COMPACT_FIELD_CLASS}
        />

        <div className="grid grid-cols-2 gap-2">
          <select
            value={allergyCategory}
            onChange={(e) =>
              setAllergyCategory(e.target.value as AllergyCategory)
            }
            aria-label="Tipo de alergia"
            className={ONBOARDING_COMPACT_FIELD_CLASS}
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
            className={ONBOARDING_COMPACT_FIELD_CLASS}
          >
            {(Object.keys(ALLERGY_SEVERITY_META) as AllergySeverity[]).map(
              (sev) => (
                <option key={sev} value={sev}>
                  {ALLERGY_SEVERITY_META[sev].label}
                </option>
              )
            )}
          </select>
        </div>

        <input
          type="text"
          value={allergyReaction}
          onChange={(e) => setAllergyReaction(e.target.value)}
          placeholder="Sintoma ou reação (opcional)"
          aria-label="Sintoma ou reação apresentada"
          className={ONBOARDING_COMPACT_FIELD_CLASS}
        />

        {allergies.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-0.5">
            {allergies.map((item) => (
              <li
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#EFF4F1] px-2.5 py-1 text-xs font-medium text-[#083D2D]"
              >
                <span>
                  {item.substance}
                  <span className="ml-1 text-[11px] text-[#4A5C55]">
                    ({ALLERGY_SEVERITY_META[item.severity].label})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveAllergy(item.id)}
                  aria-label={`Remover ${item.substance}`}
                  className="rounded-full p-0.5 text-[#4A5C55] transition-colors hover:text-[#BA1A1A]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </OnboardingGlassCard>

      {/* Cartão 2: Diagnósticos e condições de saúde */}
      <OnboardingGlassCard className="flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <HeartPulse
              className="h-[18px] w-[18px] shrink-0 text-[#0E6B4E]"
              aria-hidden="true"
            />
            <h2 className="truncate text-sm font-semibold text-[#083D2D]">
              Diagnósticos e condições
            </h2>
          </div>
          <button
            type="button"
            disabled={addingCond || !condName.trim()}
            onClick={() => void handleAddCondition()}
            className={cardAddBtnClass}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{addingCond ? 'Salvando...' : 'Adicionar'}</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            value={condName}
            onChange={(e) => setCondName(e.target.value)}
            placeholder="Ex.: Hipertensão, Asma"
            aria-label="Nome do diagnóstico ou condição"
            className={`col-span-2 ${ONBOARDING_COMPACT_FIELD_CLASS}`}
          />
          <select
            value={condStatus}
            onChange={(e) => setCondStatus(e.target.value as ConditionStatus)}
            aria-label="Estado da condição"
            className={ONBOARDING_COMPACT_FIELD_CLASS}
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

        {conditions.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-0.5">
            {conditions.map((item) => (
              <li
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#EFF4F1] px-2.5 py-1 text-xs font-medium text-[#083D2D]"
              >
                <span>
                  {item.name}
                  <span className="ml-1 text-[11px] text-[#4A5C55]">
                    ({CONDITION_STATUS_META[item.status].label})
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveCondition(item.id)}
                  aria-label={`Remover ${item.name}`}
                  className="rounded-full p-0.5 text-[#4A5C55] transition-colors hover:text-[#BA1A1A]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </OnboardingGlassCard>

      {/* Cartão 3: Cirurgias e internações */}
      <OnboardingGlassCard className="flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Building2
              className="h-[18px] w-[18px] shrink-0 text-[#0E6B4E]"
              aria-hidden="true"
            />
            <h2 className="truncate text-sm font-semibold text-[#083D2D]">
              Cirurgias e internações
            </h2>
          </div>
          <button
            type="button"
            disabled={addingHist || !histTitle.trim()}
            onClick={() => void handleAddHistory()}
            className={cardAddBtnClass}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{addingHist ? 'Salvando...' : 'Adicionar'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={histType}
            onChange={(e) =>
              setHistType(e.target.value as MedicalHistoryEventType)
            }
            aria-label="Tipo de ocorrência médica"
            className={ONBOARDING_COMPACT_FIELD_CLASS}
          >
            {HISTORY_QUICK_TYPES.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={histDate}
            onChange={(e) => setHistDate(e.target.value)}
            aria-label="Data da ocorrência (opcional)"
            className={ONBOARDING_COMPACT_FIELD_CLASS}
          />
        </div>

        <input
          type="text"
          value={histTitle}
          onChange={(e) => setHistTitle(e.target.value)}
          placeholder="Descrição (ex.: Apendicectomia)"
          aria-label="Descrição da cirurgia ou internação"
          className={ONBOARDING_COMPACT_FIELD_CLASS}
        />

        {historyEvents.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 pt-0.5">
            {historyEvents.map((item) => (
              <li
                key={item.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE5DF] bg-[#EFF4F1] px-2.5 py-1 text-xs font-medium text-[#083D2D]"
              >
                <span>
                  {item.title}
                  {item.start_date ? (
                    <span className="ml-1 font-mono text-[11px] text-[#4A5C55]">
                      • {item.start_date}
                    </span>
                  ) : null}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemoveHistory(item.id)}
                  aria-label={`Remover ${item.title}`}
                  className="rounded-full p-0.5 text-[#4A5C55] transition-colors hover:text-[#BA1A1A]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </OnboardingGlassCard>

      {/* Cartão 4: Contato de emergência */}
      <OnboardingGlassCard className="flex flex-col gap-2.5 p-3.5">
        <div className="flex items-center gap-2">
          <Phone
            className="h-[18px] w-[18px] shrink-0 text-[#0E6B4E]"
            aria-hidden="true"
          />
          <h2 className="text-sm font-semibold text-[#083D2D]">
            Contato de emergência
          </h2>
        </div>

        <input
          type="text"
          value={emergencyName}
          onChange={(e) => setEmergencyName(e.target.value)}
          placeholder="Nome do contato"
          aria-label="Nome do contato de emergência"
          className={ONBOARDING_COMPACT_FIELD_CLASS}
        />

        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            value={emergencyRelation}
            onChange={(e) => setEmergencyRelation(e.target.value)}
            placeholder="Vínculo (ex.: Mãe)"
            aria-label="Vínculo do contato de emergência"
            className={ONBOARDING_COMPACT_FIELD_CLASS}
          />
          <input
            type="tel"
            value={emergencyPhone}
            onChange={(e) => setEmergencyPhone(e.target.value)}
            placeholder="Telefone"
            aria-label="Telefone do contato de emergência"
            className={ONBOARDING_COMPACT_FIELD_CLASS}
          />
        </div>
      </OnboardingGlassCard>

      {/* Ações da etapa */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={savingStep !== null}
          onClick={onBack}
          className={`shrink-0 ${ONBOARDING_BTN_GLASS_CLASS}`}
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Voltar</span>
        </button>

        <button
          type="button"
          disabled={savingStep !== null}
          onClick={() => void handleFinishStep(true)}
          className={`shrink-0 ${ONBOARDING_BTN_GLASS_CLASS}`}
        >
          <span>{savingStep === 'partial' ? 'Salvando...' : 'Pular'}</span>
        </button>

        <button
          type="button"
          disabled={savingStep !== null}
          onClick={() => void handleFinishStep(false)}
          className={`shrink-0 ${ONBOARDING_BTN_PRIMARY_CLASS}`}
        >
          <span>{savingStep === 'full' ? 'Salvando...' : 'Continuar'}</span>
          <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
