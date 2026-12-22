import { db } from '../../core/database/connection';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';

export type SpecializedModuleKey =
  | 'saude_mulher'
  | 'saude_homem'
  | 'saude_infantil'
  | 'saude_idoso';

export interface SpecializedRecord {
  id: string;
  profile_id: string;
  module_key: SpecializedModuleKey;
  record_type: string;
  title: string;
  recorded_at: string;
  value_primary?: string | null;
  value_secondary?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

function cleanText(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export const specializedRepository = {
  async listRecords(
    moduleKey: SpecializedModuleKey,
    profileId?: string
  ): Promise<SpecializedRecord[]> {
    const activeProfileId =
      profileId || (await profilesRepository.getActiveProfileId());
    return db.query<SpecializedRecord>(
      `SELECT * FROM specialized_records
       WHERE profile_id = ? AND module_key = ? AND deleted_at IS NULL
       ORDER BY recorded_at DESC, created_at DESC;`,
      [activeProfileId, moduleKey]
    );
  },

  async listAllRecordsForProfile(
    profileId?: string
  ): Promise<SpecializedRecord[]> {
    const activeProfileId =
      profileId || (await profilesRepository.getActiveProfileId());
    return db.query<SpecializedRecord>(
      `SELECT * FROM specialized_records
       WHERE profile_id = ? AND deleted_at IS NULL
       ORDER BY recorded_at DESC, created_at DESC;`,
      [activeProfileId]
    );
  },

  async createRecord(data: {
    profile_id?: string;
    module_key: SpecializedModuleKey;
    record_type: string;
    title: string;
    recorded_at: string;
    value_primary?: string | null;
    value_secondary?: string | null;
    notes?: string | null;
  }): Promise<SpecializedRecord> {
    const title = data.title.trim();
    if (!title) throw new Error('Informe um título para o registro.');
    const recordedAt = data.recorded_at.trim();
    if (!recordedAt) throw new Error('Informe a data do registro.');

    const activeProfileId =
      data.profile_id || (await profilesRepository.getActiveProfileId());
    const id = generateId();
    const now = nowIso();

    await db.run(
      `INSERT INTO specialized_records (
        id, profile_id, module_key, record_type, title, recorded_at,
        value_primary, value_secondary, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        data.module_key,
        data.record_type.trim() || 'geral',
        title,
        recordedAt,
        cleanText(data.value_primary),
        cleanText(data.value_secondary),
        cleanText(data.notes),
        now,
        now,
      ]
    );

    const list = await this.listRecords(data.module_key, activeProfileId);
    const created = list.find((r) => r.id === id);
    if (!created) throw new Error('Falha ao localizar o registro criado.');
    return created;
  },

  async updateRecord(
    id: string,
    data: {
      profile_id?: string;
      record_type: string;
      title: string;
      recorded_at: string;
      value_primary?: string | null;
      value_secondary?: string | null;
      notes?: string | null;
    }
  ): Promise<void> {
    const title = data.title.trim();
    if (!title) throw new Error('Informe um título para o registro.');
    const recordedAt = data.recorded_at.trim();
    if (!recordedAt) throw new Error('Informe a data do registro.');

    const activeProfileId =
      data.profile_id || (await profilesRepository.getActiveProfileId());
    const existing = await db.query<{ id: string }>(
      `SELECT id FROM specialized_records
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!existing[0]) {
      throw new Error('Registro não encontrado neste perfil.');
    }

    const now = nowIso();
    await db.run(
      `UPDATE specialized_records SET
        record_type = ?, title = ?, recorded_at = ?,
        value_primary = ?, value_secondary = ?, notes = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.record_type.trim() || 'geral',
        title,
        recordedAt,
        cleanText(data.value_primary),
        cleanText(data.value_secondary),
        cleanText(data.notes),
        now,
        id,
        activeProfileId,
      ]
    );
  },

  async deleteRecord(id: string, profileId?: string): Promise<void> {
    const activeProfileId =
      profileId || (await profilesRepository.getActiveProfileId());
    const now = nowIso();
    await db.run(
      `UPDATE specialized_records SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [now, now, id, activeProfileId]
    );
  },
};
