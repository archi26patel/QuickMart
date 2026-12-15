'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bell, BellOff, BellRing, CheckCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useQuickMartStore } from '@/store/useQuickMartStore';
import { notificationService, resolveNotificationHref } from '@/services';
import {
  disableDesktopNotifications,
  enableDesktopNotifications,
  getDesktopNotificationStatus,
} from '@/lib/utils/desktopNotifications';
import { formatRelativeTime } from '@/lib/utils/format';
import { NeuBadge, NeuButton, NeuDrawer } from '@/components/ui';
import type { UserRole } from '@/types';

export function NotificationBell({ roleOverride }: { roleOverride?: UserRole }) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<'ALL' | 'UNREAD'>('ALL');
  const hydrated = useQuickMartStore((s) => s.hydrated);
  const session = useQuickMartStore((s) => s.session);
  const refresh = useQuickMartStore((s) => s.refresh);
  const revision = useQuickMartStore((s) => s.revision);

  const role = roleOverride ?? session?.role ?? 'BUYER';
  const effectiveUserId =
    session && session.role === role ? session.userId : undefined;

  void revision;

  const items = hydrated
    ? notificationService.getForRoleOrUser(role, effectiveUserId)
    : [];
  const unreadCount = items.filter((n) => !n.isRead).length;
  const readCount = items.length - unreadCount;
  const visibleItems = filter === 'UNREAD' ? items.filter((n) => !n.isRead) : items;
  const desktopStatus = hydrated ? getDesktopNotificationStatus() : 'unsupported';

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
    <>
      <NeuButton
        size="icon"
        variant="default"
        onClick={() => setOpen(true)}
        aria-label={`Open notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        className="relative"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -top-1 -right-1 h-5 min-w-5 px-1 rounded-full bg-[var(--qm-primary)] text-[var(--qm-primary-fg)] text-[10px] font-bold flex items-center justify-center shadow"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </NeuButton>

      <NeuDrawer open={open} onClose={() => setOpen(false)} title="Notifications">
        <div className="space-y-4">
          {/* Desktop Notification Opt-In Bar */}
          {desktopStatus !== 'unsupported' && (
            <div className="neu-inset-sm rounded-[14px] px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {desktopStatus === 'granted' ? (
                  <BellRing className="h-4 w-4 text-[var(--qm-primary)] shrink-0" />
                ) : (
                  <BellOff className="h-4 w-4 text-[var(--qm-text-muted)] shrink-0" />
                )}
                <span className="text-[11px] font-semibold text-[var(--qm-text)] truncate">
                  {desktopStatus === 'granted'
                    ? 'Desktop alerts enabled'
                    : desktopStatus === 'denied'
                      ? 'Blocked in browser settings'
                      : 'Get browser desktop alerts'}
                </span>
              </div>
              {desktopStatus !== 'denied' && (
                <NeuButton
                  size="sm"
                  variant={desktopStatus === 'granted' ? 'ghost' : 'secondary'}
                  onClick={handleDesktopToggle}
                  className="h-7 px-2.5 text-[11px] shrink-0"
                >
                  {desktopStatus === 'granted' ? 'Mute' : 'Enable'}
                </NeuButton>
              )}
            </div>
          )}

          {!session && role === 'BUYER' && (
            <div className="rounded-[14px] bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-xs text-[var(--qm-text)] flex items-center justify-between gap-2">
              <span>Sign in for personal order &amp; support alerts.</span>
              <Link
                href="/login"
                onClick={() => setOpen(false)}
                className="font-bold text-[var(--qm-primary)] hover:underline shrink-0"
              >
                Sign In →
              </Link>
            </div>
          )}

          {/* Filter & Bulk Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="neu-inset-sm inline-flex rounded-[12px] p-1 gap-1">
              <button
                type="button"
                onClick={() => setFilter('ALL')}
                className={`px-2.5 py-1 rounded-[9px] text-[11px] font-bold cursor-pointer transition-all ${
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
                className={`px-2.5 py-1 rounded-[9px] text-[11px] font-bold cursor-pointer transition-all ${
                  filter === 'UNREAD'
                    ? 'neu-raised-sm text-[var(--qm-primary)]'
                    : 'text-[var(--qm-text-muted)]'
                }`}
              >
                Unread ({unreadCount})
              </button>
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <NeuButton
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    notificationService.markAllAsRead(role, effectiveUserId);
                    refresh();
                  }}
                >
                  <CheckCheck className="h-3.5 w-3.5" /> Mark all read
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
                  title="Clear read notifications"
                >
                  <Trash2 className="h-3.5 w-3.5 text-[var(--qm-text-muted)]" /> Clear read
                </NeuButton>
              )}
            </div>
          </div>

          {visibleItems.length === 0 ? (
            <div className="neu-inset rounded-[16px] p-6 text-center text-sm text-[var(--qm-text-muted)]">
              {filter === 'UNREAD' ? 'No unread notifications.' : 'No notifications yet.'}
            </div>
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
                      setOpen(false);
                    }}
                    className={`group block rounded-[16px] p-3.5 transition-all cursor-pointer hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--qm-primary)] ${
                      n.isRead
                        ? 'neu-inset-sm opacity-80 hover:opacity-100'
                        : 'neu-raised-sm border-l-4 border-l-[var(--qm-primary)] hover:shadow-[var(--qm-shadow-raised-lg)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold text-[var(--qm-text)] group-hover:text-[var(--qm-primary)] transition-colors">
                        {n.title}
                      </p>
                      <NeuBadge tone={n.isRead ? 'neutral' : 'primary'}>{n.type}</NeuBadge>
                    </div>
                    <p className="text-xs text-[var(--qm-text-muted)] mt-1">{n.message}</p>
                    <div className="flex items-center justify-between mt-2.5">
                      <span className="text-[11px] text-[var(--qm-text-muted)]">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                      <span className="text-xs font-semibold text-[var(--qm-primary)] group-hover:underline">
                        View →
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}

          {role === 'BUYER' && (
            <div className="pt-2 border-t border-[var(--qm-border-subtle)] text-center">
              <Link
                href="/notifications"
                onClick={() => setOpen(false)}
                className="text-xs font-bold text-[var(--qm-primary)] hover:underline"
              >
                Open Full Notification Center →
              </Link>
            </div>
          )}
        </div>
      </NeuDrawer>
    </>
  );
}
