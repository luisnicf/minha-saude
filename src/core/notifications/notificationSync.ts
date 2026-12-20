import { Capacitor } from '@capacitor/core';
import { db } from '../database/connection';
import {
  GLOBAL_ALARM_BUDGET,
  notificationService,
} from './notificationService';

interface RawMedForSync {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  schedules: string;
  start_date: string;
  end_date?: string | null;
  is_active: number;
  profile_name?: string | null;
}

interface RawApptForSync {
  id: string;
  title: string;
  date_time: string;
  reminder_minutes?: number | null;
  status: string;
  location_name?: string | null;
  profile_name?: string | null;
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

  const [activeProfilesRows, meds, appts, prefsRows] = await Promise.all([
    db.query<{ total: number }>(
      'SELECT COUNT(*) AS total FROM profiles WHERE deleted_at IS NULL;'
    ),
    db.query<RawMedForSync>(
      `SELECT m.id, m.name, m.dosage, m.frequency, m.schedules, m.start_date, m.end_date, m.is_active,
              p.name AS profile_name
       FROM medications m
       INNER JOIN profiles p ON m.profile_id = p.id AND p.deleted_at IS NULL
       WHERE m.deleted_at IS NULL AND m.is_active = 1
       ORDER BY m.created_at ASC;`
    ),
    db.query<RawApptForSync>(
      `SELECT a.id, a.title, a.date_time, a.reminder_minutes, a.status,
              l.name AS location_name,
              p.name AS profile_name
       FROM appointments a
       INNER JOIN profiles p ON a.profile_id = p.id AND p.deleted_at IS NULL
       LEFT JOIN locations l ON a.location_id = l.id AND l.deleted_at IS NULL
       WHERE a.deleted_at IS NULL
         AND a.status = 'agendada'
         AND a.reminder_minutes IS NOT NULL
       ORDER BY a.date_time ASC;`
    ),
    db.query<RawNotificationPrefs>(
      `SELECT mood_reminder_enabled, mood_reminder_time, sleep_reminder_enabled, sleep_reminder_time
       FROM notification_preferences
       WHERE id = 1;`
    ),
  ]);

  const activeMedicationIds = new Set(meds.map((m) => m.id));

  // Preserva snoozes futuros de medicamentos ainda ativos, mas remove
  // lembretes órfãos (inclusive de perfis excluídos).
  await notificationService.cancelAllScheduledNotifications({
    preserveActiveSnoozes: true,
    activeMedicationIds,
  });

  // Verifica permissão uma única vez antes do lote de agendamentos
  const granted = await notificationService.requestPermissions();
  if (!granted) return;

  const multiProfile = Number(activeProfilesRows[0]?.total ?? 0) > 1;
  let remainingBudget = GLOBAL_ALARM_BUDGET;

  // Prioridade 1: Check-ins diários (no máximo 2 alarmes)
  const prefs = prefsRows[0];
  if (prefs) {
    remainingBudget -= await notificationService.scheduleDailyCheckIn(
      'mood',
      Number(prefs.mood_reminder_enabled) === 1,
      prefs.mood_reminder_time || '20:00',
      { skipPermissionRequest: true }
    );
    remainingBudget -= await notificationService.scheduleDailyCheckIn(
      'sleep',
      Number(prefs.sleep_reminder_enabled) === 1,
      prefs.sleep_reminder_time || '22:30',
      { skipPermissionRequest: true }
    );
  }

  // Prioridade 2: Consultas próximas (1 alarme por consulta)
  for (const appt of appts) {
    if (remainingBudget <= 0) break;
    const scheduled = await notificationService.scheduleAppointmentReminder(
      {
        id: appt.id,
        title: appt.title,
        date_time: appt.date_time,
        reminder_minutes:
          appt.reminder_minutes !== null && appt.reminder_minutes !== undefined
            ? Number(appt.reminder_minutes)
            : null,
        status: appt.status,
        location_name: appt.location_name ?? null,
        profile_name: multiProfile ? (appt.profile_name ?? null) : null,
      },
      { skipPermissionRequest: true, skipCancel: true }
    );
    remainingBudget -= scheduled;
  }

  // Prioridade 3: Medicamentos ativos (respeitando cota global segura < 500)
  for (const med of meds) {
    if (remainingBudget <= 0) break;
    const scheduled = await notificationService.scheduleMedicationReminders(
      {
        id: med.id,
        name: med.name,
        dosage: med.dosage,
        frequency: med.frequency,
        schedules: parseSchedules(med.schedules),
        start_date: med.start_date,
        end_date: med.end_date,
        is_active: Number(med.is_active) === 1,
        profile_name: multiProfile ? (med.profile_name ?? null) : null,
      },
      {
        skipPermissionRequest: true,
        skipCancel: true,
        maxNotifications: remainingBudget,
      }
    );
    remainingBudget -= scheduled;
  }
}
