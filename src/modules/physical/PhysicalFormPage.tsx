import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Save } from 'lucide-react';
import { useProfile } from '../profile/ProfileProvider';
import { physicalRepository } from './repository';
import type { PhysicalMetricType } from './types';

function toLocalDateTime(iso?: string | null): string {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return format(new Date(), "yyyy-MM-dd'T'HH:mm");
  }
  return format(date, "yyyy-MM-dd'T'HH:mm");
}

function parseDecimal(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return Number.NaN;
  return Number(normalized);
}

function formatNumberInput(value?: number | null): string {
  if (value === null || value === undefined) return '';
  return String(value).replace('.', ',');
}

function validateOptionalCm(
  raw: string,
  label: string,
  min: number,
  max: number
): { value: number | undefined; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { value: undefined };
  const parsed = parseDecimal(trimmed);
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
    return {
      value: undefined,
      error: `${label} deve ser um valor entre ${min} e ${max} cm.`,
    };
  }
  return { value: parsed };
}

export function PhysicalFormPage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { activeProfileId } = useProfile();
  const isEditing = Boolean(id);

  const initialParam = searchParams.get('tipo');
  const initialMetric: PhysicalMetricType =
    initialParam === 'pressao' || initialParam === 'frequencia'
      ? initialParam
      : 'peso';

  const [metricType, setMetricType] =
    useState<PhysicalMetricType>(initialMetric);
  const [recordedAt, setRecordedAt] = useState<string>(() => toLocalDateTime());
  const [notes, setNotes] = useState<string>('');

  // Peso e medidas
  const [weightKg, setWeightKg] = useState<string>('');
  const [waistCm, setWaistCm] = useState<string>('');
  const [hipCm, setHipCm] = useState<string>('');
  const [chestCm, setChestCm] = useState<string>('');
  const [armCm, setArmCm] = useState<string>('');

  // Pressão arterial
  const [systolic, setSystolic] = useState<string>('');
  const [diastolic, setDiastolic] = useState<string>('');

  // Frequência cardíaca
  const [bpm, setBpm] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(isEditing);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadExisting = useCallback(async () => {
    if (!id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setNotFound(false);

    try {
      const hint = searchParams.get('tipo');
      const [w, bp, hr] = await Promise.all([
        !hint || hint === 'peso'
          ? physicalRepository.getWeightById(id, activeProfileId)
          : Promise.resolve(null),
        !hint || hint === 'pressao'
          ? physicalRepository.getBloodPressureById(id, activeProfileId)
          : Promise.resolve(null),
        !hint || hint === 'frequencia'
          ? physicalRepository.getHeartRateById(id, activeProfileId)
          : Promise.resolve(null),
      ]);

      // Fallback caso o query param "tipo" não corresponda ao registro real
      let foundWeight = w;
      let foundBp = bp;
      let foundHr = hr;
      if (!foundWeight && !foundBp && !foundHr && hint) {
        [foundWeight, foundBp, foundHr] = await Promise.all([
          physicalRepository.getWeightById(id, activeProfileId),
          physicalRepository.getBloodPressureById(id, activeProfileId),
          physicalRepository.getHeartRateById(id, activeProfileId),
        ]);
      }

      if (foundWeight) {
        setMetricType('peso');
        setWeightKg(formatNumberInput(foundWeight.weight_kg));
        setWaistCm(formatNumberInput(foundWeight.waist_cm));
        setHipCm(formatNumberInput(foundWeight.measurementsParsed.hip_cm));
        setChestCm(formatNumberInput(foundWeight.measurementsParsed.chest_cm));
        setArmCm(formatNumberInput(foundWeight.measurementsParsed.arm_cm));
        setRecordedAt(toLocalDateTime(foundWeight.recorded_at));
        setNotes(foundWeight.notes ?? '');
        return;
      }

      if (foundBp) {
        setMetricType('pressao');
        setSystolic(String(foundBp.systolic));
        setDiastolic(String(foundBp.diastolic));
        setRecordedAt(toLocalDateTime(foundBp.recorded_at));
        setNotes(foundBp.notes ?? '');
        return;
      }

      if (foundHr) {
        setMetricType('frequencia');
        setBpm(String(foundHr.bpm));
        setRecordedAt(toLocalDateTime(foundHr.recorded_at));
        setNotes(foundHr.notes ?? '');
        return;
      }

      setNotFound(true);
      setErrorMessage('Registro de saúde física não encontrado.');
    } catch (error) {
      console.error('Erro ao carregar registro de saúde física:', error);
      setErrorMessage('Não foi possível carregar os dados do registro.');
    } finally {
      setLoading(false);
    }
  }, [id, searchParams, activeProfileId]);

  useEffect(() => {
    void Promise.resolve().then(() => loadExisting());
  }, [loadExisting]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (notFound) return;

    const parsedDate = new Date(recordedAt);
    if (!recordedAt || Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('Informe uma data e hora válidas.');
      return;
    }

    const isoDate = parsedDate.toISOString();
    const cleanNotes = notes.trim() || undefined;

    if (metricType === 'peso') {
      const w = parseDecimal(weightKg);
      if (!Number.isFinite(w) || w < 0.5 || w > 400) {
        setErrorMessage('Informe um peso válido entre 0,5 kg e 400 kg.');
        return;
      }

      const waist = validateOptionalCm(waistCm, 'Cintura', 20, 260);
      if (waist.error) {
        setErrorMessage(waist.error);
        return;
      }
      const hip = validateOptionalCm(hipCm, 'Quadril', 20, 260);
      if (hip.error) {
        setErrorMessage(hip.error);
        return;
      }
      const chest = validateOptionalCm(chestCm, 'Tórax / busto', 20, 260);
      if (chest.error) {
        setErrorMessage(chest.error);
        return;
      }
      const arm = validateOptionalCm(armCm, 'Braço', 8, 120);
      if (arm.error) {
        setErrorMessage(arm.error);
        return;
      }

      setSaving(true);
      try {
        const payload = {
          weight_kg: Math.round(w * 100) / 100,
          waist_cm: waist.value ?? null,
          other_measurements: {
            hip_cm: hip.value,
            chest_cm: chest.value,
            arm_cm: arm.value,
          },
          recorded_at: isoDate,
          notes: cleanNotes,
        };

        if (isEditing && id) {
          await physicalRepository.updateWeight(id, payload, activeProfileId);
        } else {
          await physicalRepository.createWeight({ ...payload, profile_id: activeProfileId });
        }
        navigate('/saude-fisica?tipo=peso', { replace: true });
      } catch (error) {
        console.error('Erro ao salvar registro de peso:', error);
        setErrorMessage('Não foi possível salvar o registro.');
      } finally {
        setSaving(false);
      }
      return;
    }

    if (metricType === 'pressao') {
      const sys = parseDecimal(systolic);
      const dia = parseDecimal(diastolic);

      if (!Number.isFinite(sys) || !Number.isFinite(dia)) {
        setErrorMessage(
          'Informe valores numéricos válidos para pressão sistólica e diastólica.'
        );
        return;
      }
      if (sys < 50 || sys > 300) {
        setErrorMessage(
          'A pressão sistólica deve estar entre 50 e 300 mmHg.'
        );
        return;
      }
      if (dia < 30 || dia > 200) {
        setErrorMessage(
          'A pressão diastólica deve estar entre 30 e 200 mmHg.'
        );
        return;
      }
      if (sys <= dia) {
        setErrorMessage(
          'A pressão sistólica deve ser maior que a pressão diastólica.'
        );
        return;
      }

      setSaving(true);
      try {
        const payload = {
          systolic: Math.round(sys),
          diastolic: Math.round(dia),
          recorded_at: isoDate,
          notes: cleanNotes,
        };

        if (isEditing && id) {
          await physicalRepository.updateBloodPressure(id, payload, activeProfileId);
        } else {
          await physicalRepository.createBloodPressure({ ...payload, profile_id: activeProfileId });
        }
        navigate('/saude-fisica?tipo=pressao', { replace: true });
      } catch (error) {
        console.error('Erro ao salvar pressão arterial:', error);
        setErrorMessage('Não foi possível salvar o registro.');
      } finally {
        setSaving(false);
      }
      return;
    }

    const rate = parseDecimal(bpm);
    if (!Number.isFinite(rate) || rate < 25 || rate > 250) {
      setErrorMessage(
        'Informe uma frequência cardíaca válida entre 25 e 250 bpm.'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        bpm: Math.round(rate),
        recorded_at: isoDate,
        notes: cleanNotes,
      };

      if (isEditing && id) {
        await physicalRepository.updateHeartRate(id, payload, activeProfileId);
      } else {
        await physicalRepository.createHeartRate({ ...payload, profile_id: activeProfileId });
      }
      navigate('/saude-fisica?tipo=frequencia', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar frequência cardíaca:', error);
      setErrorMessage('Não foi possível salvar o registro.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 px-5 pt-4 pb-24">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Voltar"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-surface-container-low text-on-surface shadow-soft transition-colors hover:bg-surface-container"
        >
          <ArrowLeft className="h-5 w-5" aria-hidden="true" />
        </button>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-coral">
            Medidas e sinais
          </p>
          <h1 className="font-display text-2xl text-on-surface">
            {isEditing ? 'Editar saúde física' : 'Registrar saúde física'}
          </h1>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl bg-tint-coral p-4 text-xs font-semibold text-coral shadow-soft"
        >
          {errorMessage}
        </div>
      )}

      {loading ? (
        <div className="h-56 animate-pulse rounded-xl bg-surface-container-low" />
      ) : notFound ? null : (
        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
          {/* Tipo de medida */}
          <section className="space-y-2 rounded-xl bg-surface-container-low p-4 shadow-soft">
            <h2 className="text-xs font-semibold text-on-surface">
              Tipo de registro
            </h2>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'peso', label: 'Peso' },
                  { id: 'pressao', label: 'Pressão' },
                  { id: 'frequencia', label: 'Freq. card.' },
                ] as const
              ).map((opt) => {
                const active = metricType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isEditing}
                    onClick={() => setMetricType(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-coral text-coral-foreground'
                        : 'bg-surface-container text-on-surface hover:bg-surface-container-high disabled:opacity-45'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Campos específicos */}
          <section className="space-y-4 rounded-xl bg-surface-container-low p-4 shadow-soft">
            {metricType === 'peso' && (
              <>
                <div>
                  <label
                    htmlFor="phys-weight"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Peso (kg)
                  </label>
                  <input
                    id="phys-weight"
                    type="text"
                    inputMode="decimal"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Ex.: 72,4"
                    required
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface placeholder:text-on-surface-variant"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="phys-waist"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Cintura (cm)
                    </label>
                    <input
                      id="phys-waist"
                      type="text"
                      inputMode="decimal"
                      value={waistCm}
                      onChange={(e) => setWaistCm(e.target.value)}
                      placeholder="Opcional"
                      className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="phys-hip"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Quadril (cm)
                    </label>
                    <input
                      id="phys-hip"
                      type="text"
                      inputMode="decimal"
                      value={hipCm}
                      onChange={(e) => setHipCm(e.target.value)}
                      placeholder="Opcional"
                      className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="phys-chest"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Tórax / busto (cm)
                    </label>
                    <input
                      id="phys-chest"
                      type="text"
                      inputMode="decimal"
                      value={chestCm}
                      onChange={(e) => setChestCm(e.target.value)}
                      placeholder="Opcional"
                      className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="phys-arm"
                      className="block text-xs font-semibold text-on-surface"
                    >
                      Braço (cm)
                    </label>
                    <input
                      id="phys-arm"
                      type="text"
                      inputMode="decimal"
                      value={armCm}
                      onChange={(e) => setArmCm(e.target.value)}
                      placeholder="Opcional"
                      className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                    />
                  </div>
                </div>
              </>
            )}

            {metricType === 'pressao' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="phys-sys"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Sistólica (mmHg)
                  </label>
                  <input
                    id="phys-sys"
                    type="number"
                    min={50}
                    max={300}
                    value={systolic}
                    onChange={(e) => setSystolic(e.target.value)}
                    placeholder="Ex.: 120"
                    required
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                  />
                </div>

                <div>
                  <label
                    htmlFor="phys-dia"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    Diastólica (mmHg)
                  </label>
                  <input
                    id="phys-dia"
                    type="number"
                    min={30}
                    max={200}
                    value={diastolic}
                    onChange={(e) => setDiastolic(e.target.value)}
                    placeholder="Ex.: 80"
                    required
                    className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                  />
                </div>
              </div>
            )}

            {metricType === 'frequencia' && (
              <div>
                <label
                  htmlFor="phys-bpm"
                  className="block text-xs font-semibold text-on-surface"
                >
                  Frequência cardíaca (bpm)
                </label>
                <input
                  id="phys-bpm"
                  type="number"
                  min={25}
                  max={250}
                  value={bpm}
                  onChange={(e) => setBpm(e.target.value)}
                  placeholder="Ex.: 72"
                  required
                  className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="phys-date"
                className="block text-xs font-semibold text-on-surface"
              >
                Data e hora
              </label>
              <input
                id="phys-date"
                type="datetime-local"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                required
                className="mt-1.5 min-h-[48px] w-full rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-sm font-tabular text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="phys-notes"
                className="block text-xs font-semibold text-on-surface"
              >
                Observações (opcional)
              </label>
              <textarea
                id="phys-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: em repouso, após caminhada..."
                className="mt-1.5 w-full rounded-xl border border-outline-variant bg-surface-container-lowest p-3.5 text-sm text-on-surface placeholder:text-on-surface-variant"
              />
            </div>
          </section>

          <button
            type="submit"
            disabled={saving}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground shadow-soft transition-colors hover:bg-primary-container disabled:opacity-60"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            <span>
              {saving
                ? 'Salvando...'
                : isEditing
                  ? 'Salvar alterações'
                  : 'Salvar registro'}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}
