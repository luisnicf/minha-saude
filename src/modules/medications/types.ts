export type MedicationLogStatus = 'tomado' | 'adiado' | 'ignorado';

export interface Medication {
  id: string;
  name: string;
  presentation?: string | null;
  dosage: string;
  route?: string | null;
  frequency: string;
  schedules: string;
  schedulesList: string[];
  start_date: string;
  end_date?: string | null;
  doctor_id?: string | null;
  doctor_name?: string | null;
  is_active: boolean;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface MedicationLog {
  id: string;
  medication_id: string;
  medication_name?: string | null;
  medication_dosage?: string | null;
  medication_frequency?: string | null;
  medication_name_snapshot?: string | null;
  medication_dosage_snapshot?: string | null;
  medication_frequency_snapshot?: string | null;
  scheduled_for: string;
  taken_at?: string | null;
  status: MedicationLogStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface TodayDoseItem {
  slotKey: string;
  medication: Medication;
  time: string;
  scheduledForIso: string;
  log: MedicationLog | null;
}

export const MEDICATION_PRESENTATIONS = [
  'Comprimido',
  'Cápsula',
  'Gotas',
  'Solução / Xarope',
  'Pomada / Creme',
  'Spray',
  'Injetável',
  'Outro',
];

export const MEDICATION_ROUTES = [
  'Oral',
  'Sublingual',
  'Tópica',
  'Nasal',
  'Ocular',
  'Inalatória',
  'Injetável',
];

export const MEDICATION_FREQUENCIES = [
  'Diário (1x ao dia)',
  'A cada 12 horas (2x ao dia)',
  'A cada 8 horas (3x ao dia)',
  'A cada 6 horas (4x ao dia)',
  'Horários personalizados',
  'Se necessário (SOS)',
] as const;

export const SOS_FREQUENCY_LABEL = 'Se necessário (SOS)';

export function isSosFrequency(frequency?: string | null): boolean {
  if (!frequency) return false;
  const normalized = frequency.toLowerCase();
  return normalized.includes('sos') || normalized.includes('se necessário');
}

export interface MedicationInput {
  name: string;
  dosage: string;
  frequency: string;
  schedules: string[];
  start_date: string;
  end_date?: string | null;
}

function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

export function normalizeMedicationInput(data: MedicationInput): MedicationInput {
  const name = data.name.trim();
  const dosage = data.dosage.trim();
  const frequency = data.frequency.trim();
  const startDate = data.start_date.trim();
  const endDate = data.end_date?.trim() || null;
  if (!Array.isArray(data.schedules) && !isSosFrequency(frequency)) {
    throw new Error('Informe horários válidos no formato HH:MM.');
  }
  const schedules = isSosFrequency(frequency)
    ? []
    : [...new Set(data.schedules.map((time) => time.trim()).filter(Boolean))].sort();

  if (!name) {
    throw new Error('Informe o nome do medicamento.');
  }
  if (!dosage) {
    throw new Error('Informe a dose ou concentração.');
  }
  if (!frequency) {
    throw new Error('Informe a frequência do medicamento.');
  }
  if (!isValidIsoDate(startDate)) {
    throw new Error('Informe uma data de início válida.');
  }
  if (endDate && !isValidIsoDate(endDate)) {
    throw new Error('Informe uma data de término válida.');
  }
  if (endDate && endDate < startDate) {
    throw new Error('A data de término não pode ser anterior à data de início.');
  }
  if (!isSosFrequency(frequency) && schedules.length === 0) {
    throw new Error(
      'Adicione ao menos um horário programado ou selecione "Se necessário (SOS)".'
    );
  }
  if (
    !isSosFrequency(frequency) &&
    schedules.some((time) => !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))
  ) {
    throw new Error('Informe horários válidos no formato HH:MM.');
  }

  return {
    name,
    dosage,
    frequency,
    schedules,
    start_date: startDate,
    end_date: endDate,
  };
}

export function getLocalTodayIsoDate(referenceMs: number = Date.now()): string {
  const d = new Date(referenceMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export type MedicationClinicalGroup = 'em_uso' | 'suspenso' | 'encerrado';

/**
 * Classifica clinicamente um medicamento respeitando is_active e end_date.
 * - 'encerrado': possui data de término anterior à data de referência.
 * - 'suspenso': não encerrado por data, porém pausado/inativo (is_active === false).
 * - 'em_uso': ativo, não excluído e sem data de término passada.
 */
export function classifyMedicationClinicalGroup(
  med: Pick<Medication, 'is_active' | 'end_date' | 'deleted_at'>,
  referenceDateStr: string = getLocalTodayIsoDate()
): MedicationClinicalGroup {
  const endDate = med.end_date?.trim() || null;
  if (endDate && endDate < referenceDateStr) {
    return 'encerrado';
  }
  if (!med.is_active || Boolean(med.deleted_at)) {
    return 'suspenso';
  }
  return 'em_uso';
}

/**
 * Retorna true somente quando o medicamento está efetivamente em uso:
 * ativo, não excluído, não pausado/suspenso e sem data de término passada.
 */
export function isMedicationCurrentlyInUse(
  med: Pick<Medication, 'is_active' | 'end_date' | 'deleted_at'>,
  referenceDateStr: string = getLocalTodayIsoDate()
): boolean {
  return (
    !med.deleted_at &&
    classifyMedicationClinicalGroup(med, referenceDateStr) === 'em_uso'
  );
}

export function getSuggestedSchedulesForFrequency(
  frequency: string
): string[] | null {
  switch (frequency) {
    case 'Diário (1x ao dia)':
      return ['08:00'];
    case 'A cada 12 horas (2x ao dia)':
      return ['08:00', '20:00'];
    case 'A cada 8 horas (3x ao dia)':
      return ['07:00', '15:00', '23:00'];
    case 'A cada 6 horas (4x ao dia)':
      return ['06:00', '12:00', '18:00', '00:00'];
    case 'Se necessário (SOS)':
      return [];
    default:
      return null;
  }
}
