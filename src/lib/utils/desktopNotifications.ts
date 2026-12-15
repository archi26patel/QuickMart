import { STORAGE_KEYS } from '@/lib/storage/storageKeys';

export type DesktopNotificationStatus =
  | 'unsupported'
  | 'granted'
  | 'denied'
  | 'default'
  | 'muted';

export function isDesktopNotificationSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.Notification !== 'undefined';
}

export function getDesktopNotificationStatus(): DesktopNotificationStatus {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  try {
    const pref = window.localStorage.getItem(STORAGE_KEYS.DESKTOP_NOTIFICATIONS);
    if (pref === 'off') return 'muted';
  } catch {
    // ignore storage read error
  }
  return window.Notification.permission;
}

export async function enableDesktopNotifications(): Promise<
  'granted' | 'denied' | 'default' | 'unsupported'
> {
  if (!isDesktopNotificationSupported()) return 'unsupported';
  try {
    const result =
      window.Notification.permission === 'granted'
        ? 'granted'
        : await window.Notification.requestPermission();
    window.localStorage.setItem(
      STORAGE_KEYS.DESKTOP_NOTIFICATIONS,
      result === 'granted' ? 'on' : 'off'
    );
    window.dispatchEvent(
      new CustomEvent('quickmart:local-change', {
        detail: { key: STORAGE_KEYS.DESKTOP_NOTIFICATIONS },
      })
    );
    return result;
  } catch {
    return window.Notification.permission;
  }
}

export function disableDesktopNotifications(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.DESKTOP_NOTIFICATIONS, 'off');
    window.dispatchEvent(
      new CustomEvent('quickmart:local-change', {
        detail: { key: STORAGE_KEYS.DESKTOP_NOTIFICATIONS },
      })
    );
  } catch {
    // ignore
  }
}

export function showDesktopNotification(
  title: string,
  body: string,
  tag: string,
  onClick?: () => void
): void {
  if (getDesktopNotificationStatus() !== 'granted') return;
  try {
    const notice = new window.Notification(title, { body, tag });
    notice.onclick = () => {
      window.focus();
      notice.close();
      onClick?.();
    };
  } catch {
    // ignore environments that disallow Notification constructor
  }
}
