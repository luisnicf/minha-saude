import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';
import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';

export type FlowIntensity = 'leve' | 'moderado' | 'intenso' | 'muito_intenso';
export type CrampsLevel = 'nenhuma' | 'leve' | 'moderada' | 'intensa';

export interface MenstrualCycleRecord {
  id: string;
  profile_id: string;
  start_date: string;
  end_date?: string | null;
  flow_intensity?: FlowIntensity | null;
  cramps_level?: CrampsLevel | null;
  physical_symptoms: string[];
  emotional_symptoms: string[];
  mood_changes?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

interface MenstrualCycleRow {
  id: string;
  profile_id: string;
  start_date: string;
  end_date?: string | null;
  flow_intensity?: FlowIntensity | null;
  cramps_level?: CrampsLevel | null;
  physical_symptoms?: string | null;
  emotional_symptoms?: string | null;
  mood_changes?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface MenstrualCycleEstimates {
  averageCycleLength: number | null;
  averageFlowDays: number | null;
  minCycleLength: number | null;
  maxCycleLength: number | null;
  cycleVariationDays: number | null;
  nextPeriodEstimate: string | null;
  ovulationEstimate: string | null;
  fertileWindowStart: string | null;
  fertileWindowEnd: string | null;
  cycleIntervals: { startDate: string; lengthDays: number }[];
}

export const FLOW_INTENSITY_LABELS: Record<FlowIntensity, string> = {
  leve: 'Leve',
  moderado: 'Moderado',
  intenso: 'Intenso',
  muito_intenso: 'Muito intenso',
};

export const CRAMPS_LEVEL_LABELS: Record<CrampsLevel, string> = {
  nenhuma: 'Sem cólicas',
  leve: 'Leves',
  moderada: 'Moderadas',
  intensa: 'Intensas',
};

export const PHYSICAL_SYMPTOM_OPTIONS = [
  'Dor de cabeça',
  'Inchaço',
  'Sensibilidade nos seios',
  'Dor lombar',
  'Fadiga',
  'Náusea',
  'Acne',
  'Alteração intestinal',
] as const;

export const EMOTIONAL_SYMPTOM_OPTIONS = [
  'Sensibilidade emocional',
  'Irritabilidade',
  'Ansiedade',
  'Tristeza',
  'Cansaço mental',
  'Dificuldade de concentração',
  'Tranquilidade',
  'Disposição',
] as const;

function parseStringArray(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((v): v is string => typeof v === 'string')
      : [];
  } catch {
    return [];
  }
}

function mapRow(row: MenstrualCycleRow): MenstrualCycleRecord {
  return {
    ...row,
    physical_symptoms: parseStringArray(row.physical_symptoms),
    emotional_symptoms: parseStringArray(row.emotional_symptoms),
  };
}

function cleanText(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Calcula estimativas informativas de ciclo menstrual a partir dos registros reais.
 * Nunca garante ovulação ou fertilidade e não substitui avaliação médica.
 */
export function computeMenstrualEstimates(
  cycles: MenstrualCycleRecord[]
): MenstrualCycleEstimates {
  const validChronological = [...cycles]
    .filter((c) => !c.deleted_at && isValid(parseISO(c.start_date)))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));

  if (validChronological.length === 0) {
    return {
      averageCycleLength: null,
      averageFlowDays: null,
      minCycleLength: null,
      maxCycleLength: null,
      cycleVariationDays: null,
      nextPeriodEstimate: null,
      ovulationEstimate: null,
      fertileWindowStart: null,
      fertileWindowEnd: null,
      cycleIntervals: [],
    };
  }

  const flowDurations: number[] = [];
  for (const c of validChronological) {
    if (c.end_date && isValid(parseISO(c.end_date))) {
      const days =
        differenceInCalendarDays(parseISO(c.end_date), parseISO(c.start_date)) +
        1;
      if (days >= 1 && days <= 20) {
        flowDurations.push(days);
      }
    }
  }

  const averageFlowDays =
    flowDurations.length > 0
      ? Math.round(
          flowDurations.reduce((acc, d) => acc + d, 0) / flowDurations.length
        )
      : null;

  const cycleIntervals: { startDate: string; lengthDays: number }[] = [];
  for (let i = 1; i < validChronological.length; i += 1) {
    const prev = validChronological[i - 1];
    const curr = validChronological[i];
    const diff = differenceInCalendarDays(
      parseISO(curr.start_date),
      parseISO(prev.start_date)
    );
    // Ignora intervalos extremos (> 90 dias ou < 15 dias) para não distorcer a média
    if (diff >= 15 && diff <= 90) {
      cycleIntervals.push({ startDate: prev.start_date, lengthDays: diff });
    }
  }

  const lengths = cycleIntervals.map((item) => item.lengthDays);
  const averageCycleLength =
    lengths.length > 0
      ? Math.round(lengths.reduce((acc, d) => acc + d, 0) / lengths.length)
      : 28; // referência padrão informativa quando há apenas 1 ciclo registrado

