import { db, type TransactionClient } from '../../core/database/connection';
import { safeDeletePhysicalAttachments } from '../../core/storage/attachmentCleanupQueue';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { generateId, nowIso } from '../../shared/utils/id';
import { appointmentsRepository } from '../appointments/repository';
import { examsRepository } from '../exams/repository';
import type { ExamAttachment } from '../exams/types';
import { journalRepository } from '../journal/repository';
import { medicationsRepository } from '../medications/repository';
import { getLocalTodayIsoDate } from '../medications/types';
import { physicalRepository } from '../physical/repository';
import { profilesRepository } from '../profile/repository';
import { documentsRepository } from './documentsRepository';
import { menstrualRepository } from '../specialized/menstrualRepository';
import { specializedRepository } from '../specialized/specializedRepository';
import {
  CONDITION_STATUS_META,
  type AllergyCategory,
  type AllergySeverity,
  type AllergyStatus,
  type BiologicalSex,
  type BloodType,
  type ClinicalAllergy,
  type ClinicalCondition,
  type ClinicalConditionHistoryEntry,
  type ClinicalNote,
  type ClinicalNoteCategory,
  type ClinicalProfile,
  type ClinicalRecordBundle,
  type ConditionSeverity,
  type ConditionStatus,
  type FamilyHistoryEntry,
  type MedicalHistoryEvent,
  type MedicalHistoryEventType,
  type RelativeStatus,
} from './types';

type ClinicalAttachmentEntityType =
  | 'clinical_condition'
  | 'medical_history'
  | 'clinical_note';

type OwnedReferenceTable =
  | 'doctors'
  | 'locations'
  | 'appointments'
  | 'exams'
  | 'journal_entries';

type RawConditionRow = Omit<ClinicalCondition, 'attachments'>;
type RawMedicalHistoryRow = Omit<MedicalHistoryEvent, 'attachments'>;
type RawClinicalNoteRow = Omit<ClinicalNote, 'attachments'>;

interface StagedAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  storageKey: string;
  fileSize: number;
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

function cleanOptionalText(value?: string | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateBirthDateInput(birthDate?: string | null): string | null {
  const cleaned = cleanOptionalText(birthDate);
  if (!cleaned) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cleaned);
  if (!match) {
    throw new Error('Informe uma data de nascimento válida (AAAA-MM-DD).');
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const parsed = new Date(year, month, day);
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month ||
    parsed.getDate() !== day
  ) {
    throw new Error('A data de nascimento informada não é uma data válida.');
  }
  const todayStr = getLocalTodayIsoDate();
  if (cleaned > todayStr) {
    throw new Error('A data de nascimento não pode estar no futuro.');
  }
  if (year < 1900) {
    throw new Error('Informe uma data de nascimento a partir do ano 1900.');
  }
  return cleaned;
}

async function assertReferenceBelongsToProfile(
  client: Pick<TransactionClient, 'query'>,
  table: OwnedReferenceTable,
  entityId: string | null,
  profileId: string
): Promise<void> {
  if (!entityId) return;
  const rows = await client.query<{ id: string }>(
    `SELECT id FROM ${table}
     WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
    [entityId, profileId]
  );
  if (!rows[0]) {
    throw new Error(
      'O registro relacionado não foi encontrado ou pertence a outro perfil.'
    );
  }
}

async function stageFilesForEntity(
  entityType: ClinicalAttachmentEntityType,
  entityId: string,
  files: File[]
): Promise<StagedAttachment[]> {
  const staged: StagedAttachment[] = [];
  try {
    for (const file of files) {
      const attId = generateId();
      const storageKey = `${entityType}/${entityId}/${attId}-${file.name}`;
      await attachmentStorage.saveFile(storageKey, file);
      staged.push({
        id: attId,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        storageKey,
        fileSize: file.size,
      });
    }
    return staged;
  } catch (error) {
    // Compensa arquivos já gravados neste lote se um arquivo subsequente falhar
    if (staged.length > 0) {
      await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
    }
    throw error;
  }
}

async function insertStagedAttachmentsInTx(
  tx: TransactionClient,
  entityType: ClinicalAttachmentEntityType,
  entityId: string,
  profileId: string,
  staged: StagedAttachment[],
  timestamp: string
): Promise<void> {
  for (const att of staged) {
    await tx.run(
      `INSERT INTO attachments (
        id, profile_id, entity_type, entity_id, file_name, mime_type, file_path, file_size, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        att.id,
        profileId,
        entityType,
        entityId,
        att.fileName,
        att.mimeType,
        att.storageKey,
        att.fileSize,
        timestamp,
        timestamp,
      ]
    );
  }
}

async function listAttachmentsForEntityType(
  entityType: ClinicalAttachmentEntityType,
  profileId: string
): Promise<Map<string, ExamAttachment[]>> {
  const rows = await db.query<ExamAttachment>(
    `SELECT * FROM attachments
     WHERE entity_type = ? AND profile_id = ? AND deleted_at IS NULL
     ORDER BY created_at ASC;`,
    [entityType, profileId]
  );

  const map = new Map<string, ExamAttachment[]>();
  for (const att of rows) {
    const list = map.get(att.entity_id) ?? [];
    list.push({ ...att, file_size: Number(att.file_size) });
    map.set(att.entity_id, list);
  }
  return map;
}

