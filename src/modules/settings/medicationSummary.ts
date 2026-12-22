import { getLocalTodayIsoDate, isMedicationCurrentlyInUse } from '../clinical/helpers';
import type { Medication } from '../medications/types';

export function filterCurrentMedications<
  T extends Pick<Medication, 'is_active' | 'end_date' | 'deleted_at'>,
>(medications: T[], today = getLocalTodayIsoDate()): T[] {
  return medications.filter((medication) =>
    isMedicationCurrentlyInUse(medication, today)
  );
}
