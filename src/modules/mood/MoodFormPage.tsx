import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { moodRepository } from './repository';
import {
  MOOD_OPTIONS,
  THOUGHT_OPTIONS,
  type MoodLevel,
  type ThoughtSpeed,
} from './types';

function toLocalInputDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

interface ScaleSelectorProps {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (val: number) => void;
  lowHint: string;
  highHint: string;
}

const ScaleSelector: React.FC<ScaleSelectorProps> = ({
  label,
  min,
  max,
  value,
  onChange,
  lowHint,
  highHint,
}) => {
  const steps = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-xs font-semibold uppercase text-slate-500">{label}</label>
        <span className="text-xs font-bold text-petrol-700 dark:text-petrol-100">
          {value}/{max}
        </span>
      </div>
      <div className="grid grid-cols-6 gap-1.5">
        {steps.map((step) => (
          <button
            key={step}
            type="button"
            onClick={() => onChange(step)}
            className={`rounded-xl py-2.5 text-xs font-bold transition ${
              value === step
                ? 'bg-petrol-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-950 dark:text-slate-300'
            }`}
          >
            {step}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-slate-400">
        <span>{lowHint}</span>
        <span>{highHint}</span>
      </div>
    </div>
  );
};

export const MoodFormPage: React.FC = () => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();

  const [recordedAt, setRecordedAt] = useState(() =>
    toLocalInputDateTime(new Date().toISOString())
  );
  const [mood, setMood] = useState<MoodLevel>('bem');
  const [energy, setEnergy] = useState(3);
  const [anxiety, setAnxiety] = useState(1);
  const [irritability, setIrritability] = useState(0);
  const [thoughts, setThoughts] = useState<ThoughtSpeed>('normais');
  const [impulsivity, setImpulsivity] = useState(0);
  const [events, setEvents] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    moodRepository.getById(id).then((existing) => {
      if (!existing) return;
      setRecordedAt(toLocalInputDateTime(existing.recorded_at));
      setMood(existing.mood);
      setEnergy(existing.energy);
      setAnxiety(existing.anxiety);
      setIrritability(existing.irritability);
      setThoughts(existing.thoughts);
      setImpulsivity(existing.impulsivity);
      setEvents(existing.events ?? '');
      setNotes(existing.notes ?? '');
      setTags(existing.tagsList);
    });
  }, [id]);

  const handleAddTag = () => {
    const clean = tagInput.trim().toLowerCase();
    if (!clean || tags.includes(clean)) {
      setTagInput('');
      return;
    }
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        recorded_at: new Date(recordedAt).toISOString(),
        mood,
        energy,
        anxiety,
        irritability,
        thoughts,
        impulsivity,
        events,
        notes,
        tags,
      };
      if (id) {
        await moodRepository.update(id, payload);
      } else {
        await moodRepository.create(payload);
      }
      navigate('/humor');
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
            {id ? 'Editar registro de humor' : 'Como você está agora?'}
          </h1>
          <p className="text-xs text-slate-500">Registro pessoal de acompanhamento</p>
        </div>
      </header>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Seleção principal de Humor */}
        <section className="space-y-3 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Data e horário
            </label>
            <input
              type="datetime-local"
              value={recordedAt}
              onChange={(e) => setRecordedAt(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
              Estado emocional
            </label>
            <div className="grid grid-cols-2 gap-2">
              {MOOD_OPTIONS.map((opt) => {
                const selected = mood === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMood(opt.value)}
                    className={`rounded-2xl border px-3.5 py-3 text-left text-sm font-semibold transition ${
                      selected
                        ? 'border-petrol-700 bg-petrol-50 text-petrol-800 dark:border-petrol-600 dark:bg-petrol-900/40 dark:text-petrol-100'
                        : 'border-slate-100 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Indicadores numéricos */}
        <section className="space-y-5 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <ScaleSelector
            label="Energia"
            min={1}
            max={5}
            value={energy}
            onChange={setEnergy}
            lowHint="1 • Muito baixa"
            highHint="5 • Muito alta"
          />

          <ScaleSelector
            label="Ansiedade"
            min={0}
            max={5}
            value={anxiety}
            onChange={setAnxiety}
            lowHint="0 • Nenhuma"
            highHint="5 • Intensa"
          />

          <ScaleSelector
            label="Irritabilidade"
            min={0}
            max={5}
            value={irritability}
            onChange={setIrritability}
            lowHint="0 • Nenhuma"
            highHint="5 • Intensa"
          />

          <ScaleSelector
            label="Impulsividade"
            min={0}
            max={5}
            value={impulsivity}
            onChange={setImpulsivity}
            lowHint="0 • Nenhuma"
            highHint="5 • Intensa"
          />

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase text-slate-500">
              Ritmo dos pensamentos
            </label>
            <div className="flex flex-wrap gap-2">
              {THOUGHT_OPTIONS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setThoughts(t.value)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                    thoughts === t.value
                      ? 'bg-petrol-700 text-white'
                      : 'bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Contexto e Tags */}
        <section className="space-y-4 rounded-card bg-white p-4 shadow-xs ring-1 ring-slate-200/70 dark:bg-slate-900 dark:ring-slate-800">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Acontecimentos relevantes
            </label>
            <input
              value={events}
              onChange={(e) => setEvents(e.target.value)}
              placeholder="Ex: Reunião importante, caminhada, conversa difícil"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Tags
            </label>
            <div className="flex gap-2">
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddTag();
                  }
                }}
                placeholder="Ex: trabalho, família, terapia"
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={handleAddTag}
                aria-label="Adicionar tag"
                className="rounded-xl bg-slate-200 px-3 text-slate-700 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-petrol-50 px-2.5 py-1 text-xs font-medium text-petrol-700 dark:bg-petrol-900/40 dark:text-petrol-100"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((t) => t !== tag))}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-slate-500">
              Observações
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Escreva livremente sobre o que percebeu..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-800 outline-none focus:border-petrol-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-petrol-700 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-petrol-800 active:scale-[0.99] disabled:opacity-50"
        >
          {saving ? 'Salvando...' : id ? 'Atualizar registro' : 'Salvar registro de humor'}
        </button>
      </form>
    </div>
  );
};