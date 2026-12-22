import { db } from '../database/connection';
import { nowIso } from '../../shared/utils/id';

const KEY_REMEMBER_ENABLED = 'login_remember_me_enabled';
const KEY_REMEMBERED_PROFILE_ID = 'login_remembered_profile_id';

export interface RememberMePreference {
  enabled: boolean;
  profileId: string | null;
}

/**
 * Gerencia a preferência não-sensível "Lembrar de mim" no SQLite local.
 * Armazena apenas a preferência e o ID do perfil selecionado — nunca armazena senhas.
 */
export const rememberMeService = {
  async getPreference(): Promise<RememberMePreference> {
    try {
      const rows = await db.query<{ key: string; value: string }>(
        `SELECT key, value FROM app_settings
         WHERE key IN (?, ?);`,
        [KEY_REMEMBER_ENABLED, KEY_REMEMBERED_PROFILE_ID]
      );
      const map = new Map(rows.map((r) => [r.key, r.value]));
      const enabled = map.get(KEY_REMEMBER_ENABLED) === '1';
      const profileId = map.get(KEY_REMEMBERED_PROFILE_ID)?.trim() || null;
      return { enabled, profileId: enabled ? profileId : null };
    } catch {
      return { enabled: false, profileId: null };
    }
  },

  async savePreference(enabled: boolean, profileId?: string | null): Promise<void> {
    const now = nowIso();
    await db.run(
      `INSERT OR REPLACE INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?);`,
      [KEY_REMEMBER_ENABLED, enabled ? '1' : '0', now]
    );
    await db.run(
      `INSERT OR REPLACE INTO app_settings (key, value, updated_at)
       VALUES (?, ?, ?);`,
      [KEY_REMEMBERED_PROFILE_ID, enabled && profileId ? profileId : '', now]
    );
  },
};
