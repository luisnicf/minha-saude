import { db, type TransactionClient } from '../../core/database/connection';
import { safeDeletePhysicalAttachments } from '../../core/storage/attachmentCleanupQueue';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { validateAttachmentFile } from '../../core/storage/attachmentValidation';
import { generateId, nowIso } from '../../shared/utils/id';
import type { ExamAttachment } from '../exams/types';
import { profilesRepository } from '../profile/repository';

export interface VaccineRecord {
  id: string;
  profile_id: string;
  name: string;
  applied_at: string;
  dose_number?: number | null;
  total_doses?: number | null;
  manufacturer?: string | null;
  location_name?: string | null;
  lot_number?: string | null;
  next_dose_date?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  attachments: ExamAttachment[];
}

export interface HealthPlanRecord {
  id: string;
  profile_id: string;
  operator_name: string;
  membership_number: string;
  plan_type?: string | null;
  holder_name?: string | null;
  dependents?: string | null;
  contracted_at?: string | null;
  valid_until?: string | null;
  support_phone?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
  attachments: ExamAttachment[];
}

type VaccineRow = Omit<VaccineRecord, 'attachments'>;
type HealthPlanRow = Omit<HealthPlanRecord, 'attachments'>;

interface StagedAttachment {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  storageKey: string;
  fileSize: number;
}

function cleanText(value?: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || (await profilesRepository.getActiveProfileId());
}

async function stageFiles(
  entityType: 'vaccine' | 'health_plan',
  entityId: string,
  files: File[]
): Promise<StagedAttachment[]> {
  if (files.length === 0) return [];
  const staged: StagedAttachment[] = [];
  try {
    for (const file of files) {
      const validation = validateAttachmentFile(file);
      if (!validation.valid) {
        throw new Error(validation.error ?? 'Arquivo anexo inválido.');
      }
      const attachmentId = generateId();
      const storageKey = `${entityType}/${entityId}/${attachmentId}-${file.name}`;
      await attachmentStorage.saveFile(storageKey, file);
      staged.push({
        attachmentId,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        storageKey,
        fileSize: file.size,
      });
    }
    return staged;
  } catch (error) {
    if (staged.length > 0) {
      await safeDeletePhysicalAttachments(staged.map((s) => s.storageKey));
    }
    throw error;
  }
}

