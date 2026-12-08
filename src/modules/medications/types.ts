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
  medication_name?: string;
  medication_dosage?: string;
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
];