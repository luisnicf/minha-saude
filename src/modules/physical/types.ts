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

/**
 * Classificação informativa de referência para pressão arterial em adultos,
 * baseada nas Diretrizes Brasileiras de Hipertensão Arterial (SBC 2020/2024) e ESC/ESH:
 * - Abaixo de 90×60: sistólica < 90 ou diastólica < 60 mmHg
 * - Faixa usual (<120×80): sistólica < 120 e diastólica < 80 mmHg
 * - Normal (120–129×80–84): sistólica 120–129 e/ou diastólica 80–84 mmHg
 * - Limítrofe (130–139×85–89): sistólica 130–139 ou diastólica 85–89 mmHg
 * - Elevada (≥140×90): sistólica ≥ 140 ou diastólica ≥ 90 mmHg
 *
 * Quando apenas um componente (sistólico ou diastólico) estiver em faixa superior,
 * prevalece a categoria de maior atenção. Uso estritamente informativo — uma medição
 * isolada não constitui diagnóstico médico.
 */
export function getBpReference(
  systolic: number,
  diastolic: number
): { label: string; badgeClass: string } {
  if (systolic >= 140 || diastolic >= 90) {
    return {
      label: 'Elevada (≥140×90)',
      badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-200',
    };
  }
  if (systolic >= 130 || diastolic >= 85) {
    return {
      label: 'Limítrofe (130–139×85–89)',
      badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
    };
  }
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
  return {
    label: 'Normal (120–129×80–84)',
    badgeClass: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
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