import { describe, expect, it } from 'vitest';
import {
  classifyMedicationClinicalGroup,
  getSuggestedSchedulesForFrequency,
  isSosFrequency,
  normalizeMedicationInput,
  SOS_FREQUENCY_LABEL,
} from './types';

describe('medications SOS & frequency helpers', () => {
  it('identifica corretamente frequências SOS', () => {
    expect(isSosFrequency(SOS_FREQUENCY_LABEL)).toBe(true);
    expect(isSosFrequency('Uso SOS')).toBe(true);
    expect(isSosFrequency('Se necessário')).toBe(true);
    expect(isSosFrequency('Diário (1x ao dia)')).toBe(false);
    expect(isSosFrequency('A cada 8 horas (3x ao dia)')).toBe(false);
    expect(isSosFrequency(null)).toBe(false);
  });

  it('sugere horários coerentes para frequências padrão e nenhum horário para SOS', () => {
    expect(getSuggestedSchedulesForFrequency('Diário (1x ao dia)')).toEqual([
      '08:00',
    ]);
    expect(
      getSuggestedSchedulesForFrequency('A cada 12 horas (2x ao dia)')
    ).toEqual(['08:00', '20:00']);
    expect(
      getSuggestedSchedulesForFrequency('A cada 8 horas (3x ao dia)')
    ).toEqual(['07:00', '15:00', '23:00']);
    expect(
      getSuggestedSchedulesForFrequency('A cada 6 horas (4x ao dia)')
    ).toEqual(['06:00', '12:00', '18:00', '00:00']);
    expect(getSuggestedSchedulesForFrequency(SOS_FREQUENCY_LABEL)).toEqual([]);
    expect(
      getSuggestedSchedulesForFrequency('Horários personalizados')
    ).toBeNull();
  });

  it('classifica medicamentos vencidos, pausados e vigentes sem sobreposição', () => {
    expect(
      classifyMedicationClinicalGroup(
        { is_active: true, end_date: '2026-12-21' },
        '2026-12-22'
      )
    ).toBe('encerrado');
    expect(
      classifyMedicationClinicalGroup(
        { is_active: false, end_date: null },
        '2026-12-22'
      )
    ).toBe('suspenso');
    expect(
      classifyMedicationClinicalGroup(
        { is_active: true, end_date: null },
        '2026-12-22'
      )
    ).toBe('em_uso');
  });

  it('valida e normaliza dados de medicamento diretamente no domínio', () => {
    expect(() =>
      normalizeMedicationInput({
        name: ' ',
        dosage: '1 comprimido',
        frequency: 'Diário',
        schedules: ['08:00'],
        start_date: '2026-12-22',
      })
    ).toThrow('Informe o nome do medicamento.');
    expect(() =>
      normalizeMedicationInput({
        name: 'Medicamento',
        dosage: '1 comprimido',
        frequency: 'Diário',
        schedules: ['25:00'],
        start_date: '2026-12-22',
      })
    ).toThrow('Informe horários válidos no formato HH:MM.');
    expect(
      normalizeMedicationInput({
        name: ' Medicamento ',
        dosage: ' 1 comprimido ',
        frequency: SOS_FREQUENCY_LABEL,
        schedules: [],
        start_date: '2026-12-22',
      })
    ).toMatchObject({
      name: 'Medicamento',
      dosage: '1 comprimido',
      schedules: [],
    });
  });
});
