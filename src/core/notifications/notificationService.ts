import { Capacitor } from '@capacitor/core';
import {
  LocalNotifications,
  type LocalNotificationSchema,
} from '@capacitor/local-notifications';

const MAX_FINITE_MED_NOTIFICATIONS = 60;
const FINITE_MED_WINDOW_DAYS = 30;

export function isSosMedicationFrequency(frequency?: string | null): boolean {
  if (!frequency) return false;
  const normalized = frequency.toLowerCase();
  return normalized.includes('sos') || normalized.includes('se necessário');
}

function getLocalTodayDateString(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function parseLocalDate(dateStr: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day, 0, 0, 0, 0);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

function formatLocalDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function hashToNotificationId(key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) | 0;
  }
  const positive = Math.abs(hash);
  return positive === 0 ? 1 : (positive % 2000000000) + 1;
}

export const notificationService = {
  async requestPermissions(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return true;
    try {
      const current = await LocalNotifications.checkPermissions();
      if (current.display === 'granted') return true;
      const requested = await LocalNotifications.requestPermissions();
      return requested.display === 'granted';
    } catch (error) {
      console.error('Erro ao solicitar permissão de notificação:', error);
      return false;
    }
  },

  async cancelAllScheduledNotifications(): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id })),
        });
      }
    } catch (error) {
      console.error('Erro ao cancelar todas as notificações agendadas:', error);
    }
  },

  async scheduleMedicationReminders(med: {
    id: string;
    name: string;
    dosage: string;
    frequency?: string | null;
    schedules: string[];
    start_date?: string | null;
    end_date?: string | null;
    is_active: boolean;
  }): Promise<void> {
    await this.cancelMedicationReminders(med.id);

    if (
      !med.is_active ||
      isSosMedicationFrequency(med.frequency) ||
      med.schedules.length === 0
    ) {
      return;
    }
    if (!Capacitor.isNativePlatform()) return;

    const todayStr = getLocalTodayDateString();
    if (med.end_date && med.end_date < todayStr) {
      // Tratamento já encerrado — não agendar lembretes
      return;
    }

    const granted = await this.requestPermissions();
    if (!granted) return;

    const validTimes = med.schedules
      .map((timeStr) => {
        const [hourStr, minuteStr] = timeStr.split(':');
        const hour = Number(hourStr);
        const minute = Number(minuteStr);
        if (
          Number.isNaN(hour) ||
          Number.isNaN(minute) ||
          hour < 0 ||
          hour > 23 ||
          minute < 0 ||
          minute > 59
        ) {
          return null;
        }
        return { timeStr, hour, minute };
      })
      .filter((t): t is NonNullable<typeof t> => t !== null);

    if (validTimes.length === 0) return;

    const hasFiniteEnd = Boolean(med.end_date);
    const startsInFuture = Boolean(med.start_date && med.start_date > todayStr);

    const notifications: LocalNotificationSchema[] = [];

    if (hasFiniteEnd || startsInFuture) {
      // Agenda ocorrências individuais respeitando start_date e end_date
      const todayDate = parseLocalDate(todayStr)!;
      const startDateObj =
        med.start_date && med.start_date > todayStr
          ? (parseLocalDate(med.start_date) ?? todayDate)
          : todayDate;

      const windowEnd = new Date(startDateObj.getTime());
      windowEnd.setDate(windowEnd.getDate() + FINITE_MED_WINDOW_DAYS - 1);

      const parsedEnd = med.end_date ? parseLocalDate(med.end_date) : null;
      const effectiveEnd =
        parsedEnd && parsedEnd < windowEnd ? parsedEnd : windowEnd;

      const nowMs = Date.now();
      const cursor = new Date(startDateObj.getTime());

      while (
        cursor <= effectiveEnd &&
        notifications.length < MAX_FINITE_MED_NOTIFICATIONS
      ) {
        const dayKey = formatLocalDate(cursor);
        for (const { timeStr, hour, minute } of validTimes) {
          if (notifications.length >= MAX_FINITE_MED_NOTIFICATIONS) break;
          const triggerAt = new Date(
            cursor.getFullYear(),
            cursor.getMonth(),
            cursor.getDate(),
            hour,
            minute,
            0,
            0
          );
          if (triggerAt.getTime() <= nowMs) continue;

          notifications.push({
            id: hashToNotificationId(`med-${med.id}-${dayKey}-${timeStr}`),
            title: `Hora do medicamento: ${med.name}`,
            body: `Dose programada: ${med.dosage} (${timeStr})`,
            schedule: {
              at: triggerAt,
              allowWhileIdle: true,
            },
            extra: {
              type: 'medication',
              medicationId: med.id,
              time: timeStr,
              date: dayKey,
            },
          });
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    } else {
      // Uso contínuo já iniciado: repetição diária por horário
      validTimes.forEach(({ timeStr, hour, minute }, index) => {
        notifications.push({
          id: hashToNotificationId(`med-${med.id}-${index}`),
          title: `Hora do medicamento: ${med.name}`,
          body: `Dose programada: ${med.dosage} (${timeStr})`,
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
          extra: {
            type: 'medication',
            medicationId: med.id,
            time: timeStr,
          },
        });
      });
    }

    if (notifications.length > 0) {
      try {
        await LocalNotifications.schedule({ notifications });
      } catch (error) {
        console.error('Erro ao agendar lembretes de medicamento:', error);
      }
    }
  },

  async cancelMedicationReminders(medicationId: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const idsToCancel = new Set<number>();

      // Cancela quaisquer notificações pendentes vinculadas a este medicationId
      const pending = await LocalNotifications.getPending();
      for (const notif of pending.notifications) {
        const extra = notif.extra as
          | { type?: string; medicationId?: string }
          | undefined;
        if (extra?.medicationId === medicationId) {
          idsToCancel.add(notif.id);
        }
      }

      // Garante cancelamento também dos IDs determinísticos legados
      for (let idx = 0; idx < 24; idx += 1) {
        idsToCancel.add(hashToNotificationId(`med-${medicationId}-${idx}`));
      }

      if (idsToCancel.size > 0) {
        await LocalNotifications.cancel({
          notifications: Array.from(idsToCancel, (id) => ({ id })),
        });
      }
    } catch (error) {
      console.error('Erro ao cancelar lembretes de medicamento:', error);
    }
  },

  async scheduleAppointmentReminder(appointment: {
    id: string;
    title: string;
    date_time: string;
    reminder_minutes?: number | null;
    status?: string;
    location_name?: string | null;
  }): Promise<void> {
    await this.cancelAppointmentReminder(appointment.id);

    if (!Capacitor.isNativePlatform()) return;
    if (appointment.status && appointment.status !== 'agendada') return;
    if (
      appointment.reminder_minutes === null ||
      appointment.reminder_minutes === undefined ||
      appointment.reminder_minutes < 0
    ) {
      return;
    }

    const appointmentDate = new Date(appointment.date_time);
    if (Number.isNaN(appointmentDate.getTime())) return;

    const triggerAt = new Date(
      appointmentDate.getTime() - appointment.reminder_minutes * 60 * 1000
    );
    if (triggerAt.getTime() <= Date.now()) return;

    const granted = await this.requestPermissions();
    if (!granted) return;

    const locationSuffix = appointment.location_name
      ? ` em ${appointment.location_name}`
      : '';
    const bodyText =
      appointment.reminder_minutes === 0
        ? `${appointment.title}${locationSuffix} começa agora.`
        : `${appointment.title}${locationSuffix} em ${appointment.reminder_minutes} min.`;

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashToNotificationId(`appt-${appointment.id}`),
            title: 'Lembrete de consulta',
            body: bodyText,
            schedule: {
              at: triggerAt,
              allowWhileIdle: true,
            },
            extra: {
              type: 'appointment',
              appointmentId: appointment.id,
            },
          },
        ],
      });
    } catch (error) {
      console.error('Erro ao agendar lembrete de consulta:', error);
    }
  },

  async cancelAppointmentReminder(appointmentId: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const idsToCancel = new Set<number>([
        hashToNotificationId(`appt-${appointmentId}`),
      ]);

      const pending = await LocalNotifications.getPending();
      for (const notif of pending.notifications) {
        const extra = notif.extra as
          | { type?: string; appointmentId?: string }
          | undefined;
        if (extra?.appointmentId === appointmentId) {
          idsToCancel.add(notif.id);
        }
      }

      await LocalNotifications.cancel({
        notifications: Array.from(idsToCancel, (id) => ({ id })),
      });
    } catch (error) {
      console.error('Erro ao cancelar lembrete de consulta:', error);
    }
  },

  async snoozeMedicationReminder(
    med: { id: string; name: string; dosage: string },
    minutes = 15
  ): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const granted = await this.requestPermissions();
    if (!granted) return;

    const triggerAt = new Date(Date.now() + minutes * 60 * 1000);
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashToNotificationId(`med-snooze-${med.id}-${Date.now()}`),
            title: `Lembrete adiado: ${med.name}`,
            body: `Hora de tomar ${med.dosage}`,
            schedule: {
              at: triggerAt,
              allowWhileIdle: true,
            },
            extra: {
              type: 'medication_snooze',
              medicationId: med.id,
            },
          },
        ],
      });
    } catch (error) {
      console.error('Erro ao adiar lembrete de medicamento:', error);
    }
  },

  async scheduleDailyCheckIn(
    type: 'mood' | 'sleep',
    enabled: boolean,
    timeStr: string
  ): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    const notifId = hashToNotificationId(`daily-checkin-${type}`);

    try {
      await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    } catch {
      // ignora se ainda não existia
    }

    if (!enabled) return;
    const granted = await this.requestPermissions();
    if (!granted) return;

    const [hourStr, minuteStr] = timeStr.split(':');
    const hour = Number(hourStr);
    const minute = Number(minuteStr);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return;

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: notifId,
            title:
              type === 'mood' ? 'Como você está hoje?' : 'Registro de sono',
            body:
              type === 'mood'
                ? 'Reserve um minuto para registrar seu humor no Minha Saúde.'
                : 'Registre como foi sua noite de sono e descanso.',
            schedule: {
              on: { hour, minute },
              repeats: true,
              allowWhileIdle: true,
            },
            extra: {
              type: `daily_checkin_${type}`,
            },
          },
        ],
      });
    } catch (error) {
      console.error(`Erro ao agendar check-in diário (${type}):`, error);
    }
  },

  async sendTestNotification(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    const granted = await this.requestPermissions();
    if (!granted) return false;

    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashToNotificationId(`test-${Date.now()}`),
            title: 'Minha Saúde • Notificação ativa',
            body: 'Os lembretes locais estão configurados corretamente neste aparelho.',
            schedule: {
              at: new Date(Date.now() + 2000),
              allowWhileIdle: true,
            },
          },
        ],
      });
      return true;
    } catch (error) {
      console.error('Erro ao enviar notificação de teste:', error);
      return false;
    }
  },
};
