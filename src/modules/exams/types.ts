export type ExamStatus =
  | 'solicitado'
  | 'agendado'
  | 'realizado'
  | 'resultado_disponivel';

export function getNewExamDefaults(): {
  status: ExamStatus;
  requested_at: string;
  performed_at: string;
} {
  return {
    status: 'solicitado',
    requested_at: '',
    performed_at: '',
  };
}

export interface ExamAttachment {
  id: string;
  entity_type: string;
  entity_id: string;
  file_name: string;
  mime_type: string;
  file_path: string;
  file_size: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Exam {
  id: string;
  name: string;
  category?: string | null;
  requested_at?: string | null;
  performed_at?: string | null;
  location_id?: string | null;
  doctor_id?: string | null;
  appointment_id?: string | null;
  status: ExamStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface ExamWithDetails extends Exam {
  doctor_name?: string | null;
  location_name?: string | null;
  appointment_title?: string | null;
  attachments: ExamAttachment[];
}

export const EXAM_CATEGORIES = [
  'Laboratorial (Sangue / Urina)',
  'Imagem (Raio-X / Ultrassom / RM)',
  'Cardiológico',
  'Check-up / Rotina',
  'Oftalmológico',
  'Odontológico',
  'Outro',
];

export const EXAM_STATUS_META: Record<
  ExamStatus,
  { label: string; badgeClass: string }
> = {
  solicitado: {
    label: 'Solicitado',
    badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-200',
  },
  agendado: {
    label: 'Agendado',
    badgeClass: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-200',
  },
  realizado: {
    label: 'Realizado',
    badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200',
  },
  resultado_disponivel: {
    label: 'Resultado disponível',
    badgeClass: 'bg-sage-50 text-sage-600 dark:bg-sage-600/20 dark:text-sage-100',
  },
};