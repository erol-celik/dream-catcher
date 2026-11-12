import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

export const MORNING_REMINDER_ID = 1001;

const STORAGE_KEY = 'dream_reminder';
const DEFAULTS = { enabled: false, hour: 7, minute: 30 };

function save(reminder) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(reminder));
}

const cancelReminder = () => LocalNotifications.cancel({ notifications: [{ id: MORNING_REMINDER_ID }] });

/** Daily local reminder to write the dream down right after waking up. Native platforms only. */
export const NotificationService = {
  isSupported() {
    return Capacitor.isNativePlatform();
  },

  getReminder() {
    try {
      return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
    } catch {
      return { ...DEFAULTS };
    }
  },

  /** @returns {Promise<boolean>} whether the reminder is now scheduled */
  async enableMorningReminder({ hour = DEFAULTS.hour, minute = DEFAULTS.minute } = {}) {
    if (!this.isSupported()) return false;

    const permission = await LocalNotifications.requestPermissions();
    if (permission.display !== 'granted') {
      save({ enabled: false, hour, minute });
      return false;
    }

    await cancelReminder();
    await LocalNotifications.schedule({
      notifications: [
        {
          id: MORNING_REMINDER_ID,
          title: 'Rüyan silinmeden yaz 🌙',
          body: 'Uyanır uyanmaz birkaç cümle yeter.',
          schedule: { on: { hour, minute }, allowWhileIdle: true },
        },
      ],
    });
    save({ enabled: true, hour, minute });
    return true;
  },

  async disableMorningReminder() {
    if (!this.isSupported()) return;
    await cancelReminder();
    save({ ...this.getReminder(), enabled: false });
  },
};
