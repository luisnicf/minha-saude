import { db } from '../../core/database/connection';
import { notificationService } from '../../core/notifications/notificationService';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import {
  assertOptionalRecordOwnedByProfile,
  assertRecordOwnedByProfile,
} from '../../shared/utils/profileScope';
import {
  isSosFrequency,
  normalizeMedicationInput,
  type Medication,
  type MedicationLog,
  type MedicationLogStatus,
  type TodayDoseItem,
} from './types';

interface RawMedicationRow {
  id: string;
  name: string;
  presentation?: string | null;
  dosage: string;
  route?: string | null;
  frequency: string;
  schedules: string;
  start_date: string;
  end_date?: string | null;
  doctor_id?: string | null;
  doctor_name?: string | null;
  is_active: number;
  notes?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

function parseSchedules(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String).sort() : [];
  } catch {
    return [];
  }
}

function mapMedication(row: RawMedicationRow): Medication {
  return {
    id: row.id,
    name: row.name,
    presentation: row.presentation,
    dosage: row.dosage,
    route: row.route,
    frequency: row.frequency,
    schedules: row.schedules,
    schedulesList: parseSchedules(row.schedules),
    start_date: row.start_date,
    end_date: row.end_date,
    doctor_id: row.doctor_id,
    doctor_name: row.doctor_name,
    is_active: Number(row.is_active) === 1,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

function getTodayDateString(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const medicationsRepository = {
  async listMedications(profileId?: string): Promise<Medication[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawMedicationRow>(
      `SELECT
        m.*,
        d.name AS doctor_name
      FROM medications m
      LEFT JOIN doctors d
        ON m.doctor_id = d.id
        AND d.profile_id = m.profile_id
      WHERE m.deleted_at IS NULL AND m.profile_id = ?
      ORDER BY m.is_active DESC, m.name ASC;`,
      [activeProfileId]
    );
    return rows.map(mapMedication);
  },

  async getById(id: string, profileId?: string): Promise<Medication | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<RawMedicationRow>(
      `SELECT
        m.*,
        d.name AS doctor_name
      FROM medications m
      LEFT JOIN doctors d
        ON m.doctor_id = d.id
        AND d.profile_id = m.profile_id
      WHERE m.id = ? AND m.profile_id = ? AND m.deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    return rows[0] ? mapMedication(rows[0]) : null;
  },

  async create(data: {
    name: string;
    presentation?: string;
    dosage: string;
    route?: string;
    frequency: string;
    schedules: string[];
    start_date: string;
    end_date?: string | null;
    doctor_id?: string | null;
    is_active: boolean;
    notes?: string;
    profile_id?: string;
  }): Promise<Medication> {
    const now = nowIso();
    const id = generateId();
    const activeProfileId = await resolveProfileId(data.profile_id);
    await assertOptionalRecordOwnedByProfile('doctors', data.doctor_id, activeProfileId);
    const normalized = normalizeMedicationInput(data);
    const cleanSchedules = normalized.schedules;
    const schedulesJson = JSON.stringify(cleanSchedules);

    await db.run(
      `INSERT INTO medications (
        id, profile_id, name, presentation, dosage, route, frequency, schedules,
        start_date, end_date, doctor_id, is_active, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        id,
        activeProfileId,
        normalized.name,
        data.presentation?.trim() || null,
        normalized.dosage,
        data.route?.trim() || null,
        normalized.frequency,
        schedulesJson,
        normalized.start_date,
        normalized.end_date,
        data.doctor_id || null,
        data.is_active ? 1 : 0,
        data.notes?.trim() || null,
        now,
        now,
      ]
    );

    await notificationService.scheduleMedicationReminders({
      id,
      name: normalized.name,
      dosage: normalized.dosage,
      frequency: normalized.frequency,
      schedules: cleanSchedules,
      start_date: normalized.start_date,
      end_date: normalized.end_date,
      is_active: data.is_active,
    });

    return {
      id,
      name: normalized.name,
      presentation: data.presentation?.trim() || null,
      dosage: normalized.dosage,
      route: data.route?.trim() || null,
      frequency: normalized.frequency,
      schedules: schedulesJson,
      schedulesList: cleanSchedules,
      start_date: normalized.start_date,
      end_date: normalized.end_date,
      doctor_id: data.doctor_id || null,
      is_active: data.is_active,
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
      presentation?: string;
      dosage: string;
      route?: string;
      frequency: string;
      schedules: string[];
      start_date: string;
      end_date?: string | null;
      doctor_id?: string | null;
      is_active: boolean;
      notes?: string;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('medications', id, activeProfileId);
    await assertOptionalRecordOwnedByProfile('doctors', data.doctor_id, activeProfileId);
    const normalized = normalizeMedicationInput(data);
    const cleanSchedules = normalized.schedules;
    const schedulesJson = JSON.stringify(cleanSchedules);

    await db.run(
      `UPDATE medications SET
        name = ?,
        presentation = ?,
        dosage = ?,
        route = ?,
        frequency = ?,
        schedules = ?,
        start_date = ?,
        end_date = ?,
        doctor_id = ?,
        is_active = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        normalized.name,
        data.presentation?.trim() || null,
        normalized.dosage,
        data.route?.trim() || null,
        normalized.frequency,
        schedulesJson,
        normalized.start_date,
        normalized.end_date,
        data.doctor_id || null,
        data.is_active ? 1 : 0,
        data.notes?.trim() || null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );

    await notificationService.scheduleMedicationReminders({
      id,
      name: normalized.name,
      dosage: normalized.dosage,
      frequency: normalized.frequency,
      schedules: cleanSchedules,
      start_date: normalized.start_date,
      end_date: normalized.end_date,
      is_active: data.is_active,
    });
  },

  async toggleActive(id: string, isActive: boolean, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('medications', id, activeProfileId);
    await db.run(
      'UPDATE medications SET is_active = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [isActive ? 1 : 0, nowIso(), id, activeProfileId]
    );
    const med = await this.getById(id, activeProfileId);
    if (med) {
      await notificationService.scheduleMedicationReminders({
        id: med.id,
        name: med.name,
        dosage: med.dosage,
        frequency: med.frequency,
        schedules: med.schedulesList,
        start_date: med.start_date,
        end_date: med.end_date,
        is_active: isActive,
      });
    }
  },

  async delete(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('medications', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE medications SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
    await notificationService.cancelMedicationReminders(id);
  },

  // --- CONTROLE DE DOSES E HISTÓRICO ---
  async getTodayDoses(profileId?: string): Promise<TodayDoseItem[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const todayStr = getTodayDateString();
    const allMeds = await this.listMedications(activeProfileId);

    const activeToday = allMeds.filter((med) => {
      if (!med.is_active) return false;
      if (isSosFrequency(med.frequency)) return false;
      if (med.start_date && med.start_date > todayStr) return false;
      if (med.end_date && med.end_date < todayStr) return false;
      return med.schedulesList.length > 0;
    });

    const todayLogs = await db.query<MedicationLog>(
      `SELECT * FROM medication_logs
       WHERE deleted_at IS NULL AND profile_id = ? AND scheduled_for LIKE ?;`,
      [activeProfileId, `${todayStr}%`]
    );

    const logByKey = new Map<string, MedicationLog>();
    for (const log of todayLogs) {
      logByKey.set(`${log.medication_id}|${log.scheduled_for}`, log);
    }

    const slots: TodayDoseItem[] = [];
    for (const med of activeToday) {
      for (const time of med.schedulesList) {
        const scheduledFor = `${todayStr}T${time}:00`;
        const slotKey = `${med.id}|${scheduledFor}`;
        slots.push({
          slotKey,
          medication: med,
          time,
          scheduledForIso: scheduledFor,
          log: logByKey.get(slotKey) ?? null,
        });
      }
    }

    slots.sort((a, b) => a.time.localeCompare(b.time));
    return slots;
  },

  async logDose(data: {
    medication: Medication;
    scheduled_for: string;
    status: MedicationLogStatus;
    notes?: string;
    profile_id?: string;
  }): Promise<void> {
    const now = nowIso();
    const activeProfileId = await resolveProfileId(data.profile_id);
    await assertRecordOwnedByProfile('medications', data.medication.id, activeProfileId);
    const existing = await db.query<MedicationLog>(
      `SELECT * FROM medication_logs
       WHERE medication_id = ? AND scheduled_for = ? AND profile_id = ? AND deleted_at IS NULL
       LIMIT 1;`,
      [data.medication.id, data.scheduled_for, activeProfileId]
    );

    if (existing[0]) {
      await db.run(
        `UPDATE medication_logs SET
          status = ?,
          taken_at = ?,
          notes = ?,
          updated_at = ?
        WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
        [
          data.status,
          data.status === 'tomado' ? now : null,
          data.notes?.trim() || null,
          now,
          existing[0].id,
          activeProfileId,
        ]
      );
    } else {
      await db.run(
        `INSERT INTO medication_logs (
          id, profile_id, medication_id, scheduled_for, taken_at, status, notes,
          medication_name_snapshot, medication_dosage_snapshot,
          medication_frequency_snapshot, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
        [
          generateId(),
          activeProfileId,
          data.medication.id,
          data.scheduled_for,
          data.status === 'tomado' ? now : null,
          data.status,
          data.notes?.trim() || null,
          data.medication.name,
          data.medication.dosage,
          data.medication.frequency,
          now,
          now,
        ]
      );
    }

    if (data.status === 'adiado') {
      await notificationService.snoozeMedicationReminder(
        {
          id: data.medication.id,
          name: data.medication.name,
          dosage: data.medication.dosage,
        },
        15
      );
    }
  },

  async logSosDose(data: {
    medication: Medication;
    taken_at: string;
    notes?: string;
    profile_id?: string;
  }): Promise<void> {
    const now = nowIso();
    const activeProfileId = await resolveProfileId(data.profile_id);
    await assertRecordOwnedByProfile('medications', data.medication.id, activeProfileId);
    const trimmedNotes = data.notes?.trim();
    const formattedNotes = trimmedNotes
      ? `[SOS] ${trimmedNotes}`
      : '[SOS] Dose avulsa';

    await db.run(
      `INSERT INTO medication_logs (
        id, profile_id, medication_id, scheduled_for, taken_at, status, notes,
        medication_name_snapshot, medication_dosage_snapshot,
        medication_frequency_snapshot, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'tomado', ?, ?, ?, ?, ?, ?);`,
      [
        generateId(),
        activeProfileId,
        data.medication.id,
        data.taken_at,
        data.taken_at,
        formattedNotes,
        data.medication.name,
        data.medication.dosage,
        data.medication.frequency,
        now,
        now,
      ]
    );
  },

  async listLogs(limit = 60, profileId?: string): Promise<MedicationLog[]> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.query<MedicationLog>(
      `SELECT
        l.*,
        l.medication_name_snapshot AS medication_name,
        l.medication_dosage_snapshot AS medication_dosage,
        l.medication_frequency_snapshot AS medication_frequency
      FROM medication_logs l
      WHERE l.deleted_at IS NULL
        AND l.profile_id = ?
        AND EXISTS (
          SELECT 1 FROM medications owned_medication
          WHERE owned_medication.id = l.medication_id
            AND owned_medication.profile_id = l.profile_id
        )
      ORDER BY COALESCE(l.taken_at, l.scheduled_for) DESC
      LIMIT ?;`,
      [activeProfileId, limit]
    );
  },
};
