import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { format } from 'date-fns';
import { ArrowLeft, Save } from 'lucide-react';
import { physicalRepository } from './repository';
import type { PhysicalMetricType } from './types';

function toLocalDateTime(): string {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm");
}

function parseDecimal(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  return Number(normalized);
}

export function PhysicalFormPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialParam = searchParams.get('tipo');
  const initialMetric: PhysicalMetricType =
    initialParam === 'pressao' || initialParam === 'frequencia'
      ? initialParam
      : 'peso';

  const [metricType, setMetricType] = useState<PhysicalMetricType>(initialMetric);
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

  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const parsedDate = new Date(recordedAt);
    if (!recordedAt || Number.isNaN(parsedDate.getTime())) {
      setErrorMessage('Informe uma data e hora válidas.');
      return;
    }

    setSaving(true);
    try {
      const isoDate = parsedDate.toISOString();
      const cleanNotes = notes.trim() || undefined;

      if (metricType === 'peso') {
        const w = parseDecimal(weightKg);
        if (!w || Number.isNaN(w) || w <= 0) {
          setErrorMessage('Informe um peso válido em kg.');
          setSaving(false);
          return;
        }

        const waist = waistCm.trim() ? parseDecimal(waistCm) : null;
        const hip = hipCm.trim() ? parseDecimal(hipCm) : undefined;
        const chest = chestCm.trim() ? parseDecimal(chestCm) : undefined;
        const arm = armCm.trim() ? parseDecimal(armCm) : undefined;

        await physicalRepository.createWeight({
          weight_kg: w,
          waist_cm: waist && !Number.isNaN(waist) ? waist : null,
          other_measurements: {
            hip_cm: hip && !Number.isNaN(hip) ? hip : undefined,
            chest_cm: chest && !Number.isNaN(chest) ? chest : undefined,
            arm_cm: arm && !Number.isNaN(arm) ? arm : undefined,
          },
          recorded_at: isoDate,
          notes: cleanNotes,
        });
      } else if (metricType === 'pressao') {
        const sys = Number(systolic);
        const dia = Number(diastolic);
        if (!sys || !dia || sys <= 0 || dia <= 0) {
          setErrorMessage('Informe valores válidos para pressão sistólica e diastólica.');
          setSaving(false);
          return;
        }

        await physicalRepository.createBloodPressure({
          systolic: Math.round(sys),
          diastolic: Math.round(dia),
          recorded_at: isoDate,
          notes: cleanNotes,
        });
      } else {
        const rate = Number(bpm);
        if (!rate || rate <= 0) {
          setErrorMessage('Informe uma frequência cardíaca válida em bpm.');
          setSaving(false);
          return;
        }

        await physicalRepository.createHeartRate({
          bpm: Math.round(rate),
          recorded_at: isoDate,
          notes: cleanNotes,
        });
      }

      navigate('/saude-fisica', { replace: true });
    } catch (error) {
      console.error('Erro ao salvar registro físico:', error);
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
            Registrar saúde física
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
                  onClick={() => setMetricType(opt.id)}
                  className={`min-h-[44px] rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-coral text-coral-foreground'
                      : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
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
          <span>{saving ? 'Salvando...' : 'Salvar registro'}</span>
        </button>
      </form>
    </div>
  );
}