  const minCycleLength = lengths.length > 0 ? Math.min(...lengths) : null;
  const maxCycleLength = lengths.length > 0 ? Math.max(...lengths) : null;
  const cycleVariationDays =
    minCycleLength !== null && maxCycleLength !== null
      ? maxCycleLength - minCycleLength
      : null;

  const lastStart = parseISO(
    validChronological[validChronological.length - 1].start_date
  );
  const nextPeriodDate = addDays(lastStart, averageCycleLength);
  const ovulationDate = addDays(nextPeriodDate, -14);
  const fertileStart = addDays(ovulationDate, -5);
  const fertileEnd = addDays(ovulationDate, 1);

  return {
    averageCycleLength: lengths.length > 0 ? averageCycleLength : null,
    averageFlowDays,
    minCycleLength,
    maxCycleLength,
    cycleVariationDays,
    nextPeriodEstimate: format(nextPeriodDate, 'yyyy-MM-dd'),
    ovulationEstimate: format(ovulationDate, 'yyyy-MM-dd'),
    fertileWindowStart: format(fertileStart, 'yyyy-MM-dd'),
    fertileWindowEnd: format(fertileEnd, 'yyyy-MM-dd'),
    cycleIntervals,
  };
}

export const menstrualRepository = {
  async listCycles(profileId?: string): Promise<MenstrualCycleRecord[]> {
    const activeProfileId =
      profileId || (await profilesRepository.getActiveProfileId());
    const rows = await db.query<MenstrualCycleRow>(
      `SELECT * FROM menstrual_cycles
       WHERE profile_id = ? AND deleted_at IS NULL
       ORDER BY start_date DESC, created_at DESC;`,
      [activeProfileId]
    );
    return rows.map(mapRow);
  },

  async createCycle(data: {
    profile_id?: string;
    start_date: string;
    end_date?: string | null;
    flow_intensity?: FlowIntensity | null;
    cramps_level?: CrampsLevel | null;
    physical_symptoms?: string[];
    emotional_symptoms?: string[];
    mood_changes?: string | null;
    notes?: string | null;
  }): Promise<MenstrualCycleRecord> {
    const startDate = data.start_date.trim();
    if (!startDate || !isValid(parseISO(startDate))) {
      throw new Error('Informe uma data de início válida.');
    }
    const endDate = cleanText(data.end_date);
    if (endDate && (!isValid(parseISO(endDate)) || endDate < startDate)) {
      throw new Error(
        'A data de término deve ser igual ou posterior à data de início.'
      );
    }

    const activeProfileId =
      data.profile_id || (await profilesRepository.getActiveProfileId());
    const id = generateId();
    const now = nowIso();

    await db.run(
      `INSERT INTO menstrual_cycles (
        id, profile_id, start_date, end_date, flow_intensity, cramps_level,
        physical_symptoms, emotional_symptoms, mood_changes, notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        startDate,
        endDate,
        data.flow_intensity ?? null,
        data.cramps_level ?? null,
        JSON.stringify(data.physical_symptoms ?? []),
        JSON.stringify(data.emotional_symptoms ?? []),
        cleanText(data.mood_changes),
        cleanText(data.notes),
        now,
        now,
      ]
    );

    const list = await this.listCycles(activeProfileId);
    const created = list.find((c) => c.id === id);
    if (!created) throw new Error('Falha ao localizar o ciclo registrado.');
    return created;
  },

  async updateCycle(
    id: string,
    data: {
      profile_id?: string;
      start_date: string;
      end_date?: string | null;
      flow_intensity?: FlowIntensity | null;
      cramps_level?: CrampsLevel | null;
      physical_symptoms?: string[];
      emotional_symptoms?: string[];
      mood_changes?: string | null;
      notes?: string | null;
    }
  ): Promise<void> {
    const startDate = data.start_date.trim();
    if (!startDate || !isValid(parseISO(startDate))) {
      throw new Error('Informe uma data de início válida.');
    }
    const endDate = cleanText(data.end_date);
    if (endDate && (!isValid(parseISO(endDate)) || endDate < startDate)) {
      throw new Error(
        'A data de término deve ser igual ou posterior à data de início.'
      );
    }

    const activeProfileId =
      data.profile_id || (await profilesRepository.getActiveProfileId());
    const now = nowIso();

    await db.run(
      `UPDATE menstrual_cycles SET
        start_date = ?, end_date = ?, flow_intensity = ?, cramps_level = ?,
        physical_symptoms = ?, emotional_symptoms = ?, mood_changes = ?,
        notes = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        startDate,
        endDate,
        data.flow_intensity ?? null,
        data.cramps_level ?? null,
        JSON.stringify(data.physical_symptoms ?? []),
        JSON.stringify(data.emotional_symptoms ?? []),
        cleanText(data.mood_changes),
        cleanText(data.notes),
        now,
        id,
        activeProfileId,
      ]
    );
  },

  async deleteCycle(id: string, profileId?: string): Promise<void> {
    const activeProfileId =
      profileId || (await profilesRepository.getActiveProfileId());
    const now = nowIso();
    await db.run(
      `UPDATE menstrual_cycles SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [now, now, id, activeProfileId]
    );
  },
};