export const clinicalRepository = {
  // --- A. IDENTIFICAÇÃO E INFORMAÇÕES PESSOAIS ---
  async getIdentification(profileId?: string): Promise<ClinicalProfile | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<ClinicalProfile>(
      'SELECT * FROM clinical_profiles WHERE profile_id = ?;',
      [activeProfileId]
    );
    if (!rows[0]) return null;
    return {
      ...rows[0],
      height_cm:
        rows[0].height_cm !== null && rows[0].height_cm !== undefined
          ? Number(rows[0].height_cm)
          : null,
    };
  },

  async saveIdentification(data: {
    profile_id?: string;
    full_name?: string | null;
    social_name?: string | null;
    birth_date?: string | null;
    biological_sex?: BiologicalSex | null;
    blood_type?: BloodType | null;
    height_cm?: number | null;
    current_weight_kg?: number | null;
    occupation?: string | null;
    emergency_contact_name?: string | null;
    emergency_contact_phone?: string | null;
    emergency_contact_relation?: string | null;
    general_notes?: string | null;
    syncProfileDisplayName?: boolean;
  }): Promise<ClinicalProfile> {
    const activeProfileId = await resolveProfileId(data.profile_id);
    const validatedBirthDate = validateBirthDateInput(data.birth_date);

    if (
      data.height_cm !== undefined &&
      data.height_cm !== null &&
      (!Number.isFinite(data.height_cm) ||
        data.height_cm < 30 ||
        data.height_cm > 260)
    ) {
      throw new Error('Informe uma altura válida entre 30 cm e 260 cm.');
    }

    if (
      data.current_weight_kg !== undefined &&
      data.current_weight_kg !== null &&
      (!Number.isFinite(data.current_weight_kg) ||
        data.current_weight_kg < 1 ||
        data.current_weight_kg > 500)
    ) {
      throw new Error('Informe um peso válido entre 1 kg e 500 kg.');
    }

    const now = nowIso();
    const existing = await this.getIdentification(activeProfileId);

    const record: ClinicalProfile = {
      profile_id: activeProfileId,
      full_name: cleanOptionalText(data.full_name),
      social_name: cleanOptionalText(data.social_name),
      birth_date: validatedBirthDate,
      biological_sex: data.biological_sex ?? null,
      blood_type: data.blood_type ?? null,
      height_cm:
        data.height_cm !== undefined && data.height_cm !== null
          ? Math.round(data.height_cm * 10) / 10
          : null,
      occupation: cleanOptionalText(data.occupation),
      emergency_contact_name: cleanOptionalText(data.emergency_contact_name),
      emergency_contact_phone: cleanOptionalText(data.emergency_contact_phone),
      emergency_contact_relation: cleanOptionalText(
        data.emergency_contact_relation
      ),
      general_notes: cleanOptionalText(data.general_notes),
      created_at: existing?.created_at ?? now,
      updated_at: now,
    };

    await db.run(
      `INSERT INTO clinical_profiles (
        profile_id, full_name, social_name, birth_date, biological_sex,
        blood_type, height_cm, occupation, emergency_contact_name,
        emergency_contact_phone, emergency_contact_relation, general_notes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(profile_id) DO UPDATE SET
        full_name = excluded.full_name,
        social_name = excluded.social_name,
        birth_date = excluded.birth_date,
        biological_sex = excluded.biological_sex,
        blood_type = excluded.blood_type,
        height_cm = excluded.height_cm,
        occupation = excluded.occupation,
        emergency_contact_name = excluded.emergency_contact_name,
        emergency_contact_phone = excluded.emergency_contact_phone,
        emergency_contact_relation = excluded.emergency_contact_relation,
        general_notes = excluded.general_notes,
        updated_at = excluded.updated_at;`,
      [
        record.profile_id,
        record.full_name,
        record.social_name,
        record.birth_date,
        record.biological_sex,
        record.blood_type,
        record.height_cm,
        record.occupation,
        record.emergency_contact_name,
        record.emergency_contact_phone,
        record.emergency_contact_relation,
        record.general_notes,
        record.created_at,
        record.updated_at,
      ]
    );

    // Sincroniza nome de exibição do perfil quando solicitado ou quando ainda for o genérico 'Meu perfil'
    const preferredDisplayName = record.social_name || record.full_name;
    if (preferredDisplayName) {
      const profileRows = await db.query<{ name: string }>(
        'SELECT name FROM profiles WHERE id = ? AND deleted_at IS NULL;',
        [activeProfileId]
      );
      const currentName = profileRows[0]?.name?.trim() ?? '';
      if (
        data.syncProfileDisplayName ||
        !currentName ||
        currentName === 'Meu perfil'
      ) {
        await db.run(
          `UPDATE profiles
           SET name = ?, updated_at = ?
           WHERE id = ? AND deleted_at IS NULL;`,
          [preferredDisplayName, now, activeProfileId]
        );
      }
    }

    // Sincroniza peso atual com Saúde Física sem duplicar tabela de peso
    if (
      data.current_weight_kg !== undefined &&
      data.current_weight_kg !== null
    ) {
      const normalizedWeight = Math.round(data.current_weight_kg * 10) / 10;
      const latestWeights = await physicalRepository.listWeights(activeProfileId);
      const currentLatest = latestWeights[0]?.weight_kg ?? null;
      if (
        currentLatest === null ||
        Math.abs(currentLatest - normalizedWeight) >= 0.05
      ) {
        await physicalRepository.createWeight({
          profile_id: activeProfileId,
          weight_kg: normalizedWeight,
          recorded_at: now,
          notes: 'Atualizado pela Ficha Clínica',
        });
      }
    }

    return record;
  },

  // --- B. PROBLEMAS DE SAÚDE E DIAGNÓSTICOS ---
  async listConditions(
    profileId?: string,
    options?: { includeArchived?: boolean }
  ): Promise<ClinicalCondition[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const includeArchived = options?.includeArchived ?? true;
    const archivedClause = includeArchived ? '' : 'AND c.archived_at IS NULL';

    const [rows, attachmentsByEntity] = await Promise.all([
      db.query<RawConditionRow>(
        `SELECT c.*, d.name AS doctor_name
         FROM clinical_conditions c
         LEFT JOIN doctors d ON c.doctor_id = d.id AND d.profile_id = c.profile_id AND d.deleted_at IS NULL
         WHERE c.profile_id = ? AND c.deleted_at IS NULL ${archivedClause}
         ORDER BY
           CASE WHEN c.archived_at IS NULL THEN 0 ELSE 1 END ASC,
           CASE c.status
             WHEN 'ativa' THEN 0
             WHEN 'em_investigacao' THEN 1
             WHEN 'controlada' THEN 2
             ELSE 3
           END ASC,
           COALESCE(c.diagnosed_at, substr(c.created_at, 1, 10)) DESC,
           c.created_at DESC;`,
        [activeProfileId]
      ),
      listAttachmentsForEntityType('clinical_condition', activeProfileId),
    ]);

    return rows.map((row) => ({
      ...row,
      attachments: attachmentsByEntity.get(row.id) ?? [],
    }));
  },

  async listConditionHistory(
    conditionId: string,
    profileId?: string
  ): Promise<ClinicalConditionHistoryEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.query<ClinicalConditionHistoryEntry>(
      `SELECT h.*
       FROM clinical_condition_history h
       INNER JOIN clinical_conditions c
         ON c.id = h.condition_id AND c.profile_id = h.profile_id AND c.deleted_at IS NULL
       WHERE h.condition_id = ? AND h.profile_id = ?
       ORDER BY h.recorded_at DESC;`,
      [conditionId, activeProfileId]
    );
  },

  async createCondition(
    data: {
      profile_id?: string;
      name: string;
      category?: string | null;
      diagnosed_at?: string | null;
      doctor_id?: string | null;
      status: ConditionStatus;
      severity?: ConditionSeverity | null;
      cid_code?: string | null;
      cid_description?: string | null;
      description?: string | null;
      notes?: string | null;
    },
    files: File[] = []
  ): Promise<ClinicalCondition> {
    const trimmedName = data.name.trim();
    if (!trimmedName) {
      throw new Error('Informe o nome da condição ou diagnóstico.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const doctorId = cleanOptionalText(data.doctor_id);
    await assertReferenceBelongsToProfile(db, 'doctors', doctorId, activeProfileId);

    const id = generateId();
    const now = nowIso();
    const staged = await stageFilesForEntity('clinical_condition', id, files);

    try {
      await db.transaction(async (tx) => {
        await assertReferenceBelongsToProfile(tx, 'doctors', doctorId, activeProfileId);

        await tx.run(
          `INSERT INTO clinical_conditions (
            id, profile_id, name, category, diagnosed_at, doctor_id, status,
            severity, cid_code, cid_description, description, notes, archived_at,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?);`,
          [
            id,
            activeProfileId,
            trimmedName,
            cleanOptionalText(data.category),
            cleanOptionalText(data.diagnosed_at),
            doctorId,
            data.status,
            data.severity ?? null,
            cleanOptionalText(data.cid_code),
            cleanOptionalText(data.cid_description),
            cleanOptionalText(data.description),
            cleanOptionalText(data.notes),
            now,
            now,
          ]
        );

        await tx.run(
          `INSERT INTO clinical_condition_history (
            id, profile_id, condition_id, change_summary, previous_status, new_status, recorded_at
          ) VALUES (?, ?, ?, ?, NULL, ?, ?);`,
          [
            generateId(),
            activeProfileId,
            id,
            `Registro criado com situação "${CONDITION_STATUS_META[data.status].label}".`,
            data.status,
            now,
          ]
        );

        await insertStagedAttachmentsInTx(
          tx,
          'clinical_condition',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
      }
      throw error;
    }

    const list = await this.listConditions(activeProfileId, {
      includeArchived: true,
    });
    const created = list.find((c) => c.id === id);
    if (!created) {
      throw new Error('Falha ao localizar o registro clínico recém-criado.');
    }
    return created;
  },

  async updateCondition(
    id: string,
    data: {
      profile_id?: string;
      name: string;
      category?: string | null;
      diagnosed_at?: string | null;
      doctor_id?: string | null;
      status: ConditionStatus;
      severity?: ConditionSeverity | null;
      cid_code?: string | null;
      cid_description?: string | null;
      description?: string | null;
      notes?: string | null;
    },
    newFiles: File[] = []
  ): Promise<void> {
    const trimmedName = data.name.trim();
    if (!trimmedName) {
      throw new Error('Informe o nome da condição ou diagnóstico.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const doctorId = cleanOptionalText(data.doctor_id);
    await assertReferenceBelongsToProfile(db, 'doctors', doctorId, activeProfileId);

    const existingCheck = await db.query<RawConditionRow>(
      `SELECT * FROM clinical_conditions WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!existingCheck[0]) {
      throw new Error('Diagnóstico não encontrado neste perfil.');
    }

    const now = nowIso();
    const staged = await stageFilesForEntity('clinical_condition', id, newFiles);

    try {
      await db.transaction(async (tx) => {
        await assertReferenceBelongsToProfile(tx, 'doctors', doctorId, activeProfileId);

        const existingRows = await tx.query<RawConditionRow>(
          `SELECT * FROM clinical_conditions WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [id, activeProfileId]
        );
        const existing = existingRows[0];
        if (!existing) {
          throw new Error('Diagnóstico não encontrado neste perfil.');
        }

        await tx.run(
          `UPDATE clinical_conditions SET
            name = ?, category = ?, diagnosed_at = ?, doctor_id = ?, status = ?,
            severity = ?, cid_code = ?, cid_description = ?, description = ?,
            notes = ?, updated_at = ?
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [
            trimmedName,
            cleanOptionalText(data.category),
            cleanOptionalText(data.diagnosed_at),
            doctorId,
            data.status,
            data.severity ?? null,
            cleanOptionalText(data.cid_code),
            cleanOptionalText(data.cid_description),
            cleanOptionalText(data.description),
            cleanOptionalText(data.notes),
            now,
            id,
            activeProfileId,
          ]
        );

        const changes: string[] = [];
        if (existing.status !== data.status) {
          changes.push(
            `Situação alterada de "${CONDITION_STATUS_META[existing.status].label}" para "${CONDITION_STATUS_META[data.status].label}"`
          );
        }
        if ((existing.severity ?? null) !== (data.severity ?? null)) {
          changes.push('Gravidade atualizada');
        }
        if ((existing.cid_code ?? null) !== cleanOptionalText(data.cid_code)) {
          changes.push('CID atualizado');
        }
        if (changes.length === 0) {
          changes.push('Informações do diagnóstico atualizadas');
        }

        await tx.run(
          `INSERT INTO clinical_condition_history (
            id, profile_id, condition_id, change_summary, previous_status, new_status, recorded_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?);`,
          [
            generateId(),
            activeProfileId,
            id,
            `${changes.join('; ')}.`,
            existing.status,
            data.status,
            now,
          ]
        );

        await insertStagedAttachmentsInTx(
          tx,
          'clinical_condition',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
      }
      throw error;
    }
  },

  async setConditionArchived(
    id: string,
    archived: boolean,
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();

    await db.transaction(async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM clinical_conditions
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      if (!existing[0]) {
        throw new Error('Diagnóstico não encontrado neste perfil.');
      }

      await tx.run(
        `UPDATE clinical_conditions
         SET archived_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [archived ? now : null, now, id, activeProfileId]
      );

      await tx.run(
        `INSERT INTO clinical_condition_history (
          id, profile_id, condition_id, change_summary, previous_status, new_status, recorded_at
        ) VALUES (?, ?, ?, ?, NULL, NULL, ?);`,
        [
          generateId(),
          activeProfileId,
          id,
          archived
            ? 'Diagnóstico arquivado.'
            : 'Diagnóstico restaurado do arquivo.',
          now,
        ]
      );
    });
  },

  async deleteCondition(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let filePathsToClean: string[] = [];

    await db.transaction(async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM clinical_conditions
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      if (!existing[0]) return;

      const attRows = await tx.query<{ id: string; file_path: string }>(
        `SELECT id, file_path FROM attachments
         WHERE entity_type = 'clinical_condition' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      filePathsToClean = attRows.map((a) => a.file_path).filter(Boolean);

      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE entity_type = 'clinical_condition' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );

      await tx.run(
        `UPDATE clinical_conditions SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ?;`,
        [now, now, id, activeProfileId]
      );
    });

    // Somente limpa arquivos físicos após confirmação da transação SQLite
    if (filePathsToClean.length > 0) {
      await safeDeletePhysicalAttachments(filePathsToClean);
    }
  },

  // --- C. HISTÓRICO MÉDICO ---
  async listMedicalHistory(profileId?: string): Promise<MedicalHistoryEvent[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const [rows, attachmentsByEntity] = await Promise.all([
      db.query<RawMedicalHistoryRow>(
        `SELECT h.*,
                l.name AS location_name,
                d.name AS doctor_name
         FROM medical_history_events h
         LEFT JOIN locations l ON h.location_id = l.id AND l.profile_id = h.profile_id AND l.deleted_at IS NULL
         LEFT JOIN doctors d ON h.doctor_id = d.id AND d.profile_id = h.profile_id AND d.deleted_at IS NULL
         WHERE h.profile_id = ? AND h.deleted_at IS NULL
         ORDER BY COALESCE(h.start_date, substr(h.created_at, 1, 10)) DESC, h.created_at DESC;`,
        [activeProfileId]
      ),
      listAttachmentsForEntityType('medical_history', activeProfileId),
    ]);

    return rows.map((row) => ({
      ...row,
      attachments: attachmentsByEntity.get(row.id) ?? [],
    }));
  },

  async createMedicalHistoryEvent(
    data: {
      profile_id?: string;
      event_type: MedicalHistoryEventType;
      title: string;
      start_date?: string | null;
      end_date?: string | null;
      location_id?: string | null;
      facility_name?: string | null;
      doctor_id?: string | null;
      doctor_name_free?: string | null;
      description?: string | null;
      outcome?: string | null;
      notes?: string | null;
    },
    files: File[] = []
  ): Promise<MedicalHistoryEvent> {
    const trimmedTitle = data.title.trim();
    if (!trimmedTitle) {
      throw new Error('Informe um título para a ocorrência do histórico médico.');
    }
    if (data.start_date && data.end_date && data.end_date < data.start_date) {
      throw new Error('A data final não pode ser anterior à data inicial.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const locationId = cleanOptionalText(data.location_id);
    const doctorId = cleanOptionalText(data.doctor_id);

    await assertReferenceBelongsToProfile(db, 'locations', locationId, activeProfileId);
    await assertReferenceBelongsToProfile(db, 'doctors', doctorId, activeProfileId);

    const id = generateId();
    const now = nowIso();
    const staged = await stageFilesForEntity('medical_history', id, files);

    try {
      await db.transaction(async (tx) => {
        await assertReferenceBelongsToProfile(tx, 'locations', locationId, activeProfileId);
        await assertReferenceBelongsToProfile(tx, 'doctors', doctorId, activeProfileId);

        await tx.run(
          `INSERT INTO medical_history_events (
            id, profile_id, event_type, title, start_date, end_date, location_id,
            facility_name, doctor_id, doctor_name_free, description, outcome,
            notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            id,
            activeProfileId,
            data.event_type,
            trimmedTitle,
            cleanOptionalText(data.start_date),
            cleanOptionalText(data.end_date),
            locationId,
            cleanOptionalText(data.facility_name),
            doctorId,
            cleanOptionalText(data.doctor_name_free),
            cleanOptionalText(data.description),
            cleanOptionalText(data.outcome),
            cleanOptionalText(data.notes),
            now,
            now,
          ]
        );

        await insertStagedAttachmentsInTx(
          tx,
          'medical_history',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
      }
      throw error;
    }

    const list = await this.listMedicalHistory(activeProfileId);
    const created = list.find((e) => e.id === id);
    if (!created) {
      throw new Error('Falha ao localizar o registro de histórico médico.');
    }
    return created;
  },

  async updateMedicalHistoryEvent(
    id: string,
    data: {
      profile_id?: string;
      event_type: MedicalHistoryEventType;
      title: string;
      start_date?: string | null;
      end_date?: string | null;
      location_id?: string | null;
      facility_name?: string | null;
      doctor_id?: string | null;
      doctor_name_free?: string | null;
      description?: string | null;
      outcome?: string | null;
      notes?: string | null;
    },
    newFiles: File[] = []
  ): Promise<void> {
    const trimmedTitle = data.title.trim();
    if (!trimmedTitle) {
      throw new Error('Informe um título para a ocorrência do histórico médico.');
    }
    if (data.start_date && data.end_date && data.end_date < data.start_date) {
      throw new Error('A data final não pode ser anterior à data inicial.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const locationId = cleanOptionalText(data.location_id);
    const doctorId = cleanOptionalText(data.doctor_id);

    await assertReferenceBelongsToProfile(db, 'locations', locationId, activeProfileId);
    await assertReferenceBelongsToProfile(db, 'doctors', doctorId, activeProfileId);

    const existingCheck = await db.query<{ id: string }>(
      `SELECT id FROM medical_history_events
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!existingCheck[0]) {
      throw new Error('Registro de histórico médico não encontrado neste perfil.');
    }

    const now = nowIso();
    const staged = await stageFilesForEntity('medical_history', id, newFiles);

    try {
      await db.transaction(async (tx) => {
        await assertReferenceBelongsToProfile(tx, 'locations', locationId, activeProfileId);
        await assertReferenceBelongsToProfile(tx, 'doctors', doctorId, activeProfileId);

        await tx.run(
          `UPDATE medical_history_events SET
            event_type = ?, title = ?, start_date = ?, end_date = ?,
            location_id = ?, facility_name = ?, doctor_id = ?, doctor_name_free = ?,
            description = ?, outcome = ?, notes = ?, updated_at = ?
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [
            data.event_type,
            trimmedTitle,
            cleanOptionalText(data.start_date),
            cleanOptionalText(data.end_date),
            locationId,
            cleanOptionalText(data.facility_name),
            doctorId,
            cleanOptionalText(data.doctor_name_free),
            cleanOptionalText(data.description),
            cleanOptionalText(data.outcome),
            cleanOptionalText(data.notes),
            now,
            id,
            activeProfileId,
          ]
        );

        await insertStagedAttachmentsInTx(
          tx,
          'medical_history',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
      }
      throw error;
    }
  },

  async deleteMedicalHistoryEvent(
    id: string,
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let filePathsToClean: string[] = [];

    await db.transaction(async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM medical_history_events
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      if (!existing[0]) return;

      const attRows = await tx.query<{ id: string; file_path: string }>(
        `SELECT id, file_path FROM attachments
         WHERE entity_type = 'medical_history' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      filePathsToClean = attRows.map((a) => a.file_path).filter(Boolean);

      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE entity_type = 'medical_history' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );

      await tx.run(
        `UPDATE medical_history_events SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ?;`,
        [now, now, id, activeProfileId]
      );
    });

    if (filePathsToClean.length > 0) {
      await safeDeletePhysicalAttachments(filePathsToClean);
    }
  },

  // --- D. ALERGIAS E REAÇÕES ADVERSAS ---
  async listAllergies(profileId?: string): Promise<ClinicalAllergy[]> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.query<ClinicalAllergy>(
      `SELECT * FROM clinical_allergies
       WHERE profile_id = ? AND deleted_at IS NULL
       ORDER BY
         CASE status WHEN 'ativa' THEN 0 WHEN 'suspeita' THEN 1 ELSE 2 END ASC,
         CASE severity WHEN 'grave' THEN 0 WHEN 'moderada' THEN 1 ELSE 2 END ASC,
         substance ASC;`,
      [activeProfileId]
    );
  },

  async createAllergy(data: {
    profile_id?: string;
    substance: string;
    category: AllergyCategory;
    reaction_type?: string | null;
    symptoms?: string | null;
    severity: AllergySeverity;
    identified_at?: string | null;
    status: AllergyStatus;
    notes?: string | null;
  }): Promise<ClinicalAllergy> {
    const trimmed = data.substance.trim();
    if (!trimmed) {
      throw new Error('Informe a substância, alimento ou agente.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const id = generateId();
    const now = nowIso();

    const record: ClinicalAllergy = {
      id,
      profile_id: activeProfileId,
      substance: trimmed,
      category: data.category,
      reaction_type: cleanOptionalText(data.reaction_type),
      symptoms: cleanOptionalText(data.symptoms),
      severity: data.severity,
      identified_at: cleanOptionalText(data.identified_at),
      status: data.status,
      notes: cleanOptionalText(data.notes),
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    await db.run(
      `INSERT INTO clinical_allergies (
        id, profile_id, substance, category, reaction_type, symptoms,
        severity, identified_at, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        record.id,
        record.profile_id,
        record.substance,
        record.category,
        record.reaction_type,
        record.symptoms,
        record.severity,
        record.identified_at,
        record.status,
        record.notes,
        record.created_at,
        record.updated_at,
      ]
    );

    return record;
  },

  async updateAllergy(
    id: string,
    data: {
      profile_id?: string;
      substance: string;
      category: AllergyCategory;
      reaction_type?: string | null;
      symptoms?: string | null;
      severity: AllergySeverity;
      identified_at?: string | null;
      status: AllergyStatus;
      notes?: string | null;
    }
  ): Promise<void> {
    const trimmed = data.substance.trim();
    if (!trimmed) {
      throw new Error('Informe a substância, alimento ou agente.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    await db.run(
      `UPDATE clinical_allergies SET
        substance = ?, category = ?, reaction_type = ?, symptoms = ?,
        severity = ?, identified_at = ?, status = ?, notes = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        trimmed,
        data.category,
        cleanOptionalText(data.reaction_type),
        cleanOptionalText(data.symptoms),
        data.severity,
        cleanOptionalText(data.identified_at),
        data.status,
        cleanOptionalText(data.notes),
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async deleteAllergy(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    await db.run(
      `UPDATE clinical_allergies SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND profile_id = ?;`,
      [now, now, id, activeProfileId]
    );
  },

  // --- E. HISTÓRICO FAMILIAR ---
  async listFamilyHistory(profileId?: string): Promise<FamilyHistoryEntry[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<FamilyHistoryEntry>(
      `SELECT * FROM family_history_entries
       WHERE profile_id = ? AND deleted_at IS NULL
       ORDER BY relationship ASC, condition_name ASC;`,
      [activeProfileId]
    );
    return rows.map((row) => ({
      ...row,
      onset_age:
        row.onset_age !== null && row.onset_age !== undefined
          ? Number(row.onset_age)
          : null,
    }));
  },

  async createFamilyHistory(data: {
    profile_id?: string;
    relationship: string;
    condition_name: string;
    onset_age?: number | null;
    relative_status?: RelativeStatus | null;
    notes?: string | null;
  }): Promise<FamilyHistoryEntry> {
    const rel = data.relationship.trim();
    const cond = data.condition_name.trim();
    if (!rel) throw new Error('Informe o grau de parentesco.');
    if (!cond) throw new Error('Informe a condição ou doença.');
    if (
      data.onset_age !== undefined &&
      data.onset_age !== null &&
      (!Number.isFinite(data.onset_age) ||
        data.onset_age < 0 ||
        data.onset_age > 120)
    ) {
      throw new Error('Informe uma idade aproximada entre 0 e 120 anos.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const id = generateId();
    const now = nowIso();
    const onsetAge =
      data.onset_age !== undefined && data.onset_age !== null
        ? Math.round(data.onset_age)
        : null;

    const record: FamilyHistoryEntry = {
      id,
      profile_id: activeProfileId,
      relationship: rel,
      condition_name: cond,
      onset_age: onsetAge,
      relative_status: data.relative_status ?? null,
      notes: cleanOptionalText(data.notes),
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    await db.run(
      `INSERT INTO family_history_entries (
        id, profile_id, relationship, condition_name, onset_age,
        relative_status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        record.id,
        record.profile_id,
        record.relationship,
        record.condition_name,
        record.onset_age,
        record.relative_status,
        record.notes,
        record.created_at,
        record.updated_at,
      ]
    );

    return record;
  },

  async updateFamilyHistory(
    id: string,
    data: {
      profile_id?: string;
      relationship: string;
      condition_name: string;
      onset_age?: number | null;
      relative_status?: RelativeStatus | null;
      notes?: string | null;
    }
  ): Promise<void> {
    const rel = data.relationship.trim();
    const cond = data.condition_name.trim();
    if (!rel) throw new Error('Informe o grau de parentesco.');
    if (!cond) throw new Error('Informe a condição ou doença.');
    if (
      data.onset_age !== undefined &&
      data.onset_age !== null &&
      (!Number.isFinite(data.onset_age) ||
        data.onset_age < 0 ||
        data.onset_age > 120)
    ) {
      throw new Error('Informe uma idade aproximada entre 0 e 120 anos.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const onsetAge =
      data.onset_age !== undefined && data.onset_age !== null
        ? Math.round(data.onset_age)
        : null;

    await db.run(
      `UPDATE family_history_entries SET
        relationship = ?, condition_name = ?, onset_age = ?,
        relative_status = ?, notes = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        rel,
        cond,
        onsetAge,
        data.relative_status ?? null,
        cleanOptionalText(data.notes),
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async deleteFamilyHistory(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    await db.run(
      `UPDATE family_history_entries SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND profile_id = ?;`,
      [now, now, id, activeProfileId]
    );
  },

  // --- H. OBSERVAÇÕES CLÍNICAS ---
  async listClinicalNotes(profileId?: string): Promise<ClinicalNote[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const [rows, attachmentsByEntity] = await Promise.all([
      db.query<RawClinicalNoteRow>(
        `SELECT n.*,
                d.name AS doctor_name,
                a.title AS appointment_title,
                e.name AS exam_name,
                j.title AS journal_entry_title
         FROM clinical_notes n
         LEFT JOIN doctors d ON n.doctor_id = d.id AND d.profile_id = n.profile_id AND d.deleted_at IS NULL
         LEFT JOIN appointments a ON n.appointment_id = a.id AND a.profile_id = n.profile_id AND a.deleted_at IS NULL
         LEFT JOIN exams e ON n.exam_id = e.id AND e.profile_id = n.profile_id AND e.deleted_at IS NULL
         LEFT JOIN journal_entries j ON n.journal_entry_id = j.id AND j.profile_id = n.profile_id AND j.deleted_at IS NULL
         WHERE n.profile_id = ? AND n.deleted_at IS NULL
         ORDER BY n.recorded_at DESC, n.created_at DESC;`,
        [activeProfileId]
      ),
      listAttachmentsForEntityType('clinical_note', activeProfileId),
    ]);

    return rows.map((row) => ({
      ...row,
      attachments: attachmentsByEntity.get(row.id) ?? [],
    }));
  },

  async createClinicalNote(
    data: {
      profile_id?: string;
      title: string;
      recorded_at: string;
      category: ClinicalNoteCategory;
      content: string;
      doctor_id?: string | null;
      appointment_id?: string | null;
      exam_id?: string | null;
      journal_entry_id?: string | null;
    },
    files: File[] = []
  ): Promise<ClinicalNote> {
    const title = data.title.trim();
    const content = data.content.trim();
    if (!title) throw new Error('Informe o título da observação clínica.');
    if (!content) throw new Error('Escreva o conteúdo da observação clínica.');

    const activeProfileId = await resolveProfileId(data.profile_id);
    const doctorId = cleanOptionalText(data.doctor_id);
    const appointmentId = cleanOptionalText(data.appointment_id);
    const examId = cleanOptionalText(data.exam_id);
    const journalEntryId = cleanOptionalText(data.journal_entry_id);

    await Promise.all([
      assertReferenceBelongsToProfile(db, 'doctors', doctorId, activeProfileId),
      assertReferenceBelongsToProfile(
        db,
        'appointments',
        appointmentId,
        activeProfileId
      ),
      assertReferenceBelongsToProfile(db, 'exams', examId, activeProfileId),
      assertReferenceBelongsToProfile(
        db,
        'journal_entries',
        journalEntryId,
        activeProfileId
      ),
    ]);

    const id = generateId();
    const now = nowIso();
    const staged = await stageFilesForEntity('clinical_note', id, files);

    try {
      await db.transaction(async (tx) => {
        await assertReferenceBelongsToProfile(tx, 'doctors', doctorId, activeProfileId);
        await assertReferenceBelongsToProfile(
          tx,
          'appointments',
          appointmentId,
          activeProfileId
        );
        await assertReferenceBelongsToProfile(tx, 'exams', examId, activeProfileId);
        await assertReferenceBelongsToProfile(
          tx,
          'journal_entries',
          journalEntryId,
          activeProfileId
        );

        await tx.run(
          `INSERT INTO clinical_notes (
            id, profile_id, title, recorded_at, category, content,
            doctor_id, appointment_id, exam_id, journal_entry_id,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            id,
            activeProfileId,
            title,
            data.recorded_at || now,
            data.category || 'geral',
            content,
            doctorId,
            appointmentId,
            examId,
            journalEntryId,
            now,
            now,
          ]
        );

        await insertStagedAttachmentsInTx(
          tx,
          'clinical_note',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
      }
      throw error;
    }

    const list = await this.listClinicalNotes(activeProfileId);
    const created = list.find((n) => n.id === id);
    if (!created) {
      throw new Error('Falha ao localizar a observação clínica salva.');
    }
    return created;
  },

  async updateClinicalNote(
    id: string,
    data: {
      profile_id?: string;
      title: string;
      recorded_at: string;
      category: ClinicalNoteCategory;
      content: string;
      doctor_id?: string | null;
      appointment_id?: string | null;
      exam_id?: string | null;
      journal_entry_id?: string | null;
    },
    newFiles: File[] = []
  ): Promise<void> {
    const title = data.title.trim();
    const content = data.content.trim();
    if (!title) throw new Error('Informe o título da observação clínica.');
    if (!content) throw new Error('Escreva o conteúdo da observação clínica.');

    const activeProfileId = await resolveProfileId(data.profile_id);
    const doctorId = cleanOptionalText(data.doctor_id);
    const appointmentId = cleanOptionalText(data.appointment_id);
    const examId = cleanOptionalText(data.exam_id);
    const journalEntryId = cleanOptionalText(data.journal_entry_id);

    await Promise.all([
      assertReferenceBelongsToProfile(db, 'doctors', doctorId, activeProfileId),
      assertReferenceBelongsToProfile(
        db,
        'appointments',
        appointmentId,
        activeProfileId
      ),
      assertReferenceBelongsToProfile(db, 'exams', examId, activeProfileId),
      assertReferenceBelongsToProfile(
        db,
        'journal_entries',
        journalEntryId,
        activeProfileId
      ),
    ]);

    const existingCheck = await db.query<{ id: string }>(
      `SELECT id FROM clinical_notes
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!existingCheck[0]) {
      throw new Error('Observação clínica não encontrada neste perfil.');
    }

    const now = nowIso();
    const staged = await stageFilesForEntity('clinical_note', id, newFiles);

    try {
      await db.transaction(async (tx) => {
        await assertReferenceBelongsToProfile(tx, 'doctors', doctorId, activeProfileId);
        await assertReferenceBelongsToProfile(
          tx,
          'appointments',
          appointmentId,
          activeProfileId
        );
        await assertReferenceBelongsToProfile(tx, 'exams', examId, activeProfileId);
        await assertReferenceBelongsToProfile(
          tx,
          'journal_entries',
          journalEntryId,
          activeProfileId
        );

        await tx.run(
          `UPDATE clinical_notes SET
            title = ?, recorded_at = ?, category = ?, content = ?,
            doctor_id = ?, appointment_id = ?, exam_id = ?, journal_entry_id = ?,
            updated_at = ?
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [
            title,
            data.recorded_at || now,
            data.category || 'geral',
            content,
            doctorId,
            appointmentId,
            examId,
            journalEntryId,
            now,
            id,
            activeProfileId,
          ]
        );

        await insertStagedAttachmentsInTx(
          tx,
          'clinical_note',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
      }
      throw error;
    }
  },

  async deleteClinicalNote(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let filePathsToClean: string[] = [];

    await db.transaction(async (tx) => {
      const existing = await tx.query<{ id: string }>(
        `SELECT id FROM clinical_notes
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      if (!existing[0]) return;

      const attRows = await tx.query<{ id: string; file_path: string }>(
        `SELECT id, file_path FROM attachments
         WHERE entity_type = 'clinical_note' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      filePathsToClean = attRows.map((a) => a.file_path).filter(Boolean);

      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE entity_type = 'clinical_note' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );

      await tx.run(
        `UPDATE clinical_notes SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ?;`,
        [now, now, id, activeProfileId]
      );
    });

    if (filePathsToClean.length > 0) {
      await safeDeletePhysicalAttachments(filePathsToClean);
    }
  },

  async removeAttachment(
    attachment: ExamAttachment,
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let filePathToClean: string | null = null;

    await db.transaction(async (tx) => {
      const existing = await tx.query<{ id: string; file_path: string }>(
        `SELECT id, file_path FROM attachments
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [attachment.id, activeProfileId]
      );
      if (!existing[0]) return;
      filePathToClean = existing[0].file_path;
      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ?;`,
        [now, now, attachment.id, activeProfileId]
      );
    });

    if (filePathToClean) {
      await safeDeletePhysicalAttachments([filePathToClean]);
    }
  },

  // --- CONSOLIDADO COMPLETO DA FICHA CLÍNICA (PAINEL + PDF) ---
  async getClinicalRecordBundle(
    profileId?: string
  ): Promise<ClinicalRecordBundle> {
    const activeProfileId = await resolveProfileId(profileId);
    const profiles = await profilesRepository.listProfiles();
    const profileMeta = profiles.find((p) => p.id === activeProfileId);

    const [
      identification,
      weights,
      bloodPressures,
      heartRates,
      conditions,
      medicalHistory,
      allergies,
      familyHistory,
      medications,
      doctors,
      locations,
      appointments,
      exams,
      journalEntries,
      clinicalNotes,
      vaccines,
      healthPlans,
      menstrualCycles,
      specializedRecords,
      modulePrefs,
    ] = await Promise.all([
      this.getIdentification(activeProfileId),
      physicalRepository.listWeights(activeProfileId),
      physicalRepository.listBloodPressures(activeProfileId),
      physicalRepository.listHeartRates(activeProfileId),
      this.listConditions(activeProfileId, { includeArchived: true }),
      this.listMedicalHistory(activeProfileId),
      this.listAllergies(activeProfileId),
      this.listFamilyHistory(activeProfileId),
      medicationsRepository.listMedications(activeProfileId),
      appointmentsRepository.listDoctors(activeProfileId),
      appointmentsRepository.listLocations(activeProfileId),
      appointmentsRepository.listAppointments(activeProfileId, {
        order: 'desc',
      }),
      examsRepository.listExams(activeProfileId),
      journalRepository.listEntries(activeProfileId),
      this.listClinicalNotes(activeProfileId),
      documentsRepository.listVaccines(activeProfileId),
      documentsRepository.listHealthPlans(activeProfileId),
      menstrualRepository.listCycles(activeProfileId),
      specializedRepository.listAllRecordsForProfile(activeProfileId),
      profilesRepository.listModulesForProfile(activeProfileId),
    ]);

    const timestamps: string[] = [];
    if (identification?.updated_at) timestamps.push(identification.updated_at);
    for (const c of conditions) timestamps.push(c.updated_at);
    for (const h of medicalHistory) timestamps.push(h.updated_at);
    for (const a of allergies) timestamps.push(a.updated_at);
    for (const f of familyHistory) timestamps.push(f.updated_at);
    for (const n of clinicalNotes) timestamps.push(n.updated_at);
    for (const v of vaccines) timestamps.push(v.updated_at);
    for (const p of healthPlans) timestamps.push(p.updated_at);

    timestamps.sort((a, b) => new Date(b).getTime() - new Date(a).getTime());

    return {
      profileId: activeProfileId,
      profileName: profileMeta?.name ?? 'Meu perfil',
      relationshipLabel: profileMeta?.relationship_label ?? null,
      identification,
      latestWeight: weights[0] ?? null,
      latestBloodPressure: bloodPressures[0] ?? null,
      latestHeartRate: heartRates[0] ?? null,
      conditions,
      medicalHistory,
      allergies,
      familyHistory,
      medications,
      doctors,
      locations,
      appointments,
      exams,
      journalEntries,
      clinicalNotes,
      vaccines,
      healthPlans,
      menstrualCycles,
      specializedRecords,
      enabledModuleKeys: modulePrefs
        .filter((m) => m.enabled)
        .map((m) => m.module_key),
      lastUpdatedAt: timestamps[0] ?? null,
    };
  },
};
