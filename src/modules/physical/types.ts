export type PhysicalMetricType = 'peso' | 'pressao' | 'frequencia';

export interface OtherMeasurements {
  hip_cm?: number | null;
  chest_cm?: number | null;
  arm_cm?: number | null;
}

export interface WeightEntry {
  id: string;
  weight_kg: number;
  waist_cm?: number | null;
  other_measurements?: string | null;
  measurementsParsed: OtherMeasurements;
  recorded_at: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface BloodPressureEntry {
  id: string;
  systolic: number;
  diastolic: number;
  recorded_at: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface HeartRateEntry {
  id: string;
  bpm: number;
  recorded_at: string;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export function getBpReference(
  systolic: number,
  diastolic: number
): { label: string; badgeClass: string } {
  if (systolic < 90 || diastolic < 60) {
    return {
      label: 'Abaixo de 90×60',
      badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-200',
    };
  }
  if (systolic < 120 && diastolic < 80) {
    return {
      label: 'Faixa usual (<120×80)',
      badgeClass: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
    };
  }
  if (systolic < 130 && diastolic < 80) {
    return {
      label: 'Limítrofe (120–129)',
      badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
    };
  }
  return {
    label: 'Acima de 130×80',
    badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200',
  };
}

export function getHrReference(bpm: number): { label: string; badgeClass: string } {
  if (bpm < 60) {
    return {
      label: 'Abaixo de 60 bpm',
      badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-200',
    };
  }
  if (bpm <= 100) {
    return {
      label: '60–100 bpm (repouso)',
      badgeClass: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
    };
  }
  return {
    label: 'Acima de 100 bpm',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
  };
}