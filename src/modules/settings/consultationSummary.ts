import type { AppointmentWithDetails } from '../appointments/types';

export function filterAppointmentsInSummaryPeriod(
  appointments: AppointmentWithDetails[],
  daysRange: number,
  now = Date.now()
): AppointmentWithDetails[] {
  const cutoff = now - daysRange * 24 * 60 * 60 * 1000;
  return appointments.filter((appointment) => {
    const timestamp = new Date(appointment.date_time).getTime();
    return timestamp >= cutoff && timestamp <= now;
  });
}
