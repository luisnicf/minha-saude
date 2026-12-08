export interface SleepEntry {
  id: string;
  sleep_start: string;
  sleep_end: string;
  duration_minutes: number;
  quality: number;
  awakenings_count: number;
  wake_feeling?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export const WAKE_FEELINGS = [
  'Revigorado(a)',
  'Descansado(a)',
  'Neutro(a)',
  'Sonolento(a)',
  'Cansado(a)',
  'Indisposto(a)',
];

export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}