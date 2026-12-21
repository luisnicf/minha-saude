import { useEffect, useState } from 'react';
import { ArrowRight, UserRound } from 'lucide-react';
import { useCurrentTimestamp } from '../../../shared/hooks/useCurrentTimestamp';
import { getLocalTodayIsoDate } from '../../clinical/helpers';
import {
  clinicalRepository,
  validateBirthDateInput,
} from '../../clinical/repository';
import {
  BIOLOGICAL_SEX_LABELS,
  BLOOD_TYPES,
  calculateAgeYears,
  type BiologicalSex,
  type BloodType,
} from '../../clinical/types';
import { physicalRepository } from '../../physical/repository';
import type { Profile } from '../../profile/types';
import {
  ONBOARDING_BTN_GLASS_CLASS,
  ONBOARDING_BTN_PRIMARY_CLASS,
  ONBOARDING_FIELD_CLASS,
  OnboardingGlassCard,
} from '../components/OnboardingShell';
import { onboardingService } from '../onboardingService';

interface Props {
  profile: Profile;
  onContinueToClinical: () => Promise<void>;
  onSkipClinicalToSecurity: () => Promise<void>;
}

export function StepIdentification({
  profile,
  onContinueToClinical,
  onSkipClinicalToSecurity,
}: Props) {
  const { nowMs } = useCurrentTimestamp();
  const todayStr = getLocalTodayIsoDate(nowMs);

  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState(
    profile.name && profile.name !== 'Meu perfil' ? profile.name : ''
  );
  const [socialName, setSocialName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [biologicalSex, setBiologicalSex] =
    useState<BiologicalSex>('nao_informado');
  const [bloodType, setBloodType] = useState<BloodType>('desconhecido');
  const [heightCm, setHeightCm] = useState('');
  const [initialWeightKg, setInitialWeightKg] = useState('');

  const [savingMode, setSavingMode] = useState<'next' | 'skip' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadExisting() {
      try {
        const [existing, weights] = await Promise.all([
          clinicalRepository.getIdentification(profile.id),
          physicalRepository.listWeights(profile.id),
        ]);
        if (!active) return;
        if (existing) {
          if (existing.full_name) setFullName(existing.full_name);
          if (existing.social_name) setSocialName(existing.social_name);
          if (existing.birth_date) setBirthDate(existing.birth_date);
          if (existing.biological_sex) setBiologicalSex(existing.biological_sex);
          if (existing.blood_type) setBloodType(existing.blood_type);
          if (existing.height_cm !== null && existing.height_cm !== undefined) {
            setHeightCm(String(existing.height_cm));
          }
        }
        if (weights[0]) {
          setInitialWeightKg(String(weights[0].weight_kg));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadExisting();
    return () => {
      active = false;
    };
  }, [profile.id]);

  const liveAge = calculateAgeYears(birthDate);

  async function persistAndProceed(mode: 'next' | 'skip') {
    setErrorMsg(null);

    if (!fullName.trim() && !socialName.trim()) {
      setErrorMsg('Informe seu nome completo (ou nome social) para continuar.');
      return;
    }

    if (birthDate.trim()) {
      try {
        validateBirthDateInput(birthDate);
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : 'Data de nascimento inválida.'
        );
        return;
      }
    }

    const parsedHeight = heightCm.trim()
      ? Number(heightCm.replace(',', '.'))
      : null;
    if (
      heightCm.trim() &&
      (parsedHeight === null ||
        Number.isNaN(parsedHeight) ||
        parsedHeight < 30 ||
        parsedHeight > 260)
    ) {
      setErrorMsg('Informe uma altura válida em centímetros (entre 30 e 260 cm).');
      return;
    }

    const parsedWeight = initialWeightKg.trim()
      ? Number(initialWeightKg.replace(',', '.'))
      : null;
    if (
      initialWeightKg.trim() &&
      (parsedWeight === null ||
        Number.isNaN(parsedWeight) ||
        parsedWeight < 1 ||
        parsedWeight > 500)
    ) {
      setErrorMsg('Informe um peso válido em quilogramas (entre 1 e 500 kg).');
      return;
    }

    setSavingMode(mode);
    try {
      await onboardingService.saveStepIdentification(
        profile.id,
        {
          full_name: fullName.trim(),
          social_name: socialName.trim() || null,
          birth_date: birthDate.trim() || null,
          biological_sex: biologicalSex,
          blood_type: bloodType,
          height_cm: parsedHeight,
          initial_weight_kg: parsedWeight,
        },
        mode === 'next' ? 'clinica' : 'seguranca'
      );

      if (mode === 'next') {
        await onContinueToClinical();
      } else {
        await onSkipClinicalToSecurity();
      }
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar os dados de identificação.'
      );
    } finally {
      setSavingMode(null);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void persistAndProceed('next');
  }

  if (loading) {
    return (
      <OnboardingGlassCard className="p-6 text-center text-xs text-[#4A5C55]">
        Carregando dados de identificação...
      </OnboardingGlassCard>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
      {/* Título da etapa */}
      <section className="flex items-center gap-3">
        <div className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#C8A45D]/45 bg-[#F7FAF8]/90 text-[#0E6B4E]">
          <UserRound className="h-[18px] w-[18px]" aria-hidden="true" />
        </div>
        <h1 className="font-display text-xl leading-snug font-semibold tracking-tight text-[#083D2D]">
          Etapa 1: Identificação do paciente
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

      {/* Cartão Modern Glass do formulário */}
      <OnboardingGlassCard className="flex flex-col gap-3.5 p-4">
        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-[#083D2D]">
            Nome completo *
          </span>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ex.: Maria Clara Souza"
            autoComplete="name"
            className={ONBOARDING_FIELD_CLASS}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs font-semibold text-[#083D2D]">
            Nome social (opcional)
          </span>
          <input
            type="text"
            value={socialName}
            onChange={(e) => setSocialName(e.target.value)}
            placeholder="Como prefere ser chamado(a)"
            className={ONBOARDING_FIELD_CLASS}
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="flex items-center justify-between text-xs font-semibold text-[#083D2D]">
              <span>Data de nascimento</span>
              {liveAge !== null && (
                <span className="font-mono text-[11px] font-semibold text-[#0E6B4E]">
                  {liveAge} {liveAge === 1 ? 'ano' : 'anos'}
                </span>
              )}
            </span>
            <input
              type="date"
              max={todayStr}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className={ONBOARDING_FIELD_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#083D2D]">
              Sexo biológico
            </span>
            <select
              value={biologicalSex}
              onChange={(e) =>
                setBiologicalSex(e.target.value as BiologicalSex)
              }
              className={ONBOARDING_FIELD_CLASS}
            >
              {(Object.keys(BIOLOGICAL_SEX_LABELS) as BiologicalSex[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {BIOLOGICAL_SEX_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-[#083D2D]">
              Tipo sanguíneo
            </span>
            <select
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value as BloodType)}
              className={ONBOARDING_FIELD_CLASS}
            >
              {BLOOD_TYPES.map((bt) => (
                <option key={bt.value} value={bt.value}>
                  {bt.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2.5 sm:col-span-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#083D2D]">
                Altura (cm)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                placeholder="Ex.: 170"
                className={ONBOARDING_FIELD_CLASS}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold text-[#083D2D]">
                Peso inicial (kg)
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={initialWeightKg}
                onChange={(e) => setInitialWeightKg(e.target.value)}
                placeholder="Opcional"
                className={ONBOARDING_FIELD_CLASS}
              />
            </label>
          </div>
        </div>
      </OnboardingGlassCard>

      {/* Ações da etapa */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          disabled={savingMode !== null}
          onClick={() => void persistAndProceed('skip')}
          className={ONBOARDING_BTN_GLASS_CLASS}
        >
          <span>{savingMode === 'skip' ? 'Salvando...' : 'Pular'}</span>
        </button>

        <button
          type="submit"
          disabled={savingMode !== null}
          className={`ml-auto ${ONBOARDING_BTN_PRIMARY_CLASS}`}
        >
          <span>{savingMode === 'next' ? 'Salvando...' : 'Continuar'}</span>
          <ArrowRight className="h-[18px] w-[18px]" aria-hidden="true" />
        </button>
      </div>
    </form>
  );
}
