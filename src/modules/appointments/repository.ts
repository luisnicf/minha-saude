import { db } from '../../core/database/connection';
import { notificationService } from '../../core/notifications/notificationService';
import { generateId, nowIso } from '../../shared/utils/id';
import type {
  Appointment,
  AppointmentStatus,
  AppointmentWithDetails,
  Doctor,
  Location,
  LocationType,
} from './types';

export const appointmentsRepository = {
  // --- MÉDICOS ---
  async listDoctors(): Promise<Doctor[]> {
    return db.query<Doctor>(
      'SELECT * FROM doctors WHERE deleted_at IS NULL ORDER BY name ASC;'
    );
  },

  async createDoctor(data: {
    name: string;
    specialty?: string;
    phone?: string;
    notes?: string;
  }): Promise<Doctor> {
    const now = nowIso();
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
      `INSERT INTO doctors (id, name, specialty, phone, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        doctor.id,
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

  // --- ESTABELECIMENTOS ---
  async listLocations(): Promise<Location[]> {
    return db.query<Location>(
      'SELECT * FROM locations WHERE deleted_at IS NULL ORDER BY name ASC;'
    );
  },

  async createLocation(data: {
    name: string;
    type: LocationType;
    address?: string;
    phone?: string;
  }): Promise<Location> {
    const now = nowIso();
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
      `INSERT INTO locations (id, name, type, address, phone, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?);`,
      [
        location.id,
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

  // --- CONSULTAS ---
  async listAppointments(): Promise<AppointmentWithDetails[]> {
    return db.query<AppointmentWithDetails>(`
      SELECT
        a.*,
        d.name AS doctor_name,
        d.specialty AS doctor_specialty,
        d.phone AS doctor_phone,
        l.name AS location_name,
        l.address AS location_address,
        p.title AS parent_title
      FROM appointments a
      LEFT JOIN doctors d ON a.doctor_id = d.id AND d.deleted_at IS NULL
      LEFT JOIN locations l ON a.location_id = l.id AND l.deleted_at IS NULL
      LEFT JOIN appointments p ON a.parent_appointment_id = p.id AND p.deleted_at IS NULL
      WHERE a.deleted_at IS NULL
      ORDER BY a.date_time ASC;
    `);
  },

  async getAppointmentById(id: string): Promise<AppointmentWithDetails | null> {
    const rows = await db.query<AppointmentWithDetails>(
      `
      SELECT
        a.*,
        d.name AS doctor_name,
        d.specialty AS doctor_specialty,
        d.phone AS doctor_phone,
        l.name AS location_name,
        l.address AS location_address,
        p.title AS parent_title
      FROM appointments a
      LEFT JOIN doctors d ON a.doctor_id = d.id AND d.deleted_at IS NULL
      LEFT JOIN locations l ON a.location_id = l.id AND l.deleted_at IS NULL
      LEFT JOIN appointments p ON a.parent_appointment_id = p.id AND p.deleted_at IS NULL
      WHERE a.id = ? AND a.deleted_at IS NULL;
      `,
      [id]
    );
    return rows[0] ?? null;
  },

  async getNextAppointment(): Promise<AppointmentWithDetails | null> {
    const now = new Date().toISOString();
    const rows = await db.query<AppointmentWithDetails>(
      `
      SELECT
        a.*,
        d.name AS doctor_name,
        d.specialty AS doctor_specialty,
        l.name AS location_name,
        l.address AS location_address
      FROM appointments a
      LEFT JOIN doctors d ON a.doctor_id = d.id AND d.deleted_at IS NULL
      LEFT JOIN locations l ON a.location_id = l.id AND l.deleted_at IS NULL
      WHERE a.deleted_at IS NULL
        AND a.status = 'agendada'
        AND a.date_time >= ?
      ORDER BY a.date_time ASC
      LIMIT 1;
      `,
      [now]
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
  }): Promise<Appointment> {
    const now = nowIso();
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
        id, title, doctor_id, location_id, date_time, reason, notes,
        preparation, status, parent_appointment_id, reminder_minutes,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        appointment.id,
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

    const details = await this.getAppointmentById(appointment.id);
    await notificationService.scheduleAppointmentReminder(
      details ?? appointment
    );

    return appointment;
  },

  async updateAppointment(
    id: string,
    data: Partial<{
      title: string;
      doctor_id: string | null;
      location_id: string | null;
      date_time: string;
      reason: string | null;
      notes: string | null;
      preparation: string | null;
      status: AppointmentStatus;
      parent_appointment_id: string | null;
      reminder_minutes: number | null;
    }>
  ): Promise<void> {
    const current = await this.getAppointmentById(id);
    if (!current) return;

    const nextTitle = data.title !== undefined ? data.title.trim() : current.title;
    const nextDoctorId = data.doctor_id !== undefined ? data.doctor_id : current.doctor_id;
    const nextLocationId = data.location_id !== undefined ? data.location_id : current.location_id;
    const nextDateTime = data.date_time !== undefined ? data.date_time : current.date_time;
    const nextReason =
      data.reason !== undefined ? data.reason?.trim() || null : current.reason;
    const nextNotes =
      data.notes !== undefined ? data.notes?.trim() || null : current.notes;
    const nextPreparation =
      data.preparation !== undefined
        ? data.preparation?.trim() || null
        : current.preparation;
    const nextStatus = data.status !== undefined ? data.status : current.status;
    const nextParentId =
      data.parent_appointment_id !== undefined
        ? data.parent_appointment_id
        : current.parent_appointment_id;
    const nextReminderMinutes =
      data.reminder_minutes !== undefined
        ? data.reminder_minutes
        : current.reminder_minutes;
    const now = nowIso();

    await db.run(
      `UPDATE appointments
       SET title = ?, doctor_id = ?, location_id = ?, date_time = ?,
           reason = ?, notes = ?, preparation = ?, status = ?,
           parent_appointment_id = ?, reminder_minutes = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [
        nextTitle,
        nextDoctorId,
        nextLocationId,
        nextDateTime,
        nextReason,
        nextNotes,
        nextPreparation,
        nextStatus,
        nextParentId,
        nextReminderMinutes,
        now,
        id,
      ]
    );

    const updated = await this.getAppointmentById(id);
    if (updated) {
      await notificationService.scheduleAppointmentReminder(updated);
    } else {
      await notificationService.cancelAppointmentReminder(id);
    }
  },

  async softDeleteAppointment(id: string): Promise<void> {
    const now = nowIso();
    await db.run(
      `UPDATE appointments
       SET deleted_at = ?, updated_at = ?
       WHERE id = ? AND deleted_at IS NULL;`,
      [now, now, id]
    );
    await notificationService.cancelAppointmentReminder(id);
  },
};