import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import { assertRecordOwnedByProfile } from '../../shared/utils/profileScope';
import type { MoodEntry, MoodLevel, ThoughtSpeed } from './types';

type RawMoodRow = Omit<MoodEntry, 'tagsList'>;

function parseTags(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapRow(row: RawMoodRow): MoodEntry {
  return {
    ...row,
    energy: Number(row.energy),
    anxiety: Number(row.anxiety),
    irritability: Number(row.irritability),
    impulsivity: Number(row.impulsivity),
    tagsList: parseTags(row.tags),
  };
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const moodRepository = {
  async listEntries(days?: number, profileId?: string): Promise<MoodEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    if (days && days > 0) {
      const cutoff = new Date(
        Date.now() - days * 24 * 60 * 60 * 1000
      ).toISOString();
      const rows = await db.query<RawMoodRow>(
        `SELECT * FROM mood_entries
         WHERE deleted_at IS NULL AND profile_id = ? AND recorded_at >= ?
         ORDER BY recorded_at DESC;`,
        [activeProfileId, cutoff]
      );
      return rows.map(mapRow);
    }

    const rows = await db.query<RawMoodRow>(
      'SELECT * FROM mood_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY recorded_at DESC;',
      [activeProfileId]
    );
    return rows.map(mapRow);
  },

  async getById(id: string, profileId?: string): Promise<MoodEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawMoodRow>(
      'SELECT * FROM mood_entries WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [id, activeProfileId]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  },

  async getLatestEntry(profileId?: string): Promise<MoodEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawMoodRow>(
      'SELECT * FROM mood_entries WHERE deleted_at IS NULL AND profile_id = ? ORDER BY recorded_at DESC LIMIT 1;',
      [activeProfileId]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  },

  async create(data: {
    recorded_at: string;
    mood: MoodLevel;
    energy: number;
    anxiety: number;
    irritability: number;
    thoughts: ThoughtSpeed;
    impulsivity: number;
    events?: string;
    notes?: string;
    tags: string[];
    profile_id?: string;
  }): Promise<MoodEntry> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);
    const tagsJson = data.tags.length > 0 ? JSON.stringify(data.tags) : null;

    await db.run(
      `INSERT INTO mood_entries (
        id, profile_id, recorded_at, mood, energy, anxiety, irritability,
        thoughts, impulsivity, events, notes, tags, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.recorded_at,
        data.mood,
        data.energy,
        data.anxiety,
        data.irritability,
        data.thoughts,
        data.impulsivity,
        data.events?.trim() || null,
        data.notes?.trim() || null,
        tagsJson,
        now,
        now,
      ]
    );

    return {
      id,
      recorded_at: data.recorded_at,
      mood: data.mood,
      energy: data.energy,
      anxiety: data.anxiety,
      irritability: data.irritability,
      thoughts: data.thoughts,
      impulsivity: data.impulsivity,
      events: data.events?.trim() || null,
      notes: data.notes?.trim() || null,
      tags: tagsJson,
      tagsList: data.tags,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async update(
    id: string,
    data: {
      recorded_at: string;
      mood: MoodLevel;
      energy: number;
      anxiety: number;
      irritability: number;
      thoughts: ThoughtSpeed;
      impulsivity: number;
      events?: string;
      notes?: string;
      tags: string[];
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('mood_entries', id, activeProfileId);
    const tagsJson = data.tags.length > 0 ? JSON.stringify(data.tags) : null;
    await db.run(
      `UPDATE mood_entries SET
        recorded_at = ?,
        mood = ?,
        energy = ?,
        anxiety = ?,
        irritability = ?,
        thoughts = ?,
        impulsivity = ?,
        events = ?,
        notes = ?,
        tags = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.recorded_at,
        data.mood,
        data.energy,
        data.anxiety,
        data.irritability,
        data.thoughts,
        data.impulsivity,
        data.events?.trim() || null,
        data.notes?.trim() || null,
        tagsJson,
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async delete(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('mood_entries', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE mood_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },
};