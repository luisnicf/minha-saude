import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type {
  MenstrualCycleEstimates,
  MenstrualCycleRecord,
} from './menstrualRepository';
import {
  getMenstrualDaySummary,
  resolveBackNavigationTarget,
} from './navigationHelpers';

const ROOT = resolve(process.cwd());

function makeCycle(overrides: Partial<MenstrualCycleRecord> = {}): MenstrualCycleRecord {
  return {
    id: 'cycle-1',
    profile_id: 'profile-1',
    start_date: '2026-04-01',
    end_date: '2026-04-05',
    flow_intensity: 'moderado',
    cramps_level: 'leve',
    physical_symptoms: ['Dor de cabeça'],
    emotional_symptoms: ['Tranquilidade'],
    mood_changes: null,
    notes: 'Registro de teste',
    created_at: '2026-04-01T10:00:00.000Z',
    updated_at: '2026-04-01T10:00:00.000Z',
    deleted_at: null,
    ...overrides,
  };
}

const sampleEstimates: MenstrualCycleEstimates = {
  averageCycleLength: 28,
  averageFlowDays: 5,
  minCycleLength: 27,
  maxCycleLength: 29,
  cycleVariationDays: 2,
  nextPeriodEstimate: '2026-04-29',
  ovulationEstimate: '2026-04-15',
  fertileWindowStart: '2026-04-10',
  fertileWindowEnd: '2026-04-16',
  cycleIntervals: [{ startDate: '2026-04-01', lengthDays: 28 }],
};

describe('Fase 3.4 — Navegação de retorno dos módulos especializados', () => {
  it('retorna "back" quando existe histórico anterior válido na sessão', () => {
    expect(resolveBackNavigationTarget(1)).toBe('back');
    expect(resolveBackNavigationTarget(4)).toBe('back');
  });

  it('usa fallback "/perfil" quando acessado diretamente sem histórico anterior', () => {
    expect(resolveBackNavigationTarget(0)).toBe('/perfil');
    expect(resolveBackNavigationTarget(null)).toBe('/perfil');
    expect(resolveBackNavigationTarget(undefined)).toBe('/perfil');
  });

  it('permite configurar rota de fallback personalizada', () => {
    expect(resolveBackNavigationTarget(0, '/')).toBe('/');
  });
});

describe('Fase 3.4 — Resumo rápido do calendário da Saúde da Mulher', () => {
  it('retorna os registros reais para datas dentro do intervalo [start_date, end_date]', () => {
    const cycle = makeCycle();
    const summary = getMenstrualDaySummary('2026-04-03', [cycle], sampleEstimates);

    expect(summary.recordedCycles).toHaveLength(1);
    expect(summary.recordedCycles[0].id).toBe('cycle-1');
    expect(summary.estimateKind).toBeNull();
  });

  it('associa corretamente ciclos de dia único (sem end_date)', () => {
    const singleDay = makeCycle({ id: 'cycle-single', start_date: '2026-04-08', end_date: null });

    expect(getMenstrualDaySummary('2026-04-08', [singleDay], sampleEstimates).recordedCycles).toHaveLength(1);
    expect(getMenstrualDaySummary('2026-04-09', [singleDay], sampleEstimates).recordedCycles).toHaveLength(0);
  });

  it('ignora registros excluídos logicamente (soft delete)', () => {
    const deletedCycle = makeCycle({
      id: 'cycle-del',
      deleted_at: '2026-04-02T12:00:00.000Z',
    });

    const summary = getMenstrualDaySummary('2026-04-02', [deletedCycle], sampleEstimates);
    expect(summary.recordedCycles).toHaveLength(0);
  });

  it('separa claramente estimativas informativas (próxima menstruação, ovulação e janela fértil) de registros reais', () => {
    const cycles = [makeCycle()];

    const nextPeriod = getMenstrualDaySummary('2026-04-30', cycles, sampleEstimates);
    expect(nextPeriod.recordedCycles).toHaveLength(0);
    expect(nextPeriod.estimateKind).toBe('next_period');

    const ovulation = getMenstrualDaySummary('2026-04-15', cycles, sampleEstimates);
    expect(ovulation.recordedCycles).toHaveLength(0);
    expect(ovulation.estimateKind).toBe('ovulation');

    const fertile = getMenstrualDaySummary('2026-04-12', cycles, sampleEstimates);
    expect(fertile.recordedCycles).toHaveLength(0);
    expect(fertile.estimateKind).toBe('fertile_window');

    const emptyDay = getMenstrualDaySummary('2026-04-20', cycles, sampleEstimates);
    expect(emptyDay.recordedCycles).toHaveLength(0);
    expect(emptyDay.estimateKind).toBeNull();
  });

  it('lida com datas inválidas sem lançar exceção', () => {
    const summary = getMenstrualDaySummary('data-invalida', [makeCycle()], sampleEstimates);
    expect(summary.recordedCycles).toEqual([]);
    expect(summary.estimateKind).toBeNull();
  });
});

describe('Fase 3.4 — Responsividade funcional (320px, landscape, tablet e desktop)', () => {
  it('EvolucaoPage adapta filtros para telas estreitas (320-360px) sem grid-cols-5 fixa', () => {
    const source = readFileSync(
      resolve(ROOT, 'src/modules/evolution/EvolucaoPage.tsx'),
      'utf-8'
    );
    expect(source).toContain('grid-cols-3');
    expect(source).toContain('min-[420px]:grid-cols-5');
    expect(source).not.toMatch(/className="grid grid-cols-5\b/);
  });

  it('QuickActionSheet aplica limite de altura e rolagem interna para orientação horizontal (landscape)', () => {
    const source = readFileSync(
      resolve(ROOT, 'src/shared/components/QuickActionSheet.tsx'),
      'utf-8'
    );
    expect(source).toContain('overflow-y-auto');
    expect(source).toContain('overscroll-contain');
    expect(source).toContain('max-h-[calc(100dvh-');
  });

  it('VaccinationSection, HealthPlanSection e TimelinePage usam grades responsivas em tablet/desktop', () => {
    const vaccination = readFileSync(
      resolve(ROOT, 'src/modules/clinical/components/VaccinationSection.tsx'),
      'utf-8'
    );
    const healthPlan = readFileSync(
      resolve(ROOT, 'src/modules/clinical/components/HealthPlanSection.tsx'),
      'utf-8'
    );
    const timeline = readFileSync(
      resolve(ROOT, 'src/modules/timeline/TimelinePage.tsx'),
      'utf-8'
    );

    expect(vaccination).toContain('md:grid-cols-2');
    expect(healthPlan).toContain('md:grid-cols-2');
    expect(timeline).toContain('lg:grid-cols-2');
  });

  it('WomensHealthView e SpecializedModuleViews usam retorno inteligente pelo histórico e layout desktop', () => {
    const womens = readFileSync(
      resolve(ROOT, 'src/modules/specialized/WomensHealthView.tsx'),
      'utf-8'
    );
    const specialized = readFileSync(
      resolve(ROOT, 'src/modules/specialized/SpecializedModuleViews.tsx'),
      'utf-8'
    );

    expect(womens).toContain('resolveBackNavigationTarget');
    expect(womens).toContain('getMenstrualDaySummary');
    expect(womens).toContain('lg:grid-cols-12');
    expect(womens).toContain('md:grid-cols-2');
    expect(specialized).toContain('resolveBackNavigationTarget');
  });
});
