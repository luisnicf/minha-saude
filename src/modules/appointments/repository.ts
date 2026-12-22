import { db } from '../../core/database/connection';
import { notificationService } from '../../core/notifications/notificationService';
import { generateId, nowIso } from '../../shared/utils/id';
import { profilesRepository } from '../profile/repository';
import {
  assertOptionalRecordOwnedByProfile,
  assertRecordOwnedByProfile,
} from '../../shared/utils/profileScope';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentWithDetails,
  Doctor,
  Location,
  LocationType,
} from './types';

async function resolveProfileId(profileId?: string): Promise<string> {
  return profileId || profilesRepository.getActiveProfileId();
}

export const appointmentsRepository = {
  // --- PROFISSIONAIS ---
  async listDoctors(profileId?: string): Promise<Doctor[]> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.query<Doctor>(
      'SELECT * FROM doctors WHERE deleted_at IS NULL AND profile_id = ? ORDER BY name ASC;',
      [activeProfileId]
    );
  },

  async createDoctor(data: {
    name: string;
    specialty?: string;
    phone?: string;
    notes?: string;
    profile_id?: string;
  }): Promise<Doctor> {
    const now = nowIso();
    const activeProfileId = await resolveProfileId(data.profile_id);
    const doctor: Doctor = {
      id: generateId(),
      name: data.name.trim(),
      specialty: data.specialty?.trim() || null,
      phone: data.phone?.trim() || null,
      notes: data.notes?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    await db.run(
      `INSERT INTO doctors (id, profile_id, name, specialty, phone, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        doctor.id,
        activeProfileId,
        doctor.name,
        doctor.specialty,
        doctor.phone,
        doctor.notes,
        doctor.created_at,
        doctor.updated_at,
      ]
    );

    return doctor;
  },

  async updateDoctor(
    id: string,
    data: {
      name: string;
      specialty?: string;
      phone?: string;
      notes?: string;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('doctors', id, activeProfileId);
    await db.run(
      `UPDATE doctors
       SET name = ?, specialty = ?, phone = ?, notes = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.name.trim(),
        data.specialty?.trim() || null,
        data.phone?.trim() || null,
        data.notes?.trim() || null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async deleteDoctor(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('doctors', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE doctors SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },

  // --- ESTABELECIMENTOS ---
  async listLocations(profileId?: string): Promise<Location[]> {
    const activeProfileId = await resolveProfileId(profileId);
    return db.query<Location>(
      'SELECT * FROM locations WHERE deleted_at IS NULL AND profile_id = ? ORDER BY name ASC;',
      [activeProfileId]
    );
  },

  async createLocation(data: {
    name: string;
    type: LocationType;
    address?: string;
    phone?: string;
    profile_id?: string;
  }): Promise<Location> {
    const now = nowIso();
    const activeProfileId = await resolveProfileId(data.profile_id);
    const location: Location = {
      id: generateId(),
      name: data.name.trim(),
      type: data.type,
      address: data.address?.trim() || null,
      phone: data.phone?.trim() || null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    await db.run(
      `INSERT INTO locations (id, profile_id, name, type, address, phone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        location.id,
        activeProfileId,
        location.name,
        location.type,
        location.address,
        location.phone,
        location.created_at,
        location.updated_at,
      ]
    );

    return location;
  },

  async updateLocation(
    id: string,
    data: {
      name: string;
      type: LocationType;
      address?: string;
      phone?: string;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('locations', id, activeProfileId);
    await db.run(
      `UPDATE locations
       SET name = ?, type = ?, address = ?, phone = ?, updated_at = ?
       WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.name.trim(),
        data.type,
        data.address?.trim() || null,
        data.phone?.trim() || null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );
  },

  async deleteLocation(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('locations', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE locations SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
  },

  // --- CONSULTAS ---
  async listAppointments(
    profileId?: string,
    options?: { order?: 'asc' | 'desc' }
  ): Promise<AppointmentWithDetails[]> {
    const activeProfileId = await resolveProfileId(profileId);
    const direction = options?.order === 'desc' ? 'DESC' : 'ASC';
    return db.query<AppointmentWithDetails>(
      `SELECT
        a.*,
        d.name AS doctor_name,
        d.specialty AS doctor_specialty,
        d.phone AS doctor_phone,
        l.name AS location_name,
        l.address AS location_address,
        p.title AS parent_title
      FROM appointments a
      LEFT JOIN doctors d
        ON a.doctor_id = d.id
        AND d.profile_id = a.profile_id
      LEFT JOIN locations l
        ON a.location_id = l.id
        AND l.profile_id = a.profile_id
      LEFT JOIN appointments p
        ON a.parent_appointment_id = p.id
        AND p.profile_id = a.profile_id
        AND p.deleted_at IS NULL
      WHERE a.deleted_at IS NULL AND a.profile_id = ?
      ORDER BY a.date_time ${direction};`,
      [activeProfileId]
    );
  },

  async getAppointmentById(id: string, profileId?: string): Promise<AppointmentWithDetails | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const rows = await db.query<AppointmentWithDetails>(
      `SELECT
        a.*,
        d.name AS doctor_name,
        d.specialty AS doctor_specialty,
        d.phone AS doctor_phone,
        l.name AS location_name,
        l.address AS location_address,
        p.title AS parent_title
      FROM appointments a
      LEFT JOIN doctors d
        ON a.doctor_id = d.id
        AND d.profile_id = a.profile_id
      LEFT JOIN locations l
        ON a.location_id = l.id
        AND l.profile_id = a.profile_id
      LEFT JOIN appointments p
        ON a.parent_appointment_id = p.id
        AND p.profile_id = a.profile_id
        AND p.deleted_at IS NULL
      WHERE a.id = ? AND a.profile_id = ? AND a.deleted_at IS NULL;`,
      [id, activeProfileId]
    );
    return rows[0] ?? null;
  },

  async getNextAppointment(
    profileId?: string
  ): Promise<AppointmentWithDetails | null> {
    const activeProfileId = await resolveProfileId(profileId);
    const now = new Date().toISOString();
    const rows = await db.query<AppointmentWithDetails>(
      `SELECT
        a.*,
        d.name AS doctor_name,
        d.specialty AS doctor_specialty,
        l.name AS location_name,
        l.address AS location_address
      FROM appointments a
      LEFT JOIN doctors d
        ON a.doctor_id = d.id
        AND d.profile_id = a.profile_id
      LEFT JOIN locations l
        ON a.location_id = l.id
        AND l.profile_id = a.profile_id
      WHERE a.deleted_at IS NULL
        AND a.profile_id = ?
        AND a.status = 'agendada'
        AND a.date_time >= ?
      ORDER BY a.date_time ASC
      LIMIT 1;`,
      [activeProfileId, now]
    );
    return rows[0] ?? null;
  },

  async createAppointment(data: {
    title: string;
    doctor_id?: string | null;
    location_id?: string | null;
    date_time: string;
    reason?: string;
    notes?: string;
    preparation?: string;
    status?: AppointmentStatus;
    parent_appointment_id?: string | null;
    reminder_minutes?: number | null;
    profile_id?: string;
  }): Promise<Appointment> {
    const now = nowIso();
    const activeProfileId = await resolveProfileId(data.profile_id);
    await assertOptionalRecordOwnedByProfile('doctors', data.doctor_id, activeProfileId);
    await assertOptionalRecordOwnedByProfile('locations', data.location_id, activeProfileId);
    await assertOptionalRecordOwnedByProfile('appointments', data.parent_appointment_id, activeProfileId);
    const appointment: Appointment = {
      id: generateId(),
      title: data.title.trim(),
      doctor_id: data.doctor_id || null,
      location_id: data.location_id || null,
      date_time: data.date_time,
      reason: data.reason?.trim() || null,
      notes: data.notes?.trim() || null,
      preparation: data.preparation?.trim() || null,
      status: data.status ?? 'agendada',
      parent_appointment_id: data.parent_appointment_id || null,
      reminder_minutes: data.reminder_minutes ?? null,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };

    await db.run(
      `INSERT INTO appointments (
        id, profile_id, title, doctor_id, location_id, date_time, reason, notes,
        preparation, status, parent_appointment_id, reminder_minutes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        appointment.id,
        activeProfileId,
        appointment.title,
        appointment.doctor_id,
        appointment.location_id,
        appointment.date_time,
        appointment.reason,
        appointment.notes,
        appointment.preparation,
        appointment.status,
        appointment.parent_appointment_id,
        appointment.reminder_minutes,
        appointment.created_at,
        appointment.updated_at,
      ]
    );

    const detailed = await this.getAppointmentById(appointment.id);
    await notificationService.scheduleAppointmentReminder({
      id: appointment.id,
      title: appointment.title,
      date_time: appointment.date_time,
      reminder_minutes: appointment.reminder_minutes,
      status: appointment.status,
      location_name: detailed?.location_name ?? null,
    });

    return appointment;
  },

  async updateAppointment(
    id: string,
    data: {
      title: string;
      doctor_id?: string | null;
      location_id?: string | null;
      date_time: string;
      reason?: string;
      notes?: string;
      preparation?: string;
      status: AppointmentStatus;
      parent_appointment_id?: string | null;
      reminder_minutes?: number | null;
    },
    profileId?: string
  ): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('appointments', id, activeProfileId);
    await assertOptionalRecordOwnedByProfile('doctors', data.doctor_id, activeProfileId);
    await assertOptionalRecordOwnedByProfile('locations', data.location_id, activeProfileId);
    await assertOptionalRecordOwnedByProfile('appointments', data.parent_appointment_id, activeProfileId);
    await db.run(
      `UPDATE appointments SET
        title = ?,
        doctor_id = ?,
        location_id = ?,
        date_time = ?,
        reason = ?,
        notes = ?,
        preparation = ?,
        status = ?,
        parent_appointment_id = ?,
        reminder_minutes = ?,
        updated_at = ?
      WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;`,
      [
        data.title.trim(),
        data.doctor_id || null,
        data.location_id || null,
        data.date_time,
        data.reason?.trim() || null,
        data.notes?.trim() || null,
        data.preparation?.trim() || null,
        data.status,
        data.parent_appointment_id || null,
        data.reminder_minutes ?? null,
        nowIso(),
        id,
        activeProfileId,
      ]
    );

    const detailed = await this.getAppointmentById(id, activeProfileId);
    if (detailed) {
      await notificationService.scheduleAppointmentReminder({
        id: detailed.id,
        title: detailed.title,
        date_time: detailed.date_time,
        reminder_minutes: detailed.reminder_minutes,
        status: detailed.status,
        location_name: detailed.location_name ?? null,
      });
    } else {
      await notificationService.cancelAppointmentReminder(id);
    }
  },

  async updateStatus(id: string, status: AppointmentStatus, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('appointments', id, activeProfileId);
    await db.run(
      'UPDATE appointments SET status = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [status, nowIso(), id, activeProfileId]
    );

    if (status === 'agendada') {
      const detailed = await this.getAppointmentById(id, activeProfileId);
      if (detailed) {
        await notificationService.scheduleAppointmentReminder({
          id: detailed.id,
          title: detailed.title,
          date_time: detailed.date_time,
          reminder_minutes: detailed.reminder_minutes,
          status: detailed.status,
          location_name: detailed.location_name ?? null,
        });
      }
    } else {
      await notificationService.cancelAppointmentReminder(id);
    }
  },

  async deleteAppointment(id: string, profileId?: string): Promise<void> {
    const activeProfileId = await resolveProfileId(profileId);
    await assertRecordOwnedByProfile('appointments', id, activeProfileId);
    const now = nowIso();
    await db.run(
      'UPDATE appointments SET deleted_at = ?, updated_at = ? WHERE id = ? AND profile_id = ? AND deleted_at IS NULL;',
      [now, now, id, activeProfileId]
    );
    await notificationService.cancelAppointmentReminder(id);
  },

  async softDeleteAppointment(id: string, profileId?: string): Promise<void> {
    await this.deleteAppointment(id, profileId);
  },
};