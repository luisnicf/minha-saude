import { Capacitor } from '@capacitor/core';
import { db } from '../database/connection';
import { notificationService } from './notificationService';

interface RawMedForSync {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  schedules: string;
  start_date: string;
  end_date?: string | null;
  is_active: number;
}

interface RawApptForSync {
  id: string;
  title: string;
  date_time: string;
  reminder_minutes?: number | null;
  status: string;
  location_name?: string | null;
}

interface RawNotificationPrefs {
  mood_reminder_enabled: number;
  mood_reminder_time: string;
  sleep_reminder_enabled: number;
  sleep_reminder_time: string;
}

function parseSchedules(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function rescheduleAllNotifications(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  await notificationService.cancelAllScheduledNotifications();

  const [meds, appts, prefsRows] = await Promise.all([
    db.query<RawMedForSync>(
      `SELECT id, name, dosage, frequency, schedules, start_date, end_date, is_active
       FROM medications
       WHERE deleted_at IS NULL AND is_active = 1;`
    ),
    db.query<RawApptForSync>(
      `SELECT a.id, a.title, a.date_time, a.reminder_minutes, a.status, l.name AS location_name
       FROM appointments a
       LEFT JOIN locations l ON a.location_id = l.id AND l.deleted_at IS NULL
       WHERE a.deleted_at IS NULL
         AND a.status = 'agendada'
         AND a.reminder_minutes IS NOT NULL;`
    ),
    db.query<RawNotificationPrefs>(
      `SELECT mood_reminder_enabled, mood_reminder_time, sleep_reminder_enabled, sleep_reminder_time
       FROM notification_preferences
       WHERE id = 1;`
    ),
  ]);

  for (const med of meds) {
    await notificationService.scheduleMedicationReminders({
      id: med.id,
      name: med.name,
      dosage: med.dosage,
      frequency: med.frequency,
      schedules: parseSchedules(med.schedules),
      start_date: med.start_date,
      end_date: med.end_date,
      is_active: Number(med.is_active) === 1,
    });
  }

  for (const appt of appts) {
    await notificationService.scheduleAppointmentReminder({
      id: appt.id,
      title: appt.title,
      date_time: appt.date_time,
      reminder_minutes:
        appt.reminder_minutes !== null && appt.reminder_minutes !== undefined
          ? Number(appt.reminder_minutes)
          : null,
      status: appt.status,
      location_name: appt.location_name ?? null,
    });
  }

  const prefs = prefsRows[0];
  if (prefs) {
    await notificationService.scheduleDailyCheckIn(
      'mood',
      Number(prefs.mood_reminder_enabled) === 1,
      prefs.mood_reminder_time || '20:00'
    );
    await notificationService.scheduleDailyCheckIn(
      'sleep',
      Number(prefs.sleep_reminder_enabled) === 1,
      prefs.sleep_reminder_time || '22:30'
    );
  }
}
