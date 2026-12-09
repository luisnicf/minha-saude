import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import type { SleepEntry } from './types';

function mapRow(row: SleepEntry): SleepEntry {
  return {
    ...row,
    duration_minutes: Number(row.duration_minutes),
    quality: Number(row.quality),
    awakenings_count: Number(row.awakenings_count),
  };
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const sleepRepository = {
  async listEntries(days?: number, profileId?: string): Promise<SleepEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    if (days && days > 0) {
      const cutoff = new Date(
        Date.now() - days * 24 * 60 * 60 * 1000
      ).toISOString();
      const rows = await db.query<SleepEntry>(
        `SELECT * FROM sleep_entries
         WHERE deleted_at IS NULL AND profile_id = ? AND sleep_end >= ?
         ORDER BY sleep_end DESC;`,
        [activeProfileId, cutoff]
      );
      return rows.map(mapRow);
    }

    const rows = await db.query<SleepEntry>(
      'SELECT * FROM sleep_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY sleep_end DESC;',
      [activeProfileId]
    );
    return rows.map(mapRow);
  },

  async getById(id: string): Promise<SleepEntry | null> {
    const rows = await db.query<SleepEntry>(
      'SELECT * FROM sleep_entries WHERE id = ? AND deleted_at IS NULL;',
      [id]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  },

  async getLatestEntry(profileId?: string): Promise<SleepEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<SleepEntry>(
      'SELECT * FROM sleep_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY sleep_end DESC LIMIT 1;',
      [activeProfileId]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  },

  async create(data: {
    sleep_start: string;
    sleep_end: string;
    duration_minutes: number;
    quality: number;
    awakenings_count: number;
    wake_feeling?: string;
    notes?: string;
    profile_id?: string;
  }): Promise<SleepEntry> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);

    await db.run(
      `INSERT INTO sleep_entries (
        id, profile_id, sleep_start, sleep_end, duration_minutes, quality,
        awakenings_count, wake_feeling, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.sleep_start,
        data.sleep_end,
        data.duration_minutes,
        data.quality,
        data.awakenings_count,
        data.wake_feeling?.trim() || null,
        data.notes?.trim() || null,
        now,
        now,
      ]
    );

    return {
      id,
      sleep_start: data.sleep_start,
      sleep_end: data.sleep_end,
      duration_minutes: data.duration_minutes,
      quality: data.quality,
      awakenings_count: data.awakenings_count,
      wake_feeling: data.wake_feeling?.trim() || null,
      notes: data.notes?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async update(
    id: string,
    data: {
      sleep_start: string;
      sleep_end: string;
      duration_minutes: number;
      quality: number;
      awakenings_count: number;
      wake_feeling?: string;
      notes?: string;
    }
  ): Promise<void> {
    await db.run(
      `UPDATE sleep_entries SET
        sleep_start = ?,
        sleep_end = ?,
        duration_minutes = ?,
        quality = ?,
        awakenings_count = ?,
        wake_feeling = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ?;`,
      [
        data.sleep_start,
        data.sleep_end,
        data.duration_minutes,
        data.quality,
        data.awakenings_count,
        data.wake_feeling?.trim() || null,
        data.notes?.trim() || null,
        nowIso(),
        id,
      ]
    );
  },

  async delete(id: string): Promise<void> {
    const now = nowIso();
    await db.run(
      'UPDATE sleep_entries SET deleted_at = ?, updated_at = ? WHERE id = ?;',
      [now, now, id]
    );
  },
};