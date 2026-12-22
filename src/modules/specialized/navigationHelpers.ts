import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import type {
  MenstrualCycleEstimates,
  MenstrualCycleRecord,
} from './menstrualRepository';

/**
 * Decide se o botão "Voltar" deve retornar pelo histórico de navegação ('back')
 * ou redirecionar para uma rota segura de fallback quando acessado diretamente via URL.
 */
export function resolveBackNavigationTarget(
  historyIdx?: number | null,
  fallback = '/perfil'
): 'back' | string {
  if (typeof historyIdx === 'number' && historyIdx > 0) {
    return 'back';
  }
  return fallback;
}

export interface MenstrualDaySummary {
  dateIso: string;
  recordedCycles: MenstrualCycleRecord[];
  estimateKind: 'next_period' | 'ovulation' | 'fertile_window' | null;
}

/**
 * Retorna os registros reais associados a uma data específica do calendário,
 * separando claramente registros confirmados de estimativas informativas.
 */
export function getMenstrualDaySummary(
  dateIso: string,
  cycles: MenstrualCycleRecord[],
  estimates: MenstrualCycleEstimates
): MenstrualDaySummary {
  const target = parseISO(dateIso);
  if (!isValid(target)) {
    return { dateIso, recordedCycles: [], estimateKind: null };
  }

  const recordedCycles = cycles.filter((c) => {
    if (c.deleted_at) return false;
    const startStr = c.start_date.slice(0, 10);
    if (!c.end_date) {
      return startStr === dateIso;
    }
    const endStr = c.end_date.slice(0, 10);
    return dateIso >= startStr && dateIso <= endStr;
  });

  let estimateKind: MenstrualDaySummary['estimateKind'] = null;
  if (recordedCycles.length === 0) {
    if (estimates.nextPeriodEstimate) {
      const predStart = parseISO(estimates.nextPeriodEstimate);
      if (isValid(predStart)) {
        const flowLen = estimates.averageFlowDays ?? 5;
        const predEnd = addDays(predStart, flowLen - 1);
        const predStartStr = format(predStart, 'yyyy-MM-dd');
        const predEndStr = format(predEnd, 'yyyy-MM-dd');
        if (dateIso >= predStartStr && dateIso <= predEndStr) {
          estimateKind = 'next_period';
        }
      }
    }

    if (!estimateKind && estimates.ovulationEstimate === dateIso) {
      estimateKind = 'ovulation';
    }

    if (
      !estimateKind &&
      estimates.fertileWindowStart &&
      estimates.fertileWindowEnd
    ) {
      const fs = parseISO(estimates.fertileWindowStart);
      const fe = parseISO(estimates.fertileWindowEnd);
      if (
        isValid(fs) &&
        isValid(fe) &&
        differenceInCalendarDays(fe, fs) >= 0 &&
        dateIso >= estimates.fertileWindowStart &&
        dateIso <= estimates.fertileWindowEnd
      ) {
        estimateKind = 'fertile_window';
      }
    }
  }

  return {
    dateIso,
    recordedCycles,
    estimateKind,
  };
}
