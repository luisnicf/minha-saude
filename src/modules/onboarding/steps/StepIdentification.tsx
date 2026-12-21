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
      <div className="rounded-2xl bg-surface-container-low p-6 text-center text-xs text-on-surface-variant shadow-soft">
        Carregando dados de identificação...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-sage text-primary">
          <UserRound className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="font-display text-lg text-on-surface">
            Etapa 1: Identificação do paciente
          </h2>
          <p className="text-xs text-on-surface-variant">
            Apenas o nome é necessário agora. Você pode ajustar ou completar
            qualquer campo depois na Ficha Clínica.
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

      <div className="space-y-3.5 rounded-2xl bg-surface-container-low p-4 shadow-soft">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-on-surface">
            Nome completo *
          </span>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Ex.: Maria Clara Souza"
            autoComplete="name"
            className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-on-surface">
            Nome social (opcional)
          </span>
          <input
            type="text"
            value={socialName}
            onChange={(e) => setSocialName(e.target.value)}
            placeholder="Como prefere ser chamado(a)"
            className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </label>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="flex items-center justify-between text-xs font-medium text-on-surface">
              <span>Data de nascimento</span>
              {liveAge !== null && (
                <span className="text-[11px] font-semibold text-primary">
                  {liveAge} {liveAge === 1 ? 'ano' : 'anos'}
                </span>
              )}
            </span>
            <input
              type="date"
              max={todayStr}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface">
              Sexo biológico
            </span>
            <select
              value={biologicalSex}
              onChange={(e) =>
                setBiologicalSex(e.target.value as BiologicalSex)
              }
              className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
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
          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface">
              Tipo sanguíneo
            </span>
            <select
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value as BloodType)}
              className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              {BLOOD_TYPES.map((bt) => (
                <option key={bt.value} value={bt.value}>
                  {bt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface">
              Altura (cm)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="Ex.: 170"
              className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-on-surface">
              Peso inicial (kg)
            </span>
            <input
              type="text"
              inputMode="decimal"
              value={initialWeightKg}
              onChange={(e) => setInitialWeightKg(e.target.value)}
              placeholder="Opcional"
              className="w-full rounded-xl bg-background px-3.5 py-2.5 text-sm text-on-surface shadow-soft focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </label>
        </div>

        <p className="text-[11px] text-on-surface-variant">
          A idade é calculada automaticamente pela data de nascimento, e o peso
          inicial (se informado) é salvo como sua primeira medição datada em
          Saúde Física.
        </p>
      </div>

      <div className="space-y-2.5 pt-1">
        <button
          type="submit"
          disabled={savingMode !== null}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-primary-foreground shadow-soft hover:bg-primary-container disabled:opacity-50"
        >
          <span>
            {savingMode === 'next'
              ? 'Salvando...'
              : 'Continuar para informações clínicas'}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <button
          type="button"
          disabled={savingMode !== null}
          onClick={() => void persistAndProceed('skip')}
          className="min-h-[44px] w-full rounded-full bg-surface-container-low px-4 py-2.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container disabled:opacity-50"
        >
          {savingMode === 'skip'
            ? 'Salvando...'
            : 'Salvar identificação e preencher informações clínicas depois'}
        </button>
      </div>
    </form>
  );
}
