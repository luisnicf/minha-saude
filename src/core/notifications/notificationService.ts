import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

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

  async scheduleMedicationReminders(med: {
    id: string;
    name: string;
    dosage: string;
    schedules: string[];
    is_active: boolean;
  }): Promise<void> {
    await this.cancelMedicationReminders(med.id);

    if (!med.is_active || med.schedules.length === 0) return;
    if (!Capacitor.isNativePlatform()) return;

    const granted = await this.requestPermissions();
    if (!granted) return;

    const notifications = med.schedules
      .map((timeStr, index) => {
        const [hourStr, minuteStr] = timeStr.split(':');
        const hour = Number(hourStr);
        const minute = Number(minuteStr);
        if (Number.isNaN(hour) || Number.isNaN(minute)) return null;

        return {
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
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
  },

  async cancelMedicationReminders(medicationId: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      const ids = Array.from({ length: 12 }, (_, idx) => ({
        id: hashToNotificationId(`med-${medicationId}-${idx}`),
      }));
      await LocalNotifications.cancel({ notifications: ids });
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
  },

  async cancelAppointmentReminder(appointmentId: string): Promise<void> {
    if (!Capacitor.isNativePlatform()) return;
    try {
      await LocalNotifications.cancel({
        notifications: [{ id: hashToNotificationId(`appt-${appointmentId}`) }],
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
        },
      ],
    });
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

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title:
            type === 'mood'
              ? 'Como você está hoje?'
              : 'Registro de sono',
          body:
            type === 'mood'
              ? 'Reserve um minuto para registrar seu humor no Minha Saúde.'
              : 'Registre como foi sua noite de sono e descanso.',
          schedule: {
            on: { hour, minute },
            repeats: true,
            allowWhileIdle: true,
          },
        },
      ],
    });
  },

  async sendTestNotification(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return false;
    const granted = await this.requestPermissions();
    if (!granted) return false;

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
  },
};