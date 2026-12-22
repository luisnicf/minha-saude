import { describe, expect, it } from 'vitest';
import { filterAppointmentsInSummaryPeriod } from './consultationSummary';

describe('Resumo de consultas', () => {
  it('exclui agendamentos futuros e mantém apenas consultas dentro do período', () => {
    const now = Date.parse('2026-12-22T12:00:00.000Z');
    const appointments = [
      { id: 'old', date_time: '2026-11-20T11:59:59.999Z' },
      { id: 'in-range', date_time: '2026-11-22T12:00:00.000Z' },
      { id: 'today', date_time: '2026-12-22T12:00:00.000Z' },
      { id: 'future', date_time: '2026-12-22T12:00:00.001Z' },
    ] as Parameters<typeof filterAppointmentsInSummaryPeriod>[0];

    expect(
      filterAppointmentsInSummaryPeriod(appointments, 30, now).map(
        (appointment) => appointment.id
      )
    ).toEqual(['in-range', 'today']);
  });
});
