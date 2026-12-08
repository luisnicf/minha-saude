export type AppointmentStatus =
  | 'agendada'
  | 'realizada'
  | 'cancelada'
  | 'nao_compareceu';

export type LocationType = 'clinica' | 'hospital' | 'laboratorio' | 'consultorio';

export interface Doctor {
  id: string;
  name: string;
  specialty?: string | null;
  phone?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Location {
  id: string;
  name: string;
  type: LocationType;
  address?: string | null;
  phone?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Appointment {
  id: string;
  title: string;
  doctor_id?: string | null;
  location_id?: string | null;
  date_time: string;
  reason?: string | null;
  notes?: string | null;
  preparation?: string | null;
  status: AppointmentStatus;
  parent_appointment_id?: string | null;
  reminder_minutes?: number | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface AppointmentWithDetails extends Appointment {
  doctor_name?: string | null;
  doctor_specialty?: string | null;
  doctor_phone?: string | null;
  location_name?: string | null;
  location_address?: string | null;
  parent_title?: string | null;
}