export type MoodLevel =
  | 'muito_triste'
  | 'triste'
  | 'neutro'
  | 'bem'
  | 'muito_feliz'
  | 'irritado';

export type ThoughtSpeed =
  | 'lentos'
  | 'normais'
  | 'acelerados'
  | 'muito_acelerados'
  | 'dispersos';

export interface MoodEntry {
  id: string;
  recorded_at: string;
  mood: MoodLevel;
  energy: number;
  anxiety: number;
  irritability: number;
  thoughts: ThoughtSpeed;
  impulsivity: number;
  events?: string | null;
  notes?: string | null;
  tags?: string | null;
  tagsList: string[];
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export const MOOD_OPTIONS: Array<{
  value: MoodLevel;
  label: string;
  chartScore: number;
  badgeClass: string;
  barClass: string;
}> = [
  {
    value: 'muito_feliz',
    label: 'Muito feliz',
    chartScore: 5,
    badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-200',
    barClass: 'bg-emerald-500',
  },
  {
    value: 'bem',
    label: 'Bem',
    chartScore: 4,
    badgeClass: 'bg-petrol-50 text-petrol-700 dark:bg-petrol-900/50 dark:text-petrol-100',
    barClass: 'bg-petrol-600',
  },
  {
    value: 'neutro',
    label: 'Neutro',
    chartScore: 3,
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    barClass: 'bg-slate-400',
  },
  {
    value: 'irritado',
    label: 'Irritado',
    chartScore: 2,
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
    barClass: 'bg-amber-500',
  },
  {
    value: 'triste',
    label: 'Triste',
    chartScore: 2,
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-200',
    barClass: 'bg-sky-500',
  },
  {
    value: 'muito_triste',
    label: 'Muito triste',
    chartScore: 1,
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-200',
    barClass: 'bg-indigo-500',
  },
];

export const THOUGHT_OPTIONS: Array<{ value: ThoughtSpeed; label: string }> = [
  { value: 'lentos', label: 'Lentos' },
  { value: 'normais', label: 'Normais' },
  { value: 'acelerados', label: 'Acelerados' },
  { value: 'muito_acelerados', label: 'Muito acelerados' },
  { value: 'dispersos', label: 'Dispersos' },
];

export function getMoodMeta(mood: MoodLevel) {
  return MOOD_OPTIONS.find((m) => m.value === mood) ?? MOOD_OPTIONS[2];
}

export function getThoughtLabel(thought: ThoughtSpeed): string {
  return THOUGHT_OPTIONS.find((t) => t.value === thought)?.label ?? 'Normais';
}