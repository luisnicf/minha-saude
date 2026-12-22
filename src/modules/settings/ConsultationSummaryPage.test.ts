import { describe, expect, it } from 'vitest';
import { filterCurrentMedications } from './medicationSummary';

describe('Resumo para consulta — medicamentos em uso', () => {
  it('exclui vencidos, pausados e excluídos, preservando vigentes', () => {
    const medications = [
      { id: 'expired', is_active: true, end_date: '2026-12-21' },
      { id: 'paused', is_active: false, end_date: null },
      { id: 'current', is_active: true, end_date: null },
      { id: 'ending-today', is_active: true, end_date: '2026-12-22' },
      { id: 'deleted', is_active: true, end_date: null, deleted_at: '2026-12-20' },
    ];

    expect(
      filterCurrentMedications(medications, '2026-12-22').map((item) => item.id)
    ).toEqual(['current', 'ending-today']);
  });
});
