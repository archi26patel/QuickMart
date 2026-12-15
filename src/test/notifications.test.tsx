import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'sonner';
import { initializeDemoData } from '@/lib/seed';
import {
  authService,
  cartService,
  checkoutService,
  deliveryService,
  notificationService,
  orderService,
  paymentService,
  productService,
  resolveNotificationHref,
  sellerService,
  supportService,
  warehouseService,
} from '@/services';
import { useQuickMartStore } from '@/store/useQuickMartStore';
import { NotificationBell } from '@/components/shared/NotificationBell';
import { StoreProvider } from '@/context/StoreProvider';

const { mockPush } = vi.hoisted(() => ({
  mockPush: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
}));

vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    onClick,
    className,
  }: {
    href: string;
    children: React.ReactNode;
    onClick?: React.MouseEventHandler<HTMLAnchorElement>;
    className?: string;
  }) => (
    <a
      href={href}
      onClick={(e) => {
        e.preventDefault();
        onClick?.(e);
      }}
      className={className}
    >
      {children}
    </a>
  ),
}));

describe('Notifications Pipeline & Bell UI', () => {
  it('portals NotificationBell drawer to document.body outside backdrop-blur header', () => {
    initializeDemoData();
    authService.login('admin@quickmart.demo', 'demo123', 'ADMIN');
    useQuickMartStore.getState().hydrate();

    const { container } = render(
      <header className="backdrop-blur-md">
        <NotificationBell roleOverride="ADMIN" />
      </header>
    );

    expect(screen.getByTestId('notification-unread-badge')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Open notifications/i }));

    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    // Crucial: dialog must render into document.body, NOT inside <header>
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.contains(dialog)).toBe(true);
    const titleEl = screen.getByText('Pending Seller & Product Approvals');
    expect(titleEl).toBeInTheDocument();
    expect(titleEl.closest('a')).toHaveAttribute('href', '/admin/sellers');

    // Clicking the notification text itself marks read, closes drawer, and targets the link
    fireEvent.click(titleEl);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('notification-unread-badge')).toBeNull();

    // Re-open to verify Clear read clears read notifications
    fireEvent.click(screen.getByRole('button', { name: /Open notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: /Clear read/i }));
    expect(screen.getByText('No notifications yet.')).toBeInTheDocument();
  });

  it('resolves fallback destinations cleanly when linkUrl is omitted', () => {
    expect(
      resolveNotificationHref({
        recipientRole: 'SELLER',
        type: 'ORDER',
        linkUrl: '/seller/orders',
      })
    ).toBe('/seller/orders');
    expect(
      resolveNotificationHref({
        recipientRole: 'WAREHOUSE',
        type: 'INVENTORY',
      })
    ).toBe('/warehouse/inventory');
    expect(
      resolveNotificationHref({
        recipientRole: 'BUYER',
        type: 'SUPPORT',
      })
    ).toBe('/tickets');
  });

  it('isolates notifications strictly by role and userId across portals', () => {
    initializeDemoData();

    notificationService.notify({
      recipientUserId: 'usr_admin_1',
      recipientRole: 'ADMIN',
      title: 'Admin Only Alert',
      message: 'Private admin alert',
      type: 'SYSTEM',
    });

    // Buyer bell should never receive Admin user-targeted alert even if same userId is passed
    const buyerView = notificationService.getForRoleOrUser('BUYER', 'usr_admin_1');
    expect(buyerView.some((n) => n.title === 'Admin Only Alert')).toBe(false);

    const adminView = notificationService.getForRoleOrUser('ADMIN', 'usr_admin_1');
    expect(adminView.some((n) => n.title === 'Admin Only Alert')).toBe(true);
  });

  it('delivers notifications across order handover, rider OTP, support, and refunds', () => {
    initializeDemoData();
    authService.login('buyer@quickmart.demo', 'demo123', 'BUYER');
    cartService.addItem('prd_1', 1);
    const order = checkoutService.placeOrder({
      customerId: 'usr_buyer_1',
      customerName: 'Aarav Sharma',
      addressId: 'addr_1',
      paymentMethod: 'UPI_DEMO',
    }).order!;

    // Seller marks READY -> jumps directly to PICKING -> Warehouse must receive picking notification
    orderService.updateSellerFulfillment(order.id, 'sel_1', 'READY', {
      id: 'usr_seller_1',
      role: 'SELLER',
      sellerId: 'sel_1',
    });
    expect(
      notificationService
        .getForRoleOrUser('WAREHOUSE', 'usr_warehouse_1')
        .some((n) => n.title.includes(order.orderNumber) && n.title.includes('Picking'))
    ).toBe(true);

    warehouseService.completePicking(order.id, { id: 'usr_warehouse_1', role: 'WAREHOUSE' });
    warehouseService.completePackingAndReady(order.id, {
      id: 'usr_warehouse_1',
      role: 'WAREHOUSE',
    });

    deliveryService.acceptTask(order.id, 'del_1');
    deliveryService.confirmPickup(order.id, 'del_1');
    deliveryService.markOutForDelivery(order.id, 'del_1');
    deliveryService.completeDeliveryWithOtp(order.id, 'del_1', order.deliveryOtpDemo);

    // Rider receives payout notification & Seller receives delivery notification
    expect(
      notificationService
        .getForRoleOrUser('DELIVERY', 'usr_delivery_1')
        .some((n) => n.title.includes('Payout Credited') && n.message.includes(order.orderNumber))
    ).toBe(true);
    expect(
      notificationService
        .getForRoleOrUser('SELLER', 'usr_seller_1')
        .some((n) => n.title === `Order ${order.orderNumber} Delivered`)
    ).toBe(true);

    // Support updates ticket status -> Buyer receives ticket status notification
    const ticket = supportService.getByCustomer('usr_buyer_1')[0];
    supportService.updateStatus(ticket.id, 'RESOLVED');
    expect(
      notificationService
        .getForRoleOrUser('BUYER', 'usr_buyer_1')
        .some((n) => n.title.includes(ticket.ticketNumber) && n.title.includes('RESOLVED'))
    ).toBe(true);

    // Ensure sel_1 has sufficient available payout balance (> ₹100) then request payout -> Admin notified
    const premiumSku = productService.createProduct(
      {
        name: 'Bulk Organic Saffron Pack',
        sku: 'QM-SAF-900',
        brand: 'FreshHarvest',
        categoryId: 'cat_staples',
        unit: '50 g',
        mrp: 6000,
        sellingPrice: 5000,
        stock: 5,
        description: 'Premium saffron pack for payout threshold test.',
      },
      'sel_1',
      true
    );
    cartService.addItem(premiumSku.id, 4);
    const bulkOrder = checkoutService.placeOrder({
      customerId: 'usr_buyer_1',
      customerName: 'Aarav Sharma',
      addressId: 'addr_1',
      paymentMethod: 'UPI_DEMO',
    }).order!;
    expect(bulkOrder.totalAmount).toBeGreaterThan(15000);

    const payoutRes = sellerService.requestPayout('sel_1');
    expect(payoutRes.ok).toBe(true);
    expect(
      notificationService
        .getForRoleOrUser('ADMIN', 'usr_admin_1')
        .some((n) => n.title.includes('Payout Requested'))
    ).toBe(true);

    // Support refund creation -> Admin & Buyer notified
    const refRes = paymentService.createRefundRequest({
      orderId: order.id,
      reason: 'Quality issue',
      type: 'SUPPORT_GOODWILL',
      amount: 50,
    });
    expect(refRes.ok).toBe(true);
    expect(
      notificationService
        .getForRoleOrUser('ADMIN', 'usr_admin_1')
        .some((n) => n.title.includes(`New Refund Request — ${order.orderNumber}`))
    ).toBe(true);
  });

  it('surfaces live in-app toast immediately and redirects when toast text is clicked', () => {
    initializeDemoData();
    authService.login('buyer@quickmart.demo', 'demo123', 'BUYER');
    mockPush.mockClear();
    const toastSpy = vi.spyOn(toast, 'info').mockImplementation(() => 'toast-live-1');

    render(
      <StoreProvider>
        <NotificationBell roleOverride="BUYER" />
      </StoreProvider>
    );

    // Initial mount should not toast pre-existing demo notifications
    expect(toastSpy).not.toHaveBeenCalled();

    let createdId = '';
    act(() => {
      createdId = notificationService.notify({
        recipientUserId: 'usr_buyer_1',
        recipientRole: 'BUYER',
        title: 'Live Dispatch Alert',
        message: 'Your rider Rohan is 2 mins away.',
        type: 'DELIVERY',
        linkUrl: '/orders/ord_2',
      }).id;
    });

    expect(toastSpy).toHaveBeenCalledTimes(1);
    const [toastTitleNode, toastOptions] = toastSpy.mock.calls[0];
    const toastUtils = render(
      <div>
        {toastTitleNode as React.ReactNode}
        {(toastOptions as { description?: React.ReactNode })?.description}
      </div>
    );

    expect(toastUtils.getByText('Live Dispatch Alert')).toBeInTheDocument();
    expect(toastUtils.getByText('Your rider Rohan is 2 mins away.')).toBeInTheDocument();

    // Clicking the notification text inside the live toast redirects and marks read
    fireEvent.click(toastUtils.getByText('Live Dispatch Alert'));
    expect(mockPush).toHaveBeenCalledWith('/orders/ord_2');
    expect(
      notificationService
        .getForRoleOrUser('BUYER', 'usr_buyer_1')
        .find((n) => n.id === createdId)?.isRead
    ).toBe(true);

    toastSpy.mockRestore();
  });
});
