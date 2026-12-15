'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, BellRing, CheckCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { notificationService, resolveNotificationHref } from '@/services';
import {
  disableDesktopNotifications,
  enableDesktopNotifications,
  getDesktopNotificationStatus,
} from '@/lib/utils/desktopNotifications';
import { formatRelativeTime } from '@/lib/utils/format';
import { useQuickMartStore } from '@/store/useQuickMartStore';
import { EmptyState, NeuBadge, NeuButton, NeuCard, NeuSkeleton } from '@/components/ui';

export default function BuyerNotificationsPage() {
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const hydrated = useQuickMartStore((s) => s.hydrated);
  const session = useQuickMartStore((s) => s.session);
  const revision = useQuickMartStore((s) => s.revision);
  const refresh = useQuickMartStore((s) => s.refresh);

  void revision;

  if (!hydrated) {
    return <NeuSkeleton className="h-64 w-full rounded-[24px]" />;
  }

  const role = session?.role ?? 'BUYER';
  const effectiveUserId = session?.userId;
  const items = notificationService.getForRoleOrUser(role, effectiveUserId);
  const unreadCount = items.filter((n) => !n.isRead).length;
  const readCount = items.length - unreadCount;
  const visibleItems = filter === 'UNREAD' ? items.filter((n) => !n.isRead) : items;
  const desktopStatus = getDesktopNotificationStatus();

  const handleDesktopToggle = async () => {
    if (desktopStatus === 'granted') {
      disableDesktopNotifications();
      refresh();
      toast.info('Browser desktop alerts muted.');
      return;
    }
    const result = await enableDesktopNotifications();
    refresh();
    if (result === 'granted') {
      toast.success('Browser desktop notifications enabled!');
    } else if (result === 'denied') {
      toast.error('Notifications are blocked in your browser site settings.');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--qm-text)]">Notifications</h1>
          <p className="text-sm text-[var(--qm-text-muted)]">
            Order updates, delivery alerts &amp; support replies ({role} feed).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {desktopStatus !== 'unsupported' && desktopStatus !== 'denied' && (
            <NeuButton
              size="sm"
              variant={desktopStatus === 'granted' ? 'default' : 'primary'}
              onClick={handleDesktopToggle}
            >
              {desktopStatus === 'granted' ? (
                <>
                  <BellRing className="h-4 w-4 text-[var(--qm-primary)]" /> Desktop Alerts On
                </>
              ) : (
                <>
                  <BellOff className="h-4 w-4" /> Enable Desktop Alerts
                </>
              )}
            </NeuButton>
          )}
          {unreadCount > 0 && (
            <NeuButton
              size="sm"
              variant="secondary"
              onClick={() => {
                notificationService.markAllAsRead(role, effectiveUserId);
                refresh();
              }}
            >
              <CheckCheck className="h-4 w-4" /> Mark All Read
            </NeuButton>
          )}
          {readCount > 0 && (
            <NeuButton
              size="sm"
              variant="ghost"
              onClick={() => {
                notificationService.clearRead(role, effectiveUserId);
                refresh();
              }}
            >
              <Trash2 className="h-4 w-4" /> Clear Read
            </NeuButton>
          )}
        </div>
      </div>

      <div className="neu-inset-sm inline-flex rounded-[14px] p-1 gap-1">
        <button
          type="button"
          onClick={() => setFilter('ALL')}
          className={`px-3 py-1.5 rounded-[10px] text-xs font-bold cursor-pointer transition-all ${
            filter === 'ALL'
              ? 'neu-raised-sm text-[var(--qm-primary)]'
              : 'text-[var(--qm-text-muted)]'
          }`}
        >
          All ({items.length})
        </button>
        <button
          type="button"
          onClick={() => setFilter('UNREAD')}
          className={`px-3 py-1.5 rounded-[10px] text-xs font-bold cursor-pointer transition-all ${
            filter === 'UNREAD'
              ? 'neu-raised-sm text-[var(--qm-primary)]'
              : 'text-[var(--qm-text-muted)]'
          }`}
        >
          Unread ({unreadCount})
        </button>
      </div>

      {visibleItems.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title={filter === 'UNREAD' ? 'No unread alerts' : "You're all caught up"}
          description="Order confirmations, delivery status updates, and support replies will appear here."
        />
      ) : (
        <div className="space-y-3">
          {visibleItems.map((n) => {
            const targetHref = resolveNotificationHref(n);
            return (
              <Link
                key={n.id}
                href={targetHref}
                onClick={() => {
                  if (!n.isRead) {
                    notificationService.markAsRead(n.id);
                    refresh();
                  }
                }}
                className="group block rounded-[20px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--qm-primary)]"
              >
                <NeuCard
                  variant={n.isRead ? 'inset' : 'raised-sm'}
                  padding="md"
                  interactive
                  className={`flex flex-wrap items-center justify-between gap-3 ${
                    !n.isRead ? 'border-l-4 border-l-[var(--qm-primary)]' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--qm-text)] group-hover:text-[var(--qm-primary)] transition-colors">
                        {n.title}
                      </h3>
                      <NeuBadge tone={n.isRead ? 'neutral' : 'primary'}>{n.type}</NeuBadge>
                    </div>
                    <p className="text-xs text-[var(--qm-text-muted)]">{n.message}</p>
                    <p className="text-[11px] text-[var(--qm-text-muted)]">
                      {formatRelativeTime(n.createdAt)}
                    </p>
                  </div>
                  <span className="neu-btn inline-flex items-center justify-center h-9 px-3.5 text-xs font-semibold rounded-[12px] text-[var(--qm-primary)] shrink-0">
                    View →
                  </span>
                </NeuCard>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
