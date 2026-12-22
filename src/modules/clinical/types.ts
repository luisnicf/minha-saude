import type { AppointmentWithDetails, Doctor, Location } from '../appointments/types';
import type { ExamAttachment, ExamWithDetails } from '../exams/types';
import type { JournalEntry } from '../journal/types';
import type { Medication } from '../medications/types';
import type {
  BloodPressureEntry,
  HeartRateEntry,
  WeightEntry,
} from '../physical/types';
import type { HealthPlanRecord, VaccineRecord } from './documentsRepository';
import type { MenstrualCycleRecord } from '../specialized/menstrualRepository';
import type { SpecializedRecord } from '../specialized/specializedRepository';

export type BiologicalSex =
  | 'feminino'
  | 'masculino'
  | 'intersexo'
  | 'nao_informado';

export type BloodType =
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'O+'
  | 'O-'
  | 'desconhecido';

export interface ClinicalProfile {
  profile_id: string;
  full_name?: string | null;
  social_name?: string | null;
  birth_date?: string | null;
  biological_sex?: BiologicalSex | null;
  blood_type?: BloodType | null;
  height_cm?: number | null;
  occupation?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  emergency_contact_relation?: string | null;
  general_notes?: string | null;
  created_at: string;
  updated_at: string;
}

export type ConditionStatus =
  | 'ativa'
  | 'controlada'
  | 'resolvida'
  | 'em_investigacao';

export type ConditionSeverity = 'leve' | 'moderada' | 'grave';

export interface ClinicalCondition {
  id: string;
  profile_id: string;
  name: string;
  category?: string | null;
  diagnosed_at?: string | null;
  doctor_id?: string | null;
  doctor_name?: string | null;
  status: ConditionStatus;
  severity?: ConditionSeverity | null;
  cid_code?: string | null;
  cid_description?: string | null;
  description?: string | null;
  notes?: string | null;
  archived_at?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  attachments: ExamAttachment[];
}

export interface ClinicalConditionHistoryEntry {
  id: string;
  profile_id: string;
  condition_id: string;
  change_summary: string;
  previous_status?: string | null;
  new_status?: string | null;
  recorded_at: string;
}

export type MedicalHistoryEventType =
  | 'internacao'
  | 'cirurgia'
  | 'procedimento'
  | 'emergencia'
  | 'infeccao'
  | 'acidente'
  | 'transfusao'
  | 'outro';

export interface MedicalHistoryEvent {
  id: string;
  profile_id: string;
  event_type: MedicalHistoryEventType;
  title: string;
  start_date?: string | null;
  end_date?: string | null;
  location_id?: string | null;
  location_name?: string | null;
  facility_name?: string | null;
  doctor_id?: string | null;
  doctor_name?: string | null;
  doctor_name_free?: string | null;
  description?: string | null;
  outcome?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  attachments: ExamAttachment[];
}

export type AllergyCategory =
  | 'medicamentosa'
  | 'alimentar'
  | 'ambiental'
  | 'reacao_adversa'
  | 'intolerancia'
  | 'outra';

export type AllergySeverity = 'leve' | 'moderada' | 'grave';

export type AllergyStatus = 'ativa' | 'suspeita' | 'resolvida';

