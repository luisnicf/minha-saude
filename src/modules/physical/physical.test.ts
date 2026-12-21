import { describe, expect, it } from 'vitest';
import { getBpReference, getHrReference } from './types';

describe('physical health references', () => {
  it('classifica corretamente faixas de pressão arterial (SBC/ESC-ESH)', () => {
    // Valores baixos
    expect(getBpReference(85, 55).label).toContain('Abaixo de 90×60');
    expect(getBpReference(105, 55).label).toContain('Abaixo de 90×60');

    // Faixa usual (<120×80)
    expect(getBpReference(115, 75).label).toContain('Faixa usual');
    expect(getBpReference(119, 79).label).toContain('Faixa usual');

    // Normal (120–129 × 80–84) — nunca classificar 120/80 ou 125/82 como elevada/acima de 130×80
    expect(getBpReference(120, 80).label).toContain('Normal');
    expect(getBpReference(125, 82).label).toContain('Normal');
    expect(getBpReference(125, 78).label).toContain('Normal');
    expect(getBpReference(118, 82).label).toContain('Normal');

    // Limítrofe (130–139 × 85–89), inclusive quando apenas um componente está nessa faixa
    expect(getBpReference(130, 80).label).toContain('Limítrofe');
    expect(getBpReference(135, 85).label).toContain('Limítrofe');
    expect(getBpReference(118, 88).label).toContain('Limítrofe');

    // Elevada (≥140×90), inclusive quando apenas um componente está elevado
    expect(getBpReference(140, 80).label).toContain('Elevada');
    expect(getBpReference(125, 92).label).toContain('Elevada');
    expect(getBpReference(140, 90).label).toContain('Elevada');
    expect(getBpReference(160, 100).label).toContain('Elevada');
  });

  it('classifica corretamente faixas de frequência cardíaca', () => {
    expect(getHrReference(52).label).toContain('Abaixo de 60');
    expect(getHrReference(72).label).toContain('60–100');
    expect(getHrReference(112).label).toContain('Acima de 100');
  });
});
