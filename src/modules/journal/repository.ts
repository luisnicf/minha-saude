import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { getMoodMeta, type MoodLevel } from '../mood/types';
import { profilesRepository } from '../profile/repository';
import {
  assertOptionalRecordOwnedByProfile,
  assertRecordOwnedByProfile,
} from '../../shared/utils/profileScope';
import type { JournalEntry } from './types';

interface RawJournalRow {
  id: string;
  title: string;
  content: string;
  recorded_at: string;
  tags?: string | null;
  mood_entry_id?: string | null;
  mood_value?: MoodLevel | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

function parseTags(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function mapRow(row: RawJournalRow): JournalEntry {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    recorded_at: row.recorded_at,
    tags: row.tags,
    tagsList: parseTags(row.tags),
    mood_entry_id: row.mood_entry_id,
    mood_label: row.mood_value ? getMoodMeta(row.mood_value).label : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const journalRepository = {
  async listEntries(profileId?: string): Promise<JournalEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawJournalRow>(
      `SELECT
        j.*,
        m.mood AS mood_value
      FROM journal_entries j
      LEFT JOIN mood_entries m
        ON j.mood_entry_id = m.id
        AND m.profile_id = j.profile_id
        AND m.deleted_at IS NULL
      WHERE j.deleted_at IS NULL AND j.profile_id = ?
      ORDER BY j.recorded_at DESC;`,
      [activeProfileId]
    );
    return rows.map(mapRow);
  },

  async getById(id: string, profileId?: string): Promise<JournalEntry | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawJournalRow>(
      `SELECT
        j.*,
        m.mood AS mood_value
      FROM journal_entries j
      LEFT JOIN mood_entries m
        ON j.mood_entry_id = m.id
        AND m.profile_id = j.profile_id
        AND m.deleted_at IS NULL
      WHERE j.id = ? AND j.profile_id = ? AND j.deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    return rows[0] ? mapRow(rows[0]) : null;
  },

  async create(data: {
    title: string;
    content: string;
    recorded_at: string;
    tags: string[];
    mood_entry_id?: string | null;
    profile_id?: string;
  }): Promise<JournalEntry> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);
    await assertOptionalRecordOwnedByProfile(
      'mood_entries',
      data.mood_entry_id,
      activeProfileId
    );
    const tagsJson = data.tags.length > 0 ? JSON.stringify(data.tags) : null;

    await db.run(
      `INSERT INTO journal_entries (
        id, profile_id, title, content, recorded_at, tags, mood_entry_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.title.trim(),
        data.content.trim(),
        data.recorded_at,
        tagsJson,
        data.mood_entry_id || null,
        now,
        now,
      ]
    );

    return {
      id,
      title: data.title.trim(),
      content: data.content.trim(),
      recorded_at: data.recorded_at,
      tags: tagsJson,
      tagsList: data.tags,
      mood_entry_id: data.mood_entry_id || null,
      mood_label: null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async update(
    id: string,
    data: {
      title: string;
      content: string;
      recorded_at: string;
      tags: string[];
      mood_entry_id?: string | null;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('journal_entries', id, activeProfileId);
    await assertOptionalRecordOwnedByProfile(
      'mood_entries',
      data.mood_entry_id,
      activeProfileId
    );
    const tagsJson = data.tags.length > 0 ? JSON.stringify(data.tags) : null;
    await db.run(
      `UPDATE journal_entries SET
        title = ?,
        content = ?,
        recorded_at = ?,
        tags = ?,
        mood_entry_id = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.title.trim(),
        data.content.trim(),
        data.recorded_at,
        tagsJson,
        data.mood_entry_id || null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async delete(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('journal_entries', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE journal_entries SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },
};