export interface ClinicalAllergy {
  id: string;
  profile_id: string;
  substance: string;
  category: AllergyCategory;
  reaction_type?: string | null;
  symptoms?: string | null;
  severity: AllergySeverity;
  identified_at?: string | null;
  status: AllergyStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export type RelativeStatus = 'vivo' | 'falecido' | 'desconhecido';

export interface FamilyHistoryEntry {
  id: string;
  profile_id: string;
  relationship: string;
  condition_name: string;
  onset_age?: number | null;
  relative_status?: RelativeStatus | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export type ClinicalNoteCategory =
  | 'geral'
  | 'evolucao'
  | 'pre_consulta'
  | 'pos_consulta'
  | 'orientacao'
  | 'sintoma_clinico'
  | 'outro';

export interface ClinicalNote {
  id: string;
  profile_id: string;
  title: string;
  recorded_at: string;
  category: ClinicalNoteCategory;
  content: string;
  doctor_id?: string | null;
  doctor_name?: string | null;
  appointment_id?: string | null;
  appointment_title?: string | null;
  exam_id?: string | null;
  exam_name?: string | null;
  journal_entry_id?: string | null;
  journal_entry_title?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  attachments: ExamAttachment[];
}

export type ClinicalSectionKey =
  | 'resumo'
  | 'identificacao'
  | 'diagnosticos'
  | 'historico'
  | 'alergias'
  | 'familiar'
  | 'medicamentos'
  | 'profissionais'
  | 'observacoes'
  | 'vacinas'
  | 'plano-saude';

export interface ClinicalRecordBundle {
  profileId: string;
  profileName: string;
  relationshipLabel?: string | null;
  identification: ClinicalProfile | null;
  latestWeight: WeightEntry | null;
  latestBloodPressure?: BloodPressureEntry | null;
  latestHeartRate?: HeartRateEntry | null;
  conditions: ClinicalCondition[];
  medicalHistory: MedicalHistoryEvent[];
  allergies: ClinicalAllergy[];
  familyHistory: FamilyHistoryEntry[];
  medications: Medication[];
  doctors: Doctor[];
  locations: Location[];
  appointments: AppointmentWithDetails[];
  exams: ExamWithDetails[];
  journalEntries: JournalEntry[];
  clinicalNotes: ClinicalNote[];
  vaccines?: VaccineRecord[];
  healthPlans?: HealthPlanRecord[];
  menstrualCycles?: MenstrualCycleRecord[];
  specializedRecords?: SpecializedRecord[];
  enabledModuleKeys?: string[];
  lastUpdatedAt: string | null;
}

export const BIOLOGICAL_SEX_LABELS: Record<BiologicalSex, string> = {
  feminino: 'Feminino',
  masculino: 'Masculino',
  intersexo: 'Intersexo',
  nao_informado: 'Prefiro não informar',
};

export const BLOOD_TYPES: { value: BloodType; label: string }[] = [
  { value: 'A+', label: 'A+' },
  { value: 'A-', label: 'A-' },
  { value: 'B+', label: 'B+' },
  { value: 'B-', label: 'B-' },
  { value: 'AB+', label: 'AB+' },
  { value: 'AB-', label: 'AB-' },
  { value: 'O+', label: 'O+' },
  { value: 'O-', label: 'O-' },
  { value: 'desconhecido', label: 'Não sei informar' },
];

export const CONDITION_CATEGORIES = [
  'Cardiovascular',
  'Endócrino e Metabólico',
  'Respiratório',
  'Neurológico',
  'Saúde Mental',
  'Musculoesquelético',
  'Gastrointestinal',
  'Dermatológico',
  'Imunológico / Reumatológico',
  'Renal / Urológico',
  'Ginecológico / Obstétrico',
  'Oftalmológico / Otorrino',
  'Oncológico',
  'Outro',
] as const;

export const CONDITION_STATUS_META: Record<
  ConditionStatus,
  { label: string; badgeClass: string }
> = {
  ativa: {
    label: 'Ativa',
    badgeClass: 'bg-tint-coral text-coral',
  },
  controlada: {
    label: 'Controlada',
    badgeClass: 'bg-tint-sage text-primary',
  },
  em_investigacao: {
    label: 'Em investigação',
    badgeClass: 'bg-tint-lavender text-secondary',
  },
  resolvida: {
    label: 'Resolvida',
    badgeClass: 'bg-surface-container-high text-on-surface-variant',
  },
};

export const CONDITION_SEVERITY_LABELS: Record<ConditionSeverity, string> = {
  leve: 'Leve',
  moderada: 'Moderada',
  grave: 'Grave',
};

export const MEDICAL_HISTORY_TYPE_LABELS: Record<
  MedicalHistoryEventType,
  string
> = {
  internacao: 'Internação',
  cirurgia: 'Cirurgia',
  procedimento: 'Procedimento',
  emergencia: 'Atendimento de emergência',
  infeccao: 'Infecção importante',
  acidente: 'Acidente / Trauma',
  transfusao: 'Transfusão',
  outro: 'Outra ocorrência',
};

export const ALLERGY_CATEGORY_META: Record<
  AllergyCategory,
  { label: string; shortLabel: string; description: string }
> = {
  medicamentosa: {
    label: 'Alergia medicamentosa',
    shortLabel: 'Medicamentosa',
    description: 'Reação imunológica a medicamento ou princípio ativo.',
  },
  alimentar: {
    label: 'Alergia alimentar',
    shortLabel: 'Alimentar',
    description: 'Reação alérgica desencadeada por alimento.',
  },
  ambiental: {
    label: 'Alergia ambiental',
    shortLabel: 'Ambiental',
    description: 'Poeira, pólen, látex, picadas de insetos ou agentes externos.',
  },
  reacao_adversa: {
    label: 'Reação adversa a medicamento',
    shortLabel: 'Reação adversa',
    description: 'Efeito colateral relevante (não necessariamente alergia).',
  },
  intolerancia: {
    label: 'Intolerância / Sensibilidade',
    shortLabel: 'Intolerância',
    description: 'Intolerância alimentar ou sensibilidade não alérgica.',
  },
  outra: {
    label: 'Outra sensibilidade',
    shortLabel: 'Outra',
    description: 'Outras sensibilidades relevantes ao cuidado clínico.',
  },
};

export const ALLERGY_SEVERITY_META: Record<
  AllergySeverity,
  { label: string; badgeClass: string }
> = {
  leve: {
    label: 'Leve',
    badgeClass: 'bg-surface-container-high text-on-surface-variant',
  },
  moderada: {
    label: 'Moderada',
    badgeClass: 'bg-tint-lavender text-secondary',
  },
  grave: {
    label: 'Grave',
    badgeClass: 'bg-coral text-coral-foreground',
  },
};

export const ALLERGY_STATUS_LABELS: Record<AllergyStatus, string> = {
  ativa: 'Ativa',
  suspeita: 'Suspeita / Em avaliação',
  resolvida: 'Resolvida',
};

export const FAMILY_RELATIONSHIPS = [
  'Mãe',
  'Pai',
  'Irmã',
  'Irmão',
  'Avó materna',
  'Avô materno',
  'Avó paterna',
  'Avô paterno',
  'Filha',
  'Filho',
  'Tia',
  'Tio',
  'Outro familiar',
] as const;

export const RELATIVE_STATUS_LABELS: Record<RelativeStatus, string> = {
  vivo: 'Vivo(a)',
  falecido: 'Falecido(a)',
  desconhecido: 'Não informado',
};

export const CLINICAL_NOTE_CATEGORY_LABELS: Record<
  ClinicalNoteCategory,
  string
> = {
  geral: 'Observação geral',
  evolucao: 'Evolução clínica',
  pre_consulta: 'Preparo / Dúvidas para consulta',
  pos_consulta: 'Resumo pós-consulta',
  orientacao: 'Orientação profissional',
  sintoma_clinico: 'Sintoma relevante',
  outro: 'Outro',
};

export function calculateAgeYears(
  birthDateIso?: string | null,
  referenceDate: Date = new Date()
): number | null {
  if (!birthDateIso) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDateIso.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const birth = new Date(year, month, day);
  if (
    Number.isNaN(birth.getTime()) ||
    birth.getFullYear() !== year ||
    birth.getMonth() !== month ||
    birth.getDate() !== day ||
    birth > referenceDate
  ) {
    return null;
  }

  let age = referenceDate.getFullYear() - year;
  const monthDiff = referenceDate.getMonth() - month;
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getDate() < day)
  ) {
    age -= 1;
  }
  return age >= 0 && age <= 130 ? age : null;
}

export function calculateBmi(
  weightKg?: number | null,
  heightCm?: number | null
): string | null {
  if (!weightKg || !heightCm || weightKg <= 0 || heightCm <= 0) return null;
  const heightM = heightCm / 100;
  const bmi = weightKg / (heightM * heightM);
  if (!Number.isFinite(bmi) || bmi <= 0 || bmi > 100) return null;
  return bmi.toFixed(1).replace('.', ',');
}
