import type { AppointmentWithDetails } from '../appointments/types';
import type { VaccineRecord } from './documentsRepository';
import {
  classifyMedicationClinicalGroup,
  getLocalTodayIsoDate,
  isMedicationCurrentlyInUse,
  type MedicationClinicalGroup,
} from '../medications/types';
import type { ClinicalCondition } from './types';

export {
  classifyMedicationClinicalGroup,
  getLocalTodayIsoDate,
  isMedicationCurrentlyInUse,
  type MedicationClinicalGroup,
};

function parseTimestampSafe(iso?: string | null): number {
  if (!iso) return Number.NEGATIVE_INFINITY;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? Number.NEGATIVE_INFINITY : ms;
}

/**
 * Ordena consultas em ordem cronológica decrescente (mais recente primeiro).
 */
export function sortAppointmentsNewestFirst(
  appointments: AppointmentWithDetails[]
): AppointmentWithDetails[] {
  return [...appointments].sort(
    (a, b) => parseTimestampSafe(b.date_time) - parseTimestampSafe(a.date_time)
  );
}

/**
 * Retorna a consulta mais recente efetivamente realizada (status === 'realizada').
 * Nunca retorna consultas canceladas, não comparecidas ou futuras agendadas.
 */
export function getLastCompletedAppointment(
  appointments: AppointmentWithDetails[],
  nowMs: number = Date.now()
): AppointmentWithDetails | null {
  const completed = appointments.filter((a) => {
    if (a.deleted_at) return false;
    if (a.status !== 'realizada') return false;
    const ms = parseTimestampSafe(a.date_time);
    return Number.isFinite(ms) && ms <= nowMs;
  });

  if (completed.length === 0) return null;
  return sortAppointmentsNewestFirst(completed)[0] ?? null;
}

/**
 * Retorna a próxima consulta futura agendada (status === 'agendada' e date_time > nowMs).
 */
export function getNextScheduledAppointment(
  appointments: AppointmentWithDetails[],
  nowMs: number = Date.now()
): AppointmentWithDetails | null {
  const upcoming = appointments
    .filter((a) => {
      if (a.deleted_at) return false;
      if (a.status !== 'agendada') return false;
      const ms = parseTimestampSafe(a.date_time);
      return Number.isFinite(ms) && ms > nowMs;
    })
    .sort(
      (a, b) => parseTimestampSafe(a.date_time) - parseTimestampSafe(b.date_time)
    );

  return upcoming[0] ?? null;
}

/**
 * Condições clínicas não arquivadas e não resolvidas (ativas, controladas ou em investigação).
 */
export function getActiveClinicalConditions(
  conditions: ClinicalCondition[]
): ClinicalCondition[] {
  return conditions.filter(
    (c) => !c.deleted_at && !c.archived_at && c.status !== 'resolvida'
  );
}

/**
 * Condições clínicas marcadas como resolvidas (e não arquivadas).
 */
export function getResolvedClinicalConditions(
  conditions: ClinicalCondition[]
): ClinicalCondition[] {
  return conditions.filter(
    (c) => !c.deleted_at && !c.archived_at && c.status === 'resolvida'
  );
}

/**
 * Retorna a próxima dose de vacinação prevista (next_dose_date >= todayStr),
 * priorizando a data mais próxima e ignorando registros excluídos logicamente.
 */
export function getNextScheduledVaccineDose(
  vaccines: VaccineRecord[],
  todayStr: string = getLocalTodayIsoDate()
): VaccineRecord | null {
  const upcoming = vaccines
    .filter((v) => {
      if (v.deleted_at) return false;
      const nextDate = v.next_dose_date?.trim().slice(0, 10);
      return Boolean(nextDate && nextDate >= todayStr);
    })
    .sort((a, b) => {
      const da = a.next_dose_date!.trim().slice(0, 10);
      const db = b.next_dose_date!.trim().slice(0, 10);
      return da.localeCompare(db) || a.name.localeCompare(b.name);
    });

  return upcoming[0] ?? null;
}
