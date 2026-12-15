import { auditStorage, notificationsStorage, generateId } from '@/lib/storage';
import type { AppNotification, AuditLog, UserRole } from '@/types';

const ROLE_TYPE_ROUTES: Record<UserRole, Partial<Record<AppNotification['type'], string>>> = {
  ADMIN: {
    ORDER: '/admin/orders',
    APPROVAL: '/admin/sellers',
    INVENTORY: '/admin/inventory',
    DELIVERY: '/admin/delivery-partners',
    REFUND: '/admin/refunds',
  },
  SELLER: {
    ORDER: '/seller/orders',
    APPROVAL: '/seller/products',
    INVENTORY: '/seller/inventory',
    REFUND: '/seller/orders',
  },
  WAREHOUSE: {
    INVENTORY: '/warehouse/inventory',
    DELIVERY: '/warehouse/packing',
  },
  DELIVERY: {},
  SUPPORT: {
    REFUND: '/support/refunds',
    ORDER: '/support/orders',
  },
  BUYER: {
    ORDER: '/orders',
    DELIVERY: '/orders',
    REFUND: '/orders',
    SUPPORT: '/tickets',
  },
};

const ROLE_DEFAULT_ROUTES: Record<UserRole, string> = {
  ADMIN: '/admin/dashboard',
  SELLER: '/seller/dashboard',
  WAREHOUSE: '/warehouse/orders',
  DELIVERY: '/delivery/tasks',
  SUPPORT: '/support/tickets',
  BUYER: '/products',
};

/** Resolves a safe internal destination path for a notification, falling back by role and type. */
export function resolveNotificationHref(
  notification: Pick<AppNotification, 'linkUrl' | 'recipientRole' | 'type'>
): string {
  if (notification.linkUrl && notification.linkUrl.startsWith('/')) {
    return notification.linkUrl;
  }
  const role: UserRole = notification.recipientRole ?? 'BUYER';
  return ROLE_TYPE_ROUTES[role]?.[notification.type] ?? ROLE_DEFAULT_ROUTES[role];
}

function matchesRecipient(
  n: AppNotification,
  role?: UserRole,
  userId?: string
): boolean {
  if (userId && n.recipientUserId === userId) {
    return !role || !n.recipientRole || n.recipientRole === role;
  }
  if (role && n.recipientRole === role && !n.recipientUserId) {
    return true;
  }
  return false;
}

export const notificationService = {
  getForRoleOrUser(role?: UserRole, userId?: string): AppNotification[] {
    const all = notificationsStorage.getAll();
    return all.filter((n) => matchesRecipient(n, role, userId));
  },

  getAll(): AppNotification[] {
    return notificationsStorage.getAll();
  },

  notify(input: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>): AppNotification {
    const record: AppNotification = {
      ...input,
      id: generateId('not'),
      isRead: false,
      createdAt: new Date().toISOString(),
    };
    notificationsStorage.add(record);
    return record;
  },

  markAsRead(id: string): void {
    notificationsStorage.markRead(id);
  },

  markAllAsRead(role?: UserRole, userId?: string): void {
    const all = notificationsStorage.getAll();
    const next = all.map((n) =>
      matchesRecipient(n, role, userId) ? { ...n, isRead: true } : n
    );
    notificationsStorage.saveAll(next);
  },

  clearRead(role?: UserRole, userId?: string): void {
    const all = notificationsStorage.getAll();
    const next = all.filter((n) => !(n.isRead && matchesRecipient(n, role, userId)));
    notificationsStorage.saveAll(next);
  },

  logAudit(input: Omit<AuditLog, 'id' | 'createdAt'>): AuditLog {
    const entry: AuditLog = {
      ...input,
      id: generateId('aud'),
      createdAt: new Date().toISOString(),
    };
    auditStorage.add(entry);
    return entry;
  },

  getAuditLogs(): AuditLog[] {
    return auditStorage.getAll();
  },
};
