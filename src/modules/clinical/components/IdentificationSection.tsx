import { useState } from 'react';
import { CheckCircle2, Save, UserRound } from 'lucide-react';
import { useCurrentTimestamp } from '../../../shared/hooks/useCurrentTimestamp';
import { getLocalTodayIsoDate } from '../helpers';
import { clinicalRepository, validateBirthDateInput } from '../repository';
import {
  BIOLOGICAL_SEX_LABELS,
  BLOOD_TYPES,
  calculateAgeYears,
  calculateBmi,
  type BiologicalSex,
  type BloodType,
  type ClinicalRecordBundle,
} from '../types';

interface Props {
  bundle: ClinicalRecordBundle;
  onSaved: () => Promise<void>;
}

export function IdentificationSection({ bundle, onSaved }: Props) {
  const { nowMs } = useCurrentTimestamp();
  const todayStr = getLocalTodayIsoDate(nowMs);
  const id = bundle.identification;

  const [fullName, setFullName] = useState(id?.full_name ?? '');
  const [socialName, setSocialName] = useState(id?.social_name ?? '');
  const [birthDate, setBirthDate] = useState(id?.birth_date ?? '');
  const [biologicalSex, setBiologicalSex] = useState<string>(
    id?.biological_sex ?? ''
  );
  const [bloodType, setBloodType] = useState<string>(id?.blood_type ?? '');
  const [heightCm, setHeightCm] = useState(
    id?.height_cm !== null && id?.height_cm !== undefined
      ? String(id.height_cm)
      : ''
  );
  const [weightKg, setWeightKg] = useState(
    bundle.latestWeight ? String(bundle.latestWeight.weight_kg) : ''
  );
  const [occupation, setOccupation] = useState(id?.occupation ?? '');
  const [emergencyName, setEmergencyName] = useState(
    id?.emergency_contact_name ?? ''
  );
  const [emergencyRelation, setEmergencyRelation] = useState(
    id?.emergency_contact_relation ?? ''
  );
  const [emergencyPhone, setEmergencyPhone] = useState(
    id?.emergency_contact_phone ?? ''
  );
  const [generalNotes, setGeneralNotes] = useState(id?.general_notes ?? '');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const parsedHeight = heightCm.trim()
    ? Number(heightCm.replace(',', '.'))
    : null;
  const parsedWeight = weightKg.trim()
    ? Number(weightKg.replace(',', '.'))
    : null;
  const liveAge = calculateAgeYears(birthDate);
  const liveBmi = calculateBmi(parsedWeight, parsedHeight);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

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

    if (
      heightCm.trim() &&
      (parsedHeight === null || Number.isNaN(parsedHeight))
    ) {
      setErrorMsg('Informe a altura em centímetros (ex.: 172).');
      return;
    }
    if (
      weightKg.trim() &&
      (parsedWeight === null || Number.isNaN(parsedWeight))
    ) {
      setErrorMsg('Informe o peso em quilogramas (ex.: 70,5).');
      return;
    }

    setSaving(true);
    try {
      await clinicalRepository.saveIdentification({
        profile_id: bundle.profileId,
        full_name: fullName,
        social_name: socialName,
        birth_date: birthDate || null,
        biological_sex: (biologicalSex || null) as BiologicalSex | null,
        blood_type: (bloodType || null) as BloodType | null,
        height_cm: parsedHeight,
        current_weight_kg: parsedWeight,
        occupation,
        emergency_contact_name: emergencyName,
        emergency_contact_relation: emergencyRelation,
        emergency_contact_phone: emergencyPhone,
        general_notes: generalNotes,
      });
      await onSaved();
      setFeedback('Informações pessoais salvas com sucesso.');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Não foi possível salvar a identificação.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-tint-sage text-primary">
          <UserRound className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-base font-semibold text-on-surface">
            Identificação e informações pessoais
          </h2>
          <p className="text-xs text-on-surface-variant">
            Todos os campos são opcionais. Preencha apenas o que fizer sentido
            para o acompanhamento clínico.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl bg-tint-sage p-3.5 text-xs font-semibold text-success shadow-soft"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral p-3.5 text-xs font-semibold text-coral shadow-soft"
        >
          {errorMsg}
        </div>
      )}

      {/* Bloco 1: Dados pessoais */}
      <section className="space-y-3.5 rounded-xl bg-surface-container-low p-4 shadow-soft">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          Dados pessoais
        </h3>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="clin-full-name"
              className="block text-xs font-semibold text-on-surface"
            >
              Nome completo
            </label>
            <input
              id="clin-full-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome completo conforme documento"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
            />
          </div>

          <div>
            <label
              htmlFor="clin-social-name"
              className="block text-xs font-semibold text-on-surface"
            >
              Nome social (opcional)
            </label>
            <input
              id="clin-social-name"
              type="text"
              value={socialName}
              onChange={(e) => setSocialName(e.target.value)}
              placeholder="Como prefere ser chamado(a)"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="clin-birth-date"
              className="block text-xs font-semibold text-on-surface"
            >
              Data de nascimento
              {liveAge !== null && (
                <span className="ml-1.5 font-normal text-primary font-tabular">
                  ({liveAge} anos)
                </span>
              )}
            </label>
            <input
              id="clin-birth-date"
              type="date"
              min="1900-01-01"
              max={todayStr}
              value={birthDate}
              onChange={(e) => setBirthDate(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface font-tabular"
            />
          </div>

          <div>
            <label
              htmlFor="clin-bio-sex"
              className="block text-xs font-semibold text-on-surface"
            >
              Sexo biológico (clínico)
            </label>
            <select
              id="clin-bio-sex"
              value={biologicalSex}
              onChange={(e) => setBiologicalSex(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            >
              <option value="">Não informado</option>
              {(Object.keys(BIOLOGICAL_SEX_LABELS) as BiologicalSex[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {BIOLOGICAL_SEX_LABELS[key]}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="clin-blood-type"
              className="block text-xs font-semibold text-on-surface"
            >
              Tipo sanguíneo e Rh
            </label>
            <select
              id="clin-blood-type"
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3 text-sm text-on-surface"
            >
              <option value="">Selecionar</option>
              {BLOOD_TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="clin-height"
              className="block text-xs font-semibold text-on-surface"
            >
              Altura (cm)
            </label>
            <input
              id="clin-height"
              type="text"
              inputMode="decimal"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder="Ex.: 170"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface font-tabular"
            />
          </div>

          <div>
            <label
              htmlFor="clin-weight"
              className="block text-xs font-semibold text-on-surface"
            >
              Peso atual (kg)
              {liveBmi && (
                <span className="ml-1.5 font-normal text-primary font-tabular">
                  (IMC {liveBmi})
                </span>
              )}
            </label>
            <input
              id="clin-weight"
              type="text"
              inputMode="decimal"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder="Ex.: 68,5"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface font-tabular"
            />
            <p className="mt-1 text-[11px] text-on-surface-variant">
              Sincronizado automaticamente com Saúde Física.
            </p>
          </div>

          <div>
            <label
              htmlFor="clin-occupation"
              className="block text-xs font-semibold text-on-surface"
            >
              Profissão / Ocupação
            </label>
            <input
              id="clin-occupation"
              type="text"
              value={occupation}
              onChange={(e) => setOccupation(e.target.value)}
              placeholder="Ex.: Professora, aposentado..."
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
            />
          </div>
        </div>
      </section>

      {/* Bloco 2: Contato de emergência e observações */}
      <section className="space-y-3.5 rounded-xl bg-surface-container-low p-4 shadow-soft">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          Contato de emergência e observações
        </h3>

        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="clin-emg-name"
              className="block text-xs font-semibold text-on-surface"
            >
              Nome do contato
            </label>
            <input
              id="clin-emg-name"
              type="text"
              value={emergencyName}
              onChange={(e) => setEmergencyName(e.target.value)}
              placeholder="Ex.: Maria Silva"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
            />
          </div>

          <div>
            <label
              htmlFor="clin-emg-rel"
              className="block text-xs font-semibold text-on-surface"
            >
              Vínculo
            </label>
            <input
              id="clin-emg-rel"
              type="text"
              value={emergencyRelation}
              onChange={(e) => setEmergencyRelation(e.target.value)}
              placeholder="Ex.: Cônjuge, mãe, amigo(a)"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface"
            />
          </div>

          <div>
            <label
              htmlFor="clin-emg-phone"
              className="block text-xs font-semibold text-on-surface"
            >
              Telefone
            </label>
            <input
              id="clin-emg-phone"
              type="tel"
              value={emergencyPhone}
              onChange={(e) => setEmergencyPhone(e.target.value)}
              placeholder="(00) 90000-0000"
              className="mt-1 min-h-[44px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm text-on-surface font-tabular"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="clin-general-notes"
            className="block text-xs font-semibold text-on-surface"
          >
            Observações gerais
          </label>
          <textarea
            id="clin-general-notes"
            rows={3}
            value={generalNotes}
            onChange={(e) => setGeneralNotes(e.target.value)}
            placeholder="Ex.: plano de saúde, preferências de atendimento, necessidades especiais..."
            className="mt-1 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
          />
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:opacity-60"
        >
          <Save className="h-4 w-4" aria-hidden="true" />
          <span>{saving ? 'Salvando...' : 'Salvar identificação'}</span>
        </button>
      </div>
    </form>
  );
}
