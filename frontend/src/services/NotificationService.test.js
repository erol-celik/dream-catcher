import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(), getPlatform: vi.fn(() => 'web') } }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    requestPermissions: vi.fn(),
    schedule: vi.fn().mockResolvedValue({}),
    cancel: vi.fn().mockResolvedValue({}),
  },
}));

import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { NotificationService, MORNING_REMINDER_ID } from './NotificationService';

beforeEach(() => {
  vi.clearAllMocks();
  Capacitor.isNativePlatform.mockReturnValue(true);
});

describe('NotificationService', () => {
  it('schedules a repeating morning reminder once permission is granted', async () => {
    LocalNotifications.requestPermissions.mockResolvedValue({ display: 'granted' });

    expect(await NotificationService.enableMorningReminder({ hour: 7, minute: 30 })).toBe(true);

    const { notifications } = LocalNotifications.schedule.mock.calls[0][0];
    expect(notifications).toHaveLength(1);
    expect(notifications[0]).toMatchObject({
      id: MORNING_REMINDER_ID,
      title: 'Rüyan silinmeden yaz 🌙',
      schedule: { on: { hour: 7, minute: 30 }, allowWhileIdle: true },
    });
    expect(NotificationService.getReminder()).toEqual({ enabled: true, hour: 7, minute: 30 });
  });

  it('does not schedule when permission is denied', async () => {
    LocalNotifications.requestPermissions.mockResolvedValue({ display: 'denied' });

    expect(await NotificationService.enableMorningReminder()).toBe(false);

    expect(LocalNotifications.schedule).not.toHaveBeenCalled();
    expect(NotificationService.getReminder().enabled).toBe(false);
  });

  it('replaces the previous schedule when the time changes', async () => {
    LocalNotifications.requestPermissions.mockResolvedValue({ display: 'granted' });
    await NotificationService.enableMorningReminder({ hour: 6, minute: 15 });
    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: MORNING_REMINDER_ID }] });
    expect(NotificationService.getReminder()).toEqual({ enabled: true, hour: 6, minute: 15 });
  });

  it('cancels the reminder and remembers the chosen time', async () => {
    LocalNotifications.requestPermissions.mockResolvedValue({ display: 'granted' });
    await NotificationService.enableMorningReminder({ hour: 6, minute: 15 });
    LocalNotifications.cancel.mockClear();

    await NotificationService.disableMorningReminder();

    expect(LocalNotifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: MORNING_REMINDER_ID }] });
    expect(NotificationService.getReminder()).toEqual({ enabled: false, hour: 6, minute: 15 });
  });

  it('is a no-op on the web', async () => {
    Capacitor.isNativePlatform.mockReturnValue(false);

    expect(NotificationService.isSupported()).toBe(false);
    expect(await NotificationService.enableMorningReminder()).toBe(false);
    await NotificationService.disableMorningReminder();

    expect(LocalNotifications.requestPermissions).not.toHaveBeenCalled();
    expect(LocalNotifications.cancel).not.toHaveBeenCalled();
  });

  it('defaults to 07:30 and disabled', () => {
    expect(NotificationService.getReminder()).toEqual({ enabled: false, hour: 7, minute: 30 });
  });
});
