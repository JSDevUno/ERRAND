import * as Notifications from 'expo-notifications';

const CHANNEL = 'trips';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Returns the reminder's id, or null when not allowed or already past. */
export async function remind(title: string, body: string, at: Date): Promise<string | null> {
  if (at.getTime() <= Date.now()) return null;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'E-Lakad',
    importance: Notifications.AndroidImportance.HIGH,
  });
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: at,
      channelId: CHANNEL,
      // Rings on time. Battery savers on some phones delay other reminders.
      delivery: 'alarmClock',
    },
  });
}

export const cancelReminder = (id: string): Promise<void> =>
  Notifications.cancelScheduledNotificationAsync(id);

export const cancelAllReminders = (): Promise<void> =>
  Notifications.cancelAllScheduledNotificationsAsync();
