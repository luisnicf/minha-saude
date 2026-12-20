import { db } from '../../core/database/connection';
import { DEFAULT_PROFILE_ID } from '../../core/database/migrations';
import { rescheduleAllNotifications } from '../../core/notifications/notificationSync';
import { generateId, nowIso } from '../../shared/utils/id';
import type {
  Profile,
  ProfileAvatarAccent,
  ProfileModulePreference,
} from './types';

interface RawProfileRow {
  id: string;
  name: string;
  relationship_label?: string | null;
  avatar_accent?: string | null;
  is_primary: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

interface RawModuleRow {
  id: string;
  profile_id: string;
  module_key: string;
  enabled: number;
  updated_at: string;
}

const ACTIVE_PROFILE_KEY = 'active_profile_id';

function normalizeAccent(raw?: string | null): ProfileAvatarAccent {
  if (
    raw === 'sage' ||
    raw === 'lavender' ||
    raw === 'slate' ||
    raw === 'coral'
  ) {
    return raw;
  }
  return 'sage';
}

function mapProfile(row: RawProfileRow): Profile {
  return {
    id: row.id,
    name: row.name,
    relationship_label: row.relationship_label ?? null,
    avatar_accent: normalizeAccent(row.avatar_accent),
    is_primary: Number(row.is_primary) === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at ?? null,
  };
}

function mapModule(row: RawModuleRow): ProfileModulePreference {
  return {
    id: row.id,
    profile_id: row.profile_id,
    module_key: row.module_key,
    enabled: Number(row.enabled) === 1,
    updated_at: row.updated_at,
  };
}

export const profilesRepository = {
  async listProfiles(): Promise<Profile[]> {
    const rows = await db.query<RawProfileRow>(
      'SELECT * FROM profiles WHERE deleted_at IS NULL ORDER BY is_primary DESC, created_at ASC;'
    );
    if (rows.length === 0) {
      const now = nowIso();
      await db.run(
        `INSERT OR IGNORE INTO profiles (
          id, name, relationship_label, avatar_accent, is_primary, created_at, updated_at, deleted_at
        ) VALUES (?, ?, ?, ?, 1, ?, ?, NULL);`,
        [DEFAULT_PROFILE_ID, 'Meu perfil', 'Titular', 'sage', now, now]
      );
      const retry = await db.query<RawProfileRow>(
        'SELECT * FROM profiles WHERE deleted_at IS NULL ORDER BY is_primary DESC, created_at ASC;'
      );
      return retry.map(mapProfile);
    }
    return rows.map(mapProfile);
  },

  async getActiveProfileId(): Promise<string> {
    const rows = await db.query<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?;',
      [ACTIVE_PROFILE_KEY]
    );
    const savedId = rows[0]?.value;
    const profiles = await this.listProfiles();

    if (savedId && profiles.some((p) => p.id === savedId)) {
      return savedId;
    }

    const primary = profiles.find((p) => p.is_primary) ?? profiles[0];
    return primary ? primary.id : DEFAULT_PROFILE_ID;
  },

  async setActiveProfileId(profileId: string): Promise<void> {
    const now = nowIso();
    await db.run(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at;`,
      [ACTIVE_PROFILE_KEY, profileId, now]
    );
  },

  async createProfile(data: {
    name: string;
    relationship_label?: string;
    avatar_accent?: ProfileAvatarAccent;
  }): Promise<Profile> {
    const now = nowIso();
    const profile: Profile = {
      id: generateId(),
      name: data.name.trim(),
      relationship_label: data.relationship_label?.trim() || null,
      avatar_accent: data.avatar_accent ?? 'lavender',
      is_primary: false,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    await db.run(
      `INSERT INTO profiles (
        id, name, relationship_label, avatar_accent, is_primary, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, 0, ?, ?, NULL);`,
      [
        profile.id,
        profile.name,
        profile.relationship_label,
        profile.avatar_accent,
        profile.created_at,
        profile.updated_at,
      ]
    );

    return profile;
  },

  async updateProfile(
    id: string,
    data: {
      name: string;
      relationship_label?: string | null;
      avatar_accent?: ProfileAvatarAccent;
    }
  ): Promise<void> {
    await db.run(
      `UPDATE profiles
       SET name = ?, relationship_label = ?, avatar_accent = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [
        data.name.trim(),
        data.relationship_label?.trim() || null,
        data.avatar_accent ?? 'sage',
        nowIso(),
        id,
      ]
    );
  },

  async deleteProfile(id: string): Promise<void> {
    const rows = await db.query<{ is_primary: number }>(
      'SELECT is_primary FROM profiles WHERE id = ? AND deleted_at IS NULL;',
      [id]
    );
    if (!rows[0]) return;
    if (Number(rows[0].is_primary) === 1) {
      throw new Error('O perfil titular não pode ser excluído.');
    }

    const now = nowIso();
    await db.run(
      'UPDATE profiles SET deleted_at = ?, updated_at = ? WHERE id = ?;',
      [now, now, id]
    );

    const activeId = await this.getActiveProfileId();
    if (activeId === id) {
      const remaining = await this.listProfiles();
      const nextId =
        remaining.find((p) => p.is_primary)?.id ??
        remaining[0]?.id ??
        DEFAULT_PROFILE_ID;
      await this.setActiveProfileId(nextId);
    }

    // Cancela imediatamente lembretes vinculados ao perfil excluído
    await rescheduleAllNotifications();
  },

  async listModulesForProfile(profileId: string): Promise<ProfileModulePreference[]> {
    const rows = await db.query<RawModuleRow>(
      'SELECT * FROM profile_modules WHERE profile_id = ?;',
      [profileId]
    );
    return rows.map(mapModule);
  },

  async setModuleEnabled(
    profileId: string,
    moduleKey: string,
    enabled: boolean
  ): Promise<void> {
    const now = nowIso();
    const existing = await db.query<{ id: string }>(
      'SELECT id FROM profile_modules WHERE profile_id = ? AND module_key = ?;',
      [profileId, moduleKey]
    );

    if (existing[0]) {
      await db.run(
        `UPDATE profile_modules
         SET enabled = ?, updated_at = ?
         WHERE id = ?;`,
        [enabled ? 1 : 0, now, existing[0].id]
      );
    } else {
      await db.run(
        `INSERT INTO profile_modules (
          id, profile_id, module_key, enabled, updated_at
        ) VALUES (?, ?, ?, ?, ?);`,
        [generateId(), profileId, moduleKey, enabled ? 1 : 0, now]
      );
    }
  },
};