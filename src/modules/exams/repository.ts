import { db } from '../../core/database/connection';
import { attachmentStorage } from '../../core/storage/attachmentStorage';
import { validateAttachmentFile } from '../../core/storage/attachmentValidation';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import type { Exam, ExamAttachment, ExamStatus, ExamWithDetails } from './types';

type RawExamRow = Omit<ExamWithDetails, 'attachments'>;

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const examsRepository = {
  async listExams(profileId?: string): Promise<ExamWithDetails[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const [exams, attachments] = await Promise.all([
      db.query<RawExamRow>(
        `SELECT
          e.*,
          d.name AS doctor_name,
          l.name AS location_name,
          a.title AS appointment_title
        FROM exams e
        LEFT JOIN doctors d ON e.doctor_id = d.id AND d.deleted_at IS NULL
        LEFT JOIN locations l ON e.location_id = l.id AND l.deleted_at IS NULL
        LEFT JOIN appointments a ON e.appointment_id = a.id AND a.deleted_at IS NULL
        WHERE e.deleted_at IS NULL AND e.profile_id = ?
        ORDER BY COALESCE(e.performed_at, e.requested_at, e.created_at) DESC;`,
        [activeProfileId]
      ),
      db.query<ExamAttachment>(
        `SELECT * FROM attachments
         WHERE entity_type = 'exam' AND profile_id = ? AND deleted_at IS NULL
         ORDER BY created_at ASC;`,
        [activeProfileId]
      ),
    ]);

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
  },

  async getById(id: string, profileId?: string): Promise<ExamWithDetails | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawExamRow>(
      `SELECT
        e.*,
        d.name AS doctor_name,
        l.name AS location_name,
        a.title AS appointment_title
      FROM exams e
      LEFT JOIN doctors d ON e.doctor_id = d.id AND d.deleted_at IS NULL
      LEFT JOIN locations l ON e.location_id = l.id AND l.deleted_at IS NULL
      LEFT JOIN appointments a ON e.appointment_id = a.id AND a.deleted_at IS NULL
      WHERE e.id = ? AND e.profile_id = ? AND e.deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    if (!rows[0]) return null;

    const attachments = await db.query<ExamAttachment>(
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

    await db.run(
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

    for (const file of files) {
      await this.addAttachment(id, file, activeProfileId);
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
    await db.run(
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
        nowIso(),
        id,
        activeProfileId,
      ]
    );

    for (const file of newFiles) {
      await this.addAttachment(id, file, activeProfileId);
    }
  },

  async addAttachment(
    examId: string,
    file: File,
    profileId?: string
  ): Promise<ExamAttachment> {
    const validation = validateAttachmentFile(file);
    if (!validation.valid) {
      throw new Error(
        validation.error ?? 'Formato ou tamanho de anexo não suportado.'
      );
    }

    const now = nowIso();
    const attId = generateId();
    const activeProfileId = await resolveProfileId(profileId);
    const storageKey = `exam_${examId}_${attId}`;

    await attachmentStorage.saveFile(storageKey, file);

    await db.run(
      `INSERT INTO attachments (
        id, profile_id, entity_type, entity_id, file_name, mime_type, file_path, file_size, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        attId,
        activeProfileId,
        'exam',
        examId,
        file.name,
        file.type || 'application/octet-stream',
        storageKey,
        file.size,
        now,
        now,
      ]
    );

    return {
      id: attId,
      entity_type: 'exam',
      entity_id: examId,
      file_name: file.name,
      mime_type: file.type || 'application/octet-stream',
      file_path: storageKey,
      file_size: file.size,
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
    await db.run(
      'UPDATE attachments SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ?;',
      [now, now, attachment.id, activeProfileId]
    );
    await attachmentStorage.deleteFile(attachment.file_path);
  },

  async deleteAttachment(
    attachment: ExamAttachment,
    profileId?: string
  ): Promise<void> {
    await this.removeAttachment(attachment, profileId);
  },

  async delete(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    const exam = await this.getById(id, activeProfileId);
    const now = nowIso();

    if (exam) {
      for (const att of exam.attachments) {
        await this.removeAttachment(att, activeProfileId);
      }
    }

    await db.run(
      'UPDATE exams SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ?;',
      [now, now, id, activeProfileId]
    );
  },
};