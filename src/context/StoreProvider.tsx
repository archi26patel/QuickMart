'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { initializeDemoData } from '@/lib/seed';
import { subscribeStorageErrors } from '@/lib/storage';
import { showDesktopNotification } from '@/lib/utils/desktopNotifications';
import { notificationService } from '@/services';
import { useQuickMartStore } from '@/store/useQuickMartStore';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const hydrate = useQuickMartStore((s) => s.hydrate);
  const refresh = useQuickMartStore((s) => s.refresh);
  const hydrated = useQuickMartStore((s) => s.hydrated);
  const revision = useQuickMartStore((s) => s.revision);
  const session = useQuickMartStore((s) => s.session);

  const initializedRef = useRef(false);
  const lastSessionKeyRef = useRef<string>('');
  const seenNotificationIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    initializeDemoData();
    hydrate();

    const unsubErr = subscribeStorageErrors((msg) => {
      toast.error(msg);
    });

    const onStorage = (e: StorageEvent) => {
      if (!e.key || e.key.startsWith('quickmart_')) {
        refresh();
      }
    };

    const onLocalChange = () => {
      refresh();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('quickmart:local-change', onLocalChange);

    return () => {
      unsubErr();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('quickmart:local-change', onLocalChange);
    };
  }, [hydrate, refresh]);

  useEffect(() => {
    if (!hydrated) return;

    const role = session?.role ?? 'BUYER';
    const userId = session?.userId;
    const sessionKey = `${role}:${userId ?? 'guest'}`;
    const current = notificationService.getForRoleOrUser(role, userId);

    if (!initializedRef.current || lastSessionKeyRef.current !== sessionKey) {
      initializedRef.current = true;
      lastSessionKeyRef.current = sessionKey;
      seenNotificationIdsRef.current = new Set(current.map((n) => n.id));
      return;
    }

    const incoming = current.filter(
      (n) => !n.isRead && !seenNotificationIdsRef.current.has(n.id)
    );
    seenNotificationIdsRef.current = new Set(current.map((n) => n.id));

    if (incoming.length === 0) return;

    if (incoming.length > 3) {
      toast.info(`${incoming.length} new notifications received`, {
        description: incoming[0].title,
      });
      return;
    }

    incoming.forEach((n) => {
      toast.info(n.title, {
        description: n.message,
        duration: 5000,
        action: n.linkUrl
          ? {
              label: 'View',
              onClick: () => {
                notificationService.markAsRead(n.id);
                refresh();
                router.push(n.linkUrl!);
              },
            }
          : undefined,
      });

      showDesktopNotification(
        n.title,
        n.message,
        n.id,
        n.linkUrl
          ? () => {
              notificationService.markAsRead(n.id);
              refresh();
              router.push(n.linkUrl!);
            }
          : undefined
      );
    });
  }, [hydrated, revision, session?.role, session?.userId, refresh, router]);

  return <>{children}</>;
}
