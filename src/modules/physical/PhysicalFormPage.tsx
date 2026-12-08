import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Scale, HeartPulse, Activity } from 'lucide-react';
import { physicalRepository } from './repository';
import type { OtherMeasurements, PhysicalMetricType } from './types';

function toLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export const PhysicalFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { tipo, id } = useParams<{ tipo?: string; id?: string }>();
  const [searchParams] = useSearchParams();

  const initialMetric = (tipo ||
    searchParams.get('tipo') ||
    'peso') as PhysicalMetricType;

  const [metric, setMetric] = useState<PhysicalMetricType>(
    ['peso', 'pressao', 'frequencia'].includes(initialMetric) ? initialMetric : 'peso'
  );
  const [recordedAt, setRecordedAt] = useState(() =>
    toLocalInputDateTime(new Date().toISOString())
  );
  const [notes, setNotes] = useState('');

  // Campos de Peso e Medidas
  const [weightKg, setWeightKg] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [hipCm, setHipCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [armCm, setArmCm] = useState('');

  // Campos de Pressão Arterial
  const [systolic, setSystolic] = useState('');
  const [diastolic, setDiastolic] = useState('');

  // Campos de Frequência Cardíaca
  const [bpm, setBpm] = useState('');

  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id || !tipo) return;

    if (tipo === 'peso') {
      physicalRepository.getWeightById(id).then((item) => {
        if (!item) return;
        setMetric('peso');
        setRecordedAt(toLocalInputDateTime(item.recorded_at));
        setWeightKg(String(item.weight_kg));
        setWaistCm(item.waist_cm ? String(item.waist_cm) : '');
        setHipCm(item.measurementsParsed.hip_cm ? String(item.measurementsParsed.hip_cm) : '');
        setChestCm(
          item.measurementsParsed.chest_cm ? String(item.measurementsParsed.chest_cm) : ''
        );
        setArmCm(item.measurementsParsed.arm_cm ? String(item.measurementsParsed.arm_cm) : '');
        setNotes(item.notes ?? '');
      });
    } else if (tipo === 'pressao') {
      physicalRepository.getBloodPressureById(id).then((item) => {
        if (!item) return;
        setMetric('pressao');
        setRecordedAt(toLocalInputDateTime(item.recorded_at));
        setSystolic(String(item.systolic));
        setDiastolic(String(item.diastolic));
        setNotes(item.notes ?? '');
      });
    } else if (tipo === 'frequencia') {
      physicalRepository.getHeartRateById(id).then((item) => {
        if (!item) return;
        setMetric('frequencia');
        setRecordedAt(toLocalInputDateTime(item.recorded_at));
        setBpm(String(item.bpm));
        setNotes(item.notes ?? '');
      });
    }
  }, [id, tipo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isoDate = new Date(recordedAt).toISOString();
    setSaving(true);

    try {
      if (metric === 'peso') {
        const w = Number(weightKg.replace(',', '.'));
        if (Number.isNaN(w) || w <= 0) return;

        const parseOptional = (val: string): number | null => {
          if (!val.trim()) return null;
          const n = Number(val.replace(',', '.'));
          return Number.isNaN(n) || n <= 0 ? null : n;
        };

        const other: OtherMeasurements = {};
        const h = parseOptional(hipCm);
        const c = parseOptional(chestCm);
        const a = parseOptional(armCm);
        if (h !== null) other.hip_cm = h;
        if (c !== null) other.chest_cm = c;
        if (a !== null) other.arm_cm = a;

        const payload = {
          weight_kg: w,
          waist_cm: parseOptional(waistCm),
          other_measurements: other,
          recorded_at: isoDate,
          notes,
        };

        if (id) await physicalRepository.updateWeight(id, payload);
        else await physicalRepository.createWeight(payload);
      } else if (metric === 'pressao') {
        const sys = Math.round(Number(systolic));
        const dia = Math.round(Number(diastolic));
        if (Number.isNaN(sys) || Number.isNaN(dia) || sys <= 0 || dia <= 0) return;

        const payload = {
          systolic: sys,
          diastolic: dia,
          recorded_at: isoDate,
          notes,
        };

        if (id) await physicalRepository.updateBloodPressure(id, payload);
        else await physicalRepository.createBloodPressure(payload);
      } else {
        const heart = Math.round(Number(bpm));
        if (Number.isNaN(heart) || heart <= 0) return;

        const payload = {
          bpm: heart,
          recorded_at: isoDate,
          notes,
        };

        if (id) await physicalRepository.updateHeartRate(id, payload);
        else await physicalRepository.createHeartRate(payload);
      }

      navigate(`/saude-fisica?aba=${metric}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <header className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Voltar"
          className="rounded-full bg-white p-2 text-slate-600 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">
            {id ? 'Editar medição' : 'Nova medição física'}
          </h1>
          <p className="text-xs text-slate-500">Registro pessoal de acompanhamento</p>
        </div>
      </header>

      {/* Seletor de tipo (apenas na criação) */}
      {!id && (
        <div className="grid grid-cols-3 gap-2">
          {[
            { key: 'peso', label: 'Peso / Medidas', icon: Scale },
            { key: 'pressao', label: 'Pressão', icon: HeartPulse },
            { key: 'frequencia', label: 'Batimentos', icon: Activity },
          ].map(({ key, label, icon: Icon }) => {
            const selected = metric === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key as PhysicalMetricType)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-3 text-xs font-semibold transition ${
                  selected
                    ? 'border-petrol-700 bg-petrol-50 text-petrol-800 dark:border-petrol-600 dark:bg-petrol-900/40 dark:text-petrol-100'
                    : 'border-slate-200/70 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Data e horário da medição
            </label>
            <input
              type="datetime-local"
              value={recordedAt}
              onChange={(e) => setRecordedAt(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          {metric === 'peso' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                    Peso (kg) *
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="400"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    required
                    placeholder="Ex: 72.5"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                    Cintura (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="20"
                    max="250"
                    value={waistCm}
                    onChange={(e) => setWaistCm(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                    Quadril (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={hipCm}
                    onChange={(e) => setHipCm(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                    Tórax (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={chestCm}
                    onChange={(e) => setChestCm(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold uppercase text-slate-500">
                    Braço (cm)
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={armCm}
                    onChange={(e) => setArmCm(e.target.value)}
                    placeholder="—"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  />
                </div>
              </div>
            </>
          )}

          {metric === 'pressao' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                  Sistólica (máx) *
                </label>
                <input
                  type="number"
                  min="40"
                  max="260"
                  value={systolic}
                  onChange={(e) => setSystolic(e.target.value)}
                  required
                  placeholder="Ex: 120"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                  Diastólica (mín) *
                </label>
                <input
                  type="number"
                  min="20"
                  max="180"
                  value={diastolic}
                  onChange={(e) => setDiastolic(e.target.value)}
                  required
                  placeholder="Ex: 80"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>
            </div>
          )}

          {metric === 'frequencia' && (
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
                Batimentos por minuto (bpm) *
              </label>
              <input
                type="number"
                min="25"
                max="240"
                value={bpm}
                onChange={(e) => setBpm(e.target.value)}
                required
                placeholder="Ex: 72"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Observações (opcional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex: Em repouso, após caminhada, antes do café..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : id ? 'Atualizar medição' : 'Salvar medição'}
        </button>
      </form>
    </div>
  );
};