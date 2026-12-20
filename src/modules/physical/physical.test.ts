import { describe, expect, it } from 'vitest';
import { getBpReference, getHrReference } from './types';

describe('physical health references', () => {
  it('classifica corretamente faixas de pressão arterial', () => {
    expect(getBpReference(85, 55).label).toContain('Abaixo de 90×60');
    expect(getBpReference(115, 75).label).toContain('Faixa usual');
    expect(getBpReference(125, 78).label).toContain('Limítrofe');
    expect(getBpReference(140, 90).label).toContain('Acima de 130×80');
  });

  it('classifica corretamente faixas de frequência cardíaca', () => {
    expect(getHrReference(52).label).toContain('Abaixo de 60');
    expect(getHrReference(72).label).toContain('60–100');
    expect(getHrReference(112).label).toContain('Acima de 100');
  });
});
