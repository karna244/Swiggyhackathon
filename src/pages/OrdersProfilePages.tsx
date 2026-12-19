import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Heart,
  Bell,
  LogOut,
  Receipt,
  MapPin,
  Navigation,
} from 'lucide-react';
import type {
  DeliveryLocation,
  FoodItem,
  IndividualOrder,
  NotificationItem,
  User,
} from '../types';
import { apiRequest, formatINR, formatRelativeTime, STAGE_LABELS } from '../lib/api';
import { GoogleMapLocationPicker } from '../components/GoogleMapLocationPicker';
import { LiveDeliveryTrackerMap } from '../components/LiveDeliveryTrackerMap';
import type { RoutePath } from '../components/Header';

function formatPaymentLabel(method: string, detail?: string): string {
  const map: Record<string, string> = {
    upi: 'UPI',
    card: 'Card',
    wallet: 'Wallet',
    netbanking: 'Net Banking',
    paylater: 'Pay Later',
    cash: 'COD',
  };
  const label = map[method] || method.toUpperCase();
  return detail ? `${label} · ${detail}` : label;
}

export function ConfirmationPage({
  order,
  deliveryLocation,
  navigate,
}: {
  order: IndividualOrder;
  deliveryLocation: DeliveryLocation;
  navigate: (r: RoutePath, param?: string) => void;
}) {
  const targetLocation = order.deliveryLocation || deliveryLocation;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="cb-card p-6 sm:p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <div>
          <p className="text-xs font-semibold text-[#15803D]">Simulated Payment Confirmed</p>
          <h1 className="text-2xl font-extrabold text-[#1C1917] mt-1">
            Order {order.orderCode}
          </h1>
          <p className="text-sm text-[#665F57] mt-1 inline-flex items-center justify-center gap-1.5 flex-wrap">
            <span>{order.restaurantName}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#FC8019]" />
              {targetLocation.address}
            </span>
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#FAF9F7] border border-[#E8E3DC] grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left text-sm tabular-nums">
          <div>
            <p className="text-xs text-[#665F57]">Amount Paid</p>
            <p className="font-mono font-bold text-lg text-[#1C1917]">{formatINR(order.finalPayable)}</p>
          </div>
          <div>
            <p className="text-xs text-[#665F57]">Payment Method</p>
            <p className="font-semibold text-[#1C1917] text-xs mt-1">
              {formatPaymentLabel(order.paymentMethod, order.paymentDetail)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#665F57]">
              {order.orderType === 'group' ? 'Shared Group OTP' : 'Delivery OTP'}
            </p>
            <p className="font-mono font-bold text-lg text-[#FC8019] tracking-widest">
              {order.pickupOtp}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#665F57]">Total Savings</p>
            <p className="font-mono font-semibold text-lg text-[#15803D]">
              {formatINR(order.groupDiscount + order.estimatedDeliverySavings)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-1">
          {order.groupOrderId && (
            <button
              onClick={() => navigate('group-detail', order.groupOrderId)}
              className="px-5 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-semibold"
            >
              Open Group Room
            </button>
          )}
          <button
            onClick={() => navigate('orders')}
            className="px-5 py-2.5 rounded-xl border border-[#E8E3DC] text-sm font-semibold text-[#1C1917]"
          >
            View My Orders
          </button>
        </div>
      </div>

      {/* Instant Live Delivery Rider Movement Map */}
      <LiveDeliveryTrackerMap
        destination={targetLocation}
        restaurantName={order.restaurantName}
        orderCode={order.orderCode}
        orderStage={STAGE_LABELS[order.stage] || order.stage}
        isDelivered={order.stage === 'completed'}
      />
    </div>
  );
}

export function OrdersPage({
  user,
  deliveryLocation,
  navigate,
}: {
  user: User | null;
  deliveryLocation: DeliveryLocation;
  navigate: (r: RoutePath, param?: string) => void;
}) {
  const [orders, setOrders] = useState<IndividualOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [trackingOrderId, setTrackingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiRequest<{ orders: IndividualOrder[] }>('/api/orders/my')
      .then((res) => setOrders(res.orders))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Receipt className="w-8 h-8 text-[#FC8019] mx-auto" />
        <h1 className="text-2xl font-bold text-[#1C1917]">Sign in to view your orders</h1>
        <p className="text-sm text-[#665F57]">Track live delivery movements, OTPs, and past receipts.</p>
        <button
          onClick={() => navigate('auth')}
          className="px-6 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-3xl font-extrabold text-[#1C1917]">My Orders</h1>
        <p className="text-sm text-[#665F57] mt-1">
          Live Google Maps rider tracking, payment receipts, and delivery OTPs.
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-28 rounded-xl bg-[#F3EFEA] animate-pulse" />
          <div className="h-28 rounded-xl bg-[#F3EFEA] animate-pulse" />
        </div>
      ) : orders.length === 0 ? (
        <div className="cb-card p-10 text-center space-y-3">
          <p className="font-semibold text-[#1C1917]">You haven't placed an order yet.</p>
          <button
            onClick={() => navigate('groups')}
            className="px-5 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-semibold"
          >
            Explore Active Groups
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const isTracking = trackingOrderId === o.id;
            const target = o.deliveryLocation || deliveryLocation;
            return (
              <div key={o.id} className="cb-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-mono text-[#665F57]">
                      {o.orderCode} · {o.orderType.toUpperCase()} · {STAGE_LABELS[o.stage] || o.stage} ·{' '}
                      {formatRelativeTime(o.createdAt)}
                    </p>
                    <h2 className="text-lg font-bold text-[#1C1917]">{o.restaurantName}</h2>
                    <p className="text-xs text-[#665F57]">
                      {o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                    </p>
                    <p className="text-xs text-[#665F57] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#FC8019]" />
                        {target.address}
                      </span>
                      <span>
                        Paid: <strong className="text-[#1C1917]">{formatPaymentLabel(o.paymentMethod, o.paymentDetail)}</strong>
                      </span>
                      <span>
                        {o.orderType === 'group' ? 'Shared OTP:' : 'OTP:'}{' '}
                        <span className="font-mono font-bold text-[#FC8019] tracking-wider">
                          {o.pickupOtp}
                        </span>
                      </span>
                    </p>
                  </div>
                  <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0 tabular-nums">
                    <p className="text-lg font-bold font-mono text-[#1C1917]">
                      {formatINR(o.finalPayable)}
                    </p>
                    <p
                      className={`text-xs font-semibold ${
                        o.paymentStatus === 'refunded' ? 'text-[#B91C1C]' : 'text-[#15803D]'
                      }`}
                    >
                      {o.paymentStatus === 'refunded'
                        ? 'Refunded (sim)'
                        : `Saved ${formatINR(o.groupDiscount + o.estimatedDeliverySavings)}`}
                    </p>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setTrackingOrderId(isTracking ? null : o.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFF4EB] border border-[#FFE3CC] text-xs font-semibold text-[#FC8019] hover:bg-[#FC8019] hover:text-white transition-colors"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>{isTracking ? 'Hide Live Map' : 'Track Live Map'}</span>
                      </button>
                      {o.groupOrderId && (
                        <button
                          onClick={() => navigate('group-detail', o.groupOrderId)}
                          className="text-xs font-semibold text-[#1C1917] hover:text-[#FC8019] hover:underline"
                        >
                          Group →
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {isTracking && (
                  <div className="pt-2 border-t border-[#F0EBE4]">
                    <LiveDeliveryTrackerMap
                      destination={target}
                      restaurantName={o.restaurantName}
                      orderCode={o.orderCode}
                      orderStage={STAGE_LABELS[o.stage] || o.stage}
                      isDelivered={o.stage === 'completed'}
                      compact
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function ProfilePage({
  user,
  deliveryLocation,
  onChangeDeliveryLocation,
  allItems,
  notifications,
  onMarkAllRead,
  onSignOut,
  navigate,
  onNotify,
}: {
  user: User | null;
  deliveryLocation: DeliveryLocation;
  onChangeDeliveryLocation: (loc: DeliveryLocation) => void;
  allItems: FoodItem[];
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onSignOut: () => void;
  navigate: (r: RoutePath, param?: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}) {
  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-2xl font-bold text-[#1C1917]">Sign in to view your profile</h1>
        <button
          onClick={() => navigate('auth')}
          className="px-6 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-semibold"
        >
          Sign In
        </button>
      </div>
    );
  }

  const favItems = allItems.filter((fi) => user.favourites.includes(fi.id));

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="cb-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#15803D]">
            Verified {user.role} account (demo)
          </p>
          <h1 className="text-2xl font-extrabold text-[#1C1917] mt-0.5">{user.name}</h1>
          <p className="text-sm text-[#665F57] truncate">
            {user.email}
            {user.studentId ? ` · ID ${user.studentId}` : ''}
          </p>
          <p className="text-xs text-[#665F57] mt-1 inline-flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[#FC8019]" />
            <span>{deliveryLocation.address}</span>
          </p>
        </div>
        <button
          onClick={onSignOut}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#E8E3DC] hover:bg-[#FAF9F7] text-sm font-semibold text-[#1C1917] w-fit shrink-0"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>

      {/* Saved Google Maps Delivery Location */}
      <div className="cb-card p-6">
        <GoogleMapLocationPicker
          value={deliveryLocation}
          onChange={onChangeDeliveryLocation}
          heightClass="h-64"
          label="Saved Default Delivery Location (Google Maps)"
        />
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Referral */}
        <div className="cb-card p-6 space-y-4">
          <h2 className="text-base font-bold text-[#1C1917]">Referral Tracking</h2>
          <div className="p-4 rounded-xl bg-[#FAF9F7] border border-[#E8E3DC] flex items-center justify-between">
            <div>
              <p className="text-xs text-[#665F57]">Your CampusBite Referral Code</p>
              <p className="text-xl font-mono font-bold text-[#FC8019]">{user.referralCode}</p>
            </div>
            <button
              onClick={() => {
                navigator.clipboard?.writeText(user.referralCode).catch(() => {});
                onNotify('info', 'Referral code copied');
              }}
              className="p-2 rounded-lg border border-[#E8E3DC] bg-white"
            >
              <Copy className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#665F57]">
            <strong className="text-[#1C1917] font-mono tabular-nums">{user.referralCount}</strong>{' '}
            friends joined using your code.
          </p>
        </div>

        {/* Notifications */}
        <div className="cb-card p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1C1917] inline-flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#FC8019]" />
              Notifications
            </h2>
            {notifications.some((n) => !n.isRead) && (
              <button
                onClick={onMarkAllRead}
                className="text-xs font-semibold text-[#FC8019] hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="text-xs text-[#665F57] py-4">No notifications yet.</p>
          ) : (
            <ul className="divide-y divide-[#F0EBE4] max-h-64 overflow-y-auto">
              {notifications.map((n) => (
                <li key={n.id} className="py-2.5">
                  <p className={`text-xs ${n.isRead ? 'text-[#665F57]' : 'font-bold text-[#1C1917]'}`}>
                    {n.title}
                  </p>
                  <p className="text-xs text-[#665F57] mt-0.5">{n.message}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Favourites */}
      <div className="cb-card p-6">
        <h2 className="text-base font-bold text-[#1C1917] inline-flex items-center gap-2 mb-4">
          <Heart className="w-4 h-4 text-[#FC8019]" />
          Saved Favourites ({favItems.length})
        </h2>
        {favItems.length === 0 ? (
          <p className="text-sm text-[#665F57]">Tap the heart icon on any dish to save it here.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {favItems.map((fi) => (
              <button
                key={fi.id}
                onClick={() => navigate('restaurant', fi.restaurantId)}
                className="p-3 rounded-xl border border-[#E8E3DC] hover:border-[#FC8019] text-left"
              >
                <p className="text-sm font-bold text-[#1C1917]">{fi.name}</p>
                <p className="text-xs font-mono text-[#15803D] mt-0.5 tabular-nums">
                  Group {formatINR(fi.groupPrice)} · Solo {formatINR(fi.individualPrice)}
                </p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
