import { describe, expect, it } from 'vitest';
import {
  getSuggestedSchedulesForFrequency,
  isSosFrequency,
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
});
