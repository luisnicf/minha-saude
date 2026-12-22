import { db, type TransactionClient } from '../../core/database/connection';
import { safeDeletePhysicalAttachments } from '../../core/storage/attachmentCleanupQueue';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { validateAttachmentFile } from '../../core/storage/attachmentValidation';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import type { Exam, ExamAttachment, ExamStatus, ExamWithDetails } from './types';

type RawExamRow = Omit<ExamWithDetails, 'attachments'>;

interface StagedExamAttachment {
  id: string;
  file_name: string;
  mime_type: string;
  file_path: string;
  file_size: number;
}

type ExamReferenceTable = 'doctors' | 'locations' | 'appointments';

async function assertExamReferenceBelongsToProfile(
  client: Pick<TransactionClient, 'query'>,
  table: ExamReferenceTable,
  id: string | null | undefined,
  profileId: string,
  allowArchived = false
): Promise<void> {
  if (!id) return;
  const rows = await client.query<{ id: string; deleted_at?: string | null }>(
    `SELECT id, deleted_at FROM ${table}
     WHERE id = ? AND profile_id = ? LIMIT 1;`,
    [id, profileId]
  );
  if (!rows[0] || (rows[0].deleted_at && !allowArchived)) {
    throw new Error(
      'O registro relacionado não foi encontrado ou pertence a outro perfil.'
    );
  }
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

async function stageFiles(
  examId: string,
  files: File[]
): Promise<StagedExamAttachment[]> {
  const staged: StagedExamAttachment[] = [];
  try {
    for (const file of files) {
      const validation = validateAttachmentFile(file);
      if (!validation.valid) {
        throw new Error(
          validation.error ?? 'Formato ou tamanho de anexo não suportado.'
        );
      }

      const id = generateId();
      const filePath = `exam_${examId}_${id}`;
      await attachmentStorage.saveFile(filePath, file);
      staged.push({
        id,
        file_name: file.name,
        mime_type: file.type || 'application/octet-stream',
        file_path: filePath,
        file_size: file.size,
      });
    }
    return staged;
  } catch (error) {
    return cleanupStagedFiles(
      staged.map((attachment) => attachment.file_path),
      error
    );
  }
}

async function insertStagedAttachments(
  tx: TransactionClient,
  examId: string,
  profileId: string,
  staged: StagedExamAttachment[],
  now: string
): Promise<void> {
  for (const attachment of staged) {
    await tx.run(
      `INSERT INTO attachments (
        id, profile_id, entity_type, entity_id, file_name, mime_type,
        file_path, file_size, created_at, updated_at
      ) VALUES (?, ?, 'exam', ?, ?, ?, ?, ?, ?, ?);`,
      [
        attachment.id,
        profileId,
        examId,
        attachment.file_name,
        attachment.mime_type,
        attachment.file_path,
        attachment.file_size,
        now,
        now,
      ]
    );
  }
}

async function cleanupStagedFiles(
  filePaths: string[],
  originalError: unknown
): Promise<never> {
  try {
    const cleanup = await safeDeletePhysicalAttachments(filePaths);
    if (cleanup.failed.length > 0) {
      throw new Error(
        `Não foi possível remover todos os anexos temporários: ${cleanup.failed.join(', ')}`
      );
    }
  } catch (cleanupError) {
    throw new AggregateError(
      [originalError, cleanupError],
      'A operação de exame falhou e a limpeza dos arquivos temporários também apresentou erro.'
    );
  }
  throw originalError;
}

async function cleanupRemovedFiles(filePaths: string[]): Promise<void> {
  const cleanup = await safeDeletePhysicalAttachments(filePaths);
  if (cleanup.failed.length > 0) {
    console.error(
      'Anexos de exame aguardam limpeza recuperável:',
      cleanup.failed
    );
  }
}

export const examsRepository = {
  async listExams(profileId?: string): Promise<ExamWithDetails[]> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.readSnapshot(async (tx) => {
      const exams = await tx.query<RawExamRow>(
        `SELECT
          e.*,
          d.name AS doctor_name,
          l.name AS location_name,
          a.title AS appointment_title
        FROM exams e
        LEFT JOIN doctors d
          ON e.doctor_id = d.id AND d.profile_id = e.profile_id
        LEFT JOIN locations l
          ON e.location_id = l.id AND l.profile_id = e.profile_id
        LEFT JOIN appointments a
          ON e.appointment_id = a.id AND a.profile_id = e.profile_id
        WHERE e.deleted_at IS NULL AND e.profile_id = ?
        ORDER BY COALESCE(e.performed_at, e.requested_at, e.created_at) DESC;`,
        [activeProfileId]
      );
      const attachments = await tx.query<ExamAttachment>(
        `SELECT * FROM attachments
         WHERE entity_type = 'exam' AND profile_id = ? AND deleted_at IS NULL
         ORDER BY created_at ASC;`,
        [activeProfileId]
      );

      const byExamId = new Map<string, ExamAttachment[]>();
      for (const att of attachments) {
        const list = byExamId.get(att.entity_id) ?? [];
        list.push({ ...att, file_size: Number(att.file_size) });
        byExamId.set(att.entity_id, list);
      }

      return exams.map((exam) => ({
        ...exam,
        attachments: byExamId.get(exam.id) ?? [],
      }));
    });
  },

  async getById(id: string, profileId?: string): Promise<ExamWithDetails | null> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.readSnapshot(async (tx) => {
      const rows = await tx.query<RawExamRow>(
        `SELECT
        e.*,
        d.name AS doctor_name,
        l.name AS location_name,
        a.title AS appointment_title
      FROM exams e
      LEFT JOIN doctors d
        ON e.doctor_id = d.id AND d.profile_id = e.profile_id
      LEFT JOIN locations l
        ON e.location_id = l.id AND l.profile_id = e.profile_id
      LEFT JOIN appointments a
        ON e.appointment_id = a.id AND a.profile_id = e.profile_id
      WHERE e.id = ? AND e.profile_id = ? AND e.deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      if (!rows[0]) return null;

      const attachments = await tx.query<ExamAttachment>(
        `SELECT * FROM attachments
       WHERE entity_type = 'exam' AND entity_id = ? AND profile_id = ? AND deleted_at IS NULL
       ORDER BY created_at ASC;`,
        [id, activeProfileId]
      );

      return {
        ...rows[0],
        attachments: attachments.map((att) => ({
          ...att,
          file_size: Number(att.file_size),
        })),
      };
    });
  },

  async create(
    data: {
      name: string;
      category?: string;
      requested_at?: string | null;
      performed_at?: string | null;
      location_id?: string | null;
      doctor_id?: string | null;
      appointment_id?: string | null;
      status: ExamStatus;
      notes?: string;
      profile_id?: string;
    },
    files: File[] = []
  ): Promise<Exam> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);
    const staged = await stageFiles(id, files);

    try {
      await db.transaction(async (tx) => {
        await assertExamReferenceBelongsToProfile(
          tx,
          'doctors',
          data.doctor_id,
          activeProfileId
        );
        await assertExamReferenceBelongsToProfile(
          tx,
          'locations',
          data.location_id,
          activeProfileId
        );
        await assertExamReferenceBelongsToProfile(
          tx,
          'appointments',
          data.appointment_id,
          activeProfileId
        );
        await tx.run(
          `INSERT INTO exams (
        id, profile_id, name, category, requested_at, performed_at, location_id,
        doctor_id, appointment_id, status, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
          [
            id,
            activeProfileId,
            data.name.trim(),
            data.category?.trim() || null,
            data.requested_at || null,
            data.performed_at || null,
            data.location_id || null,
            data.doctor_id || null,
            data.appointment_id || null,
            data.status,
            data.notes?.trim() || null,
            now,
            now,
          ]
        );
        await insertStagedAttachments(
          tx,
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      return cleanupStagedFiles(
        staged.map((attachment) => attachment.file_path),
        error
      );
    }

    return {
      id,
      name: data.name.trim(),
      category: data.category?.trim() || null,
      requested_at: data.requested_at || null,
      performed_at: data.performed_at || null,
      location_id: data.location_id || null,
      doctor_id: data.doctor_id || null,
      appointment_id: data.appointment_id || null,
      status: data.status,
      notes: data.notes?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async update(
    id: string,
    data: {
      name: string;
      category?: string;
      requested_at?: string | null;
      performed_at?: string | null;
      location_id?: string | null;
      doctor_id?: string | null;
      appointment_id?: string | null;
      status: ExamStatus;
      notes?: string;
    },
    newFiles: File[] = [],
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    const staged = await stageFiles(id, newFiles);

    try {
      await db.transaction(async (tx) => {
        const existingRows = await tx.query<{
          id: string;
          doctor_id?: string | null;
          location_id?: string | null;
          appointment_id?: string | null;
        }>(
          `SELECT id, doctor_id, location_id, appointment_id FROM exams
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [id, activeProfileId]
        );
        const existing = existingRows[0];
        if (!existing) {
          throw new Error('Exame não encontrado neste perfil.');
        }

        await assertExamReferenceBelongsToProfile(
          tx,
          'doctors',
          data.doctor_id,
          activeProfileId,
          data.doctor_id === existing.doctor_id
        );
        await assertExamReferenceBelongsToProfile(
          tx,
          'locations',
          data.location_id,
          activeProfileId,
          data.location_id === existing.location_id
        );
        await assertExamReferenceBelongsToProfile(
          tx,
          'appointments',
          data.appointment_id,
          activeProfileId,
          data.appointment_id === existing.appointment_id
        );

        await tx.run(
          `UPDATE exams SET
        name = ?,
        category = ?,
        requested_at = ?,
        performed_at = ?,
        location_id = ?,
        doctor_id = ?,
        appointment_id = ?,
        status = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [
            data.name.trim(),
            data.category?.trim() || null,
            data.requested_at || null,
            data.performed_at || null,
            data.location_id || null,
            data.doctor_id || null,
            data.appointment_id || null,
            data.status,
            data.notes?.trim() || null,
            now,
            id,
            activeProfileId,
          ]
        );
        await insertStagedAttachments(
          tx,
          id,
          activeProfileId,
          staged,
          now
        );
      });
    } catch (error) {
      return cleanupStagedFiles(
        staged.map((attachment) => attachment.file_path),
        error
      );
    }
  },

  async addAttachment(
    examId: string,
    file: File,
    profileId?: string
  ): Promise<ExamAttachment> {
    const now = nowIso();
    const activeProfileId = await resolveProfileId(profileId);
    const [staged] = await stageFiles(examId, [file]);

    try {
      await db.transaction(async (tx) => {
        const exam = await tx.query<{ id: string }>(
          `SELECT id FROM exams
           WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
          [examId, activeProfileId]
        );
        if (!exam[0]) {
          throw new Error('Exame não encontrado neste perfil.');
        }
        await insertStagedAttachments(
          tx,
          examId,
          activeProfileId,
          [staged],
          now
        );
      });
    } catch (error) {
      return cleanupStagedFiles([staged.file_path], error);
    }

    return {
      id: staged.id,
      entity_type: 'exam',
      entity_id: examId,
      file_name: staged.file_name,
      mime_type: staged.mime_type,
      file_path: staged.file_path,
      file_size: staged.file_size,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
  },

  async removeAttachment(
    attachment: ExamAttachment,
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let filePath: string | null = null;
    await db.transaction(async (tx) => {
      const existing = await tx.query<{ file_path: string }>(
        `SELECT a.file_path FROM attachments a
         INNER JOIN exams e
           ON e.id = a.entity_id
          AND e.profile_id = a.profile_id
          AND e.deleted_at IS NULL
         WHERE a.id = ? AND a.entity_type = 'exam'
           AND a.profile_id = ? AND a.deleted_at IS NULL;`,
        [attachment.id, activeProfileId]
      );
      if (!existing[0]) return;

      filePath = existing[0].file_path;
      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND entity_type = 'exam'
           AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, attachment.id, activeProfileId]
      );
    });

    if (filePath) {
      await cleanupRemovedFiles([filePath]);
    }
  },

  async deleteAttachment(
    attachment: ExamAttachment,
    profileId?: string
  ): Promise<void> {
    await this.removeAttachment(attachment, profileId);
  },

  async delete(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = nowIso();
    let filePaths: string[] = [];

    await db.transaction(async (tx) => {
      const exam = await tx.query<{ id: string }>(
        `SELECT id FROM exams
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [id, activeProfileId]
      );
      if (!exam[0]) return;

      filePaths = (
        await tx.query<{ file_path: string }>(
          `SELECT file_path FROM attachments
           WHERE entity_type = 'exam' AND entity_id = ?
             AND profile_id = ? AND deleted_at IS NULL;`,
          [id, activeProfileId]
        )
      )
        .map((attachment) => attachment.file_path)
        .filter(Boolean);

      await tx.run(
        `UPDATE attachments SET deleted_at = ?, updated_at = ?
         WHERE entity_type = 'exam' AND entity_id = ?
           AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );
      await tx.run(
        `UPDATE exams SET deleted_at = ?, updated_at = ?
         WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [now, now, id, activeProfileId]
      );
    });

    await cleanupRemovedFiles(filePaths);
  },
};