async function insertStagedAttachments(
  tx: TransactionClient,
  entityType: 'vaccine' | 'health_plan',
  entityId: string,
  profileId: string,
  staged: StagedAttachment[],
  now: string
): Promise<void> {
  for (const s of staged) {
    await tx.run(
      `INSERT INTO attachments (
        id, profile_id, entity_type, entity_id, file_name, mime_type,
        file_path, file_size, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        s.attachmentId,
        profileId,
        entityType,
        entityId,
        s.fileName,
        s.mimeType,
        s.storageKey,
        s.fileSize,
        now,
        now,
      ]
    );
  }
}

async function safeDeleteFiles(paths: string[]): Promise<void> {
  if (paths.length > 0) {
    await safeDeletePhysicalAttachments(paths);
  }
}

async function loadAttachmentsByEntityIds(
  entityType: 'vaccine' | 'health_plan',
  entityIds: string[],
  profileId: string
): Promise<Map<string, ExamAttachment[]>> {
  const map = new Map<string, ExamAttachment[]>();
  if (entityIds.length === 0) return map;
  const placeholders = entityIds.map(() => '?').join(', ');
  const rows = await db.query<ExamAttachment>(
    `SELECT * FROM attachments
     WHERE entity_type = ? AND profile_id = ? AND entity_id IN (${placeholders}) AND deleted_at IS NULL
     ORDER BY created_at DESC;`,
    [entityType, profileId, ...entityIds]
  );
  for (const row of rows) {
    const list = map.get(row.entity_id) ?? [];
    list.push(row);
    map.set(row.entity_id, list);
  }
  return map;
}

export const documentsRepository = {
  // --- CARTEIRA DE VACINAÇÃO ---
  async listVaccines(profileId?: string): Promise<VaccineRecord[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<VaccineRow>(
      `SELECT * FROM vaccines
       WHERE profile_id = ? AND deleted_at IS NULL
       ORDER BY applied_at DESC, created_at DESC;`,
      [activeProfileId]
    );
    const attMap = await loadAttachmentsByEntityIds(
      'vaccine',
      rows.map((r) => r.id),
      activeProfileId
    );
    return rows.map((row) => ({
      ...row,
      attachments: attMap.get(row.id) ?? [],
    }));
  },

  async createVaccine(
    data: {
      profile_id?: string;
      name: string;
      applied_at: string;
      dose_number?: number | null;
      total_doses?: number | null;
      manufacturer?: string | null;
      location_name?: string | null;
      lot_number?: string | null;
      next_dose_date?: string | null;
      notes?: string | null;
    },
    files: File[] = []
  ): Promise<VaccineRecord> {
    const name = data.name.trim();
    if (!name) throw new Error('Informe o nome da vacina.');
    const appliedAt = data.applied_at.trim();
    if (!appliedAt) throw new Error('Informe a data de aplicação da vacina.');
    if (
      data.dose_number !== null &&
      data.dose_number !== undefined &&
      data.dose_number < 1
    ) {
      throw new Error('O número da dose deve ser maior ou igual a 1.');
    }
    if (
      data.total_doses !== null &&
      data.total_doses !== undefined &&
      data.total_doses < 1
    ) {
      throw new Error('A quantidade total de doses deve ser maior ou igual a 1.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const id = generateId();
    const now = nowIso();
    const staged = await stageFiles('vaccine', id, files);

    try {
      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO vaccines (
            id, profile_id, name, applied_at, dose_number, total_doses,
            manufacturer, location_name, lot_number, next_dose_date, notes,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            id,
            activeProfileId,
            name,
            appliedAt,
            data.dose_number ?? null,
            data.total_doses ?? null,
            cleanText(data.manufacturer),
            cleanText(data.location_name),
            cleanText(data.lot_number),
            cleanText(data.next_dose_date),
            cleanText(data.notes),
            now,
            now,
          ]
        );
        await insertStagedAttachments(
          tx,
          'vaccine',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeleteFiles(staged.map((s) => s.storageKey));
      }
      throw error;
    }

    const list = await this.listVaccines(activeProfileId);
    const created = list.find((v) => v.id === id);
    if (!created) throw new Error('Falha ao localizar o registro da vacina.');
    return created;
  },

  async updateVaccine(
    id: string,
    data: {
      profile_id?: string;
      name: string;
      applied_at: string;
      dose_number?: number | null;
      total_doses?: number | null;
      manufacturer?: string | null;
      location_name?: string | null;
      lot_number?: string | null;
      next_dose_date?: string | null;
      notes?: string | null;
    },
    newFiles: File[] = []
  ): Promise<void> {
    const name = data.name.trim();
    if (!name) throw new Error('Informe o nome da vacina.');
    const appliedAt = data.applied_at.trim();
    if (!appliedAt) throw new Error('Informe a data de aplicação da vacina.');

    const activeProfileId = await resolveProfileId(data.profile_id);
    const existing = await db.query<{ id: string }>(
      `SELECT id FROM vaccines WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!existing[0]) {
      throw new Error('Registro de vacina não encontrado neste perfil.');
    }

    const now = nowIso();
    const staged = await stageFiles('vaccine', id, newFiles);

    try {
      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE vaccines SET
            name = ?, applied_at = ?, dose_number = ?, total_doses = ?,
            manufacturer = ?, location_name = ?, lot_number = ?, next_dose_date = ?,
            notes = ?, updated_at = ?
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [
            name,
            appliedAt,
            data.dose_number ?? null,
            data.total_doses ?? null,
            cleanText(data.manufacturer),
            cleanText(data.location_name),
            cleanText(data.lot_number),
            cleanText(data.next_dose_date),
            cleanText(data.notes),
            now,
            id,
            activeProfileId,
          ]
        );
        await insertStagedAttachments(
          tx,
          'vaccine',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeleteFiles(staged.map((s) => s.storageKey));
      }
      throw error;
    }
  },

  async deleteVaccine(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let pathsToClean: string[] = [];

    await db.transaction(async (tx) => {
      const atts = await tx.query<{ file_path: string }>(
        `SELECT file_path FROM attachments
         WHERE entity_type = 'vaccine' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      pathsToClean = atts.map((a) => a.file_path);

      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE entity_type = 'vaccine' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );
      await tx.run(
        `UPDATE vaccines SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );
    });

    if (pathsToClean.length > 0) {
      await safeDeleteFiles(pathsToClean);
    }
  },

  // --- PLANO DE SAÚDE ---
  async listHealthPlans(profileId?: string): Promise<HealthPlanRecord[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<HealthPlanRow>(
      `SELECT * FROM health_plans
       WHERE profile_id = ? AND deleted_at IS NULL
       ORDER BY created_at DESC;`,
      [activeProfileId]
    );
    const attMap = await loadAttachmentsByEntityIds(
      'health_plan',
      rows.map((r) => r.id),
      activeProfileId
    );
    return rows.map((row) => ({
      ...row,
      attachments: attMap.get(row.id) ?? [],
    }));
  },

  async createHealthPlan(
    data: {
      profile_id?: string;
      operator_name: string;
      membership_number: string;
      plan_type?: string | null;
      holder_name?: string | null;
      dependents?: string | null;
      contracted_at?: string | null;
      valid_until?: string | null;
      support_phone?: string | null;
      notes?: string | null;
    },
    files: File[] = []
  ): Promise<HealthPlanRecord> {
    const operatorName = data.operator_name.trim();
    if (!operatorName) throw new Error('Informe o nome da operadora do plano.');
    const membershipNumber = data.membership_number.trim();
    if (!membershipNumber) {
      throw new Error('Informe o número de identificação ou matrícula.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const id = generateId();
    const now = nowIso();
    const staged = await stageFiles('health_plan', id, files);

    try {
      await db.transaction(async (tx) => {
        await tx.run(
          `INSERT INTO health_plans (
            id, profile_id, operator_name, membership_number, plan_type,
            holder_name, dependents, contracted_at, valid_until, support_phone,
            notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            id,
            activeProfileId,
            operatorName,
            membershipNumber,
            cleanText(data.plan_type),
            cleanText(data.holder_name),
            cleanText(data.dependents),
            cleanText(data.contracted_at),
            cleanText(data.valid_until),
            cleanText(data.support_phone),
            cleanText(data.notes),
            now,
            now,
          ]
        );
        await insertStagedAttachments(
          tx,
          'health_plan',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeleteFiles(staged.map((s) => s.storageKey));
      }
      throw error;
    }

    const list = await this.listHealthPlans(activeProfileId);
    const created = list.find((p) => p.id === id);
    if (!created) throw new Error('Falha ao localizar o plano de saúde salvo.');
    return created;
  },

  async updateHealthPlan(
    id: string,
    data: {
      profile_id?: string;
      operator_name: string;
      membership_number: string;
      plan_type?: string | null;
      holder_name?: string | null;
      dependents?: string | null;
      contracted_at?: string | null;
      valid_until?: string | null;
      support_phone?: string | null;
      notes?: string | null;
    },
    newFiles: File[] = []
  ): Promise<void> {
    const operatorName = data.operator_name.trim();
    if (!operatorName) throw new Error('Informe o nome da operadora do plano.');
    const membershipNumber = data.membership_number.trim();
    if (!membershipNumber) {
      throw new Error('Informe o número de identificação ou matrícula.');
    }

    const activeProfileId = await resolveProfileId(data.profile_id);
    const existing = await db.query<{ id: string }>(
      `SELECT id FROM health_plans WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!existing[0]) {
      throw new Error('Plano de saúde não encontrado neste perfil.');
    }

    const now = nowIso();
    const staged = await stageFiles('health_plan', id, newFiles);

    try {
      await db.transaction(async (tx) => {
        await tx.run(
          `UPDATE health_plans SET
            operator_name = ?, membership_number = ?, plan_type = ?,
            holder_name = ?, dependents = ?, contracted_at = ?, valid_until = ?,
            support_phone = ?, notes = ?, updated_at = ?
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [
            operatorName,
            membershipNumber,
            cleanText(data.plan_type),
            cleanText(data.holder_name),
            cleanText(data.dependents),
            cleanText(data.contracted_at),
            cleanText(data.valid_until),
            cleanText(data.support_phone),
            cleanText(data.notes),
            now,
            id,
            activeProfileId,
          ]
        );
        await insertStagedAttachments(
          tx,
          'health_plan',
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      if (staged.length > 0) {
        await safeDeleteFiles(staged.map((s) => s.storageKey));
      }
      throw error;
    }
  },

  async deleteHealthPlan(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let pathsToClean: string[] = [];

    await db.transaction(async (tx) => {
      const atts = await tx.query<{ file_path: string }>(
        `SELECT file_path FROM attachments
         WHERE entity_type = 'health_plan' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      pathsToClean = atts.map((a) => a.file_path);

      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE entity_type = 'health_plan' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );
      await tx.run(
        `UPDATE health_plans SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );
    });

    if (pathsToClean.length > 0) {
      await safeDeleteFiles(pathsToClean);
    }
  },
};
