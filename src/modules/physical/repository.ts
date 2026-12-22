import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import { assertRecordOwnedByProfile } from '../../shared/utils/profileScope';
import type {
  BloodPressureEntry,
  HeartRateEntry,
  OtherMeasurements,
  WeightEntry,
} from './types';

type RawWeightRow = Omit<WeightEntry, 'measurementsParsed'>;

function parseMeasurements(raw?: string | null): OtherMeasurements {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function mapWeight(row: RawWeightRow): WeightEntry {
  return {
    ...row,
    weight_kg: Number(row.weight_kg),
    waist_cm:
      row.waist_cm !== null && row.waist_cm !== undefined
        ? Number(row.waist_cm)
        : null,
    measurementsParsed: parseMeasurements(row.other_measurements),
  };
}

function mapBp(row: BloodPressureEntry): BloodPressureEntry {
  return {
    ...row,
    systolic: Number(row.systolic),
    diastolic: Number(row.diastolic),
  };
}

function mapHr(row: HeartRateEntry): HeartRateEntry {
  return {
    ...row,
    bpm: Number(row.bpm),
  };
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const physicalRepository = {
  // --- PESO E MEDIDAS ---
  async listWeights(profileId?: string): Promise<WeightEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawWeightRow>(
      'SELECT * FROM weight_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY recorded_at DESC;',
      [activeProfileId]
    );
    return rows.map(mapWeight);
  },

  async getWeightById(id: string, profileId?: string): Promise<WeightEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawWeightRow>(
      'SELECT * FROM weight_entries WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [id, activeProfileId]
    );
    return rows[0] ? mapWeight(rows[0]) : null;
  },

  async createWeight(data: {
    weight_kg: number;
    waist_cm?: number | null;
    other_measurements?: OtherMeasurements;
    recorded_at: string;
    notes?: string;
    profile_id?: string;
  }): Promise<WeightEntry> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);
    const extra = data.other_measurements ?? {};
    const hasExtra =
      extra.hip_cm !== undefined ||
      extra.chest_cm !== undefined ||
      extra.arm_cm !== undefined;
    const extraJson = hasExtra ? JSON.stringify(extra) : null;

    await db.run(
      `INSERT INTO weight_entries (
        id, profile_id, weight_kg, waist_cm, other_measurements, recorded_at, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.weight_kg,
        data.waist_cm ?? null,
        extraJson,
        data.recorded_at,
        data.notes?.trim() || null,
        now,
        now,
      ]
    );

    return {
      id,
      weight_kg: data.weight_kg,
      waist_cm: data.waist_cm ?? null,
      other_measurements: extraJson,
      measurementsParsed: extra,
      recorded_at: data.recorded_at,
      notes: data.notes?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async updateWeight(
    id: string,
    data: {
      weight_kg: number;
      waist_cm?: number | null;
      other_measurements?: OtherMeasurements;
      recorded_at: string;
      notes?: string;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('weight_entries', id, activeProfileId);
    const extra = data.other_measurements ?? {};
    const hasExtra =
      extra.hip_cm !== undefined ||
      extra.chest_cm !== undefined ||
      extra.arm_cm !== undefined;
    const extraJson = hasExtra ? JSON.stringify(extra) : null;

    await db.run(
      `UPDATE weight_entries SET
        weight_kg = ?,
        waist_cm = ?,
        other_measurements = ?,
        recorded_at = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.weight_kg,
        data.waist_cm ?? null,
        extraJson,
        data.recorded_at,
        data.notes?.trim() || null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async deleteWeight(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('weight_entries', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE weight_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },

  // --- PRESSÃO ARTERIAL ---
  async listBloodPressures(profileId?: string): Promise<BloodPressureEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<BloodPressureEntry>(
      'SELECT * FROM blood_pressure_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY recorded_at DESC;',
      [activeProfileId]
    );
    return rows.map(mapBp);
  },

  async getBloodPressureById(id: string, profileId?: string): Promise<BloodPressureEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<BloodPressureEntry>(
      'SELECT * FROM blood_pressure_entries WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [id, activeProfileId]
    );
    return rows[0] ? mapBp(rows[0]) : null;
  },

  async createBloodPressure(data: {
    systolic: number;
    diastolic: number;
    recorded_at: string;
    notes?: string;
    profile_id?: string;
  }): Promise<BloodPressureEntry> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);

    await db.run(
      `INSERT INTO blood_pressure_entries (
        id, profile_id, systolic, diastolic, recorded_at, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.systolic,
        data.diastolic,
        data.recorded_at,
        data.notes?.trim() || null,
        now,
        now,
      ]
    );

    return {
      id,
      systolic: data.systolic,
      diastolic: data.diastolic,
      recorded_at: data.recorded_at,
      notes: data.notes?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async updateBloodPressure(
    id: string,
    data: {
      systolic: number;
      diastolic: number;
      recorded_at: string;
      notes?: string;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('blood_pressure_entries', id, activeProfileId);
    await db.run(
      `UPDATE blood_pressure_entries SET
        systolic = ?,
        diastolic = ?,
        recorded_at = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.systolic,
        data.diastolic,
        data.recorded_at,
        data.notes?.trim() || null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async deleteBloodPressure(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('blood_pressure_entries', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE blood_pressure_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },

  // --- FREQUÊNCIA CARDÍACA ---
  async listHeartRates(profileId?: string): Promise<HeartRateEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<HeartRateEntry>(
      'SELECT * FROM heart_rate_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY recorded_at DESC;',
      [activeProfileId]
    );
    return rows.map(mapHr);
  },

  async getHeartRateById(id: string, profileId?: string): Promise<HeartRateEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<HeartRateEntry>(
      'SELECT * FROM heart_rate_entries WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [id, activeProfileId]
    );
    return rows[0] ? mapHr(rows[0]) : null;
  },

  async createHeartRate(data: {
    bpm: number;
    recorded_at: string;
    notes?: string;
    profile_id?: string;
  }): Promise<HeartRateEntry> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);

    await db.run(
      `INSERT INTO heart_rate_entries (
        id, profile_id, bpm, recorded_at, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.bpm,
        data.recorded_at,
        data.notes?.trim() || null,
        now,
        now,
      ]
    );

    return {
      id,
      bpm: data.bpm,
      recorded_at: data.recorded_at,
      notes: data.notes?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async updateHeartRate(
    id: string,
    data: {
      bpm: number;
      recorded_at: string;
      notes?: string;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('heart_rate_entries', id, activeProfileId);
    await db.run(
      `UPDATE heart_rate_entries SET
        bpm = ?,
        recorded_at = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [data.bpm, data.recorded_at, data.notes?.trim() || null, nowIso(), id, activeProfileId]
    );
  },

  async deleteHeartRate(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('heart_rate_entries', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE heart_rate_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },
};