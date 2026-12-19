import { useState } from 'react';
import {
  CreditCard,
  Smartphone,
  Landmark,
  Banknote,
  ShieldCheck,
  AlertCircle,
  Wallet,
  Clock,
  MapPin,
  Check,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  AdminPolicyConfig,
  CartItem,
  DeliveryLocation,
  GroupOrder,
  Hostel,
  IndividualOrder,
  PaymentMethod,
  Restaurant,
  User,
} from '../types';
import { apiRequest, formatINR } from '../lib/api';
import { GoogleMapLocationPicker } from '../components/GoogleMapLocationPicker';
import type { RoutePath } from '../components/Header';

export interface CheckoutContext {
  mode: 'group' | 'individual';
  group?: GroupOrder;
  restaurant?: Restaurant;
  items: CartItem[];
}

interface CheckoutPageProps {
  context: CheckoutContext;
  policy: AdminPolicyConfig;
  user: User | null;
  hostels: Hostel[];
  deliveryLocation: DeliveryLocation;
  onChangeDeliveryLocation: (loc: DeliveryLocation) => void;
  onOrderConfirmed: (order: IndividualOrder) => void;
  navigate: (r: RoutePath, param?: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

const UPI_APPS = ['Google Pay', 'PhonePe', 'Paytm UPI', 'BHIM UPI'];
const WALLETS = [
  { name: 'Swiggy Money', hint: '₹450 demo balance' },
  { name: 'Amazon Pay', hint: 'Linked demo wallet' },
  { name: 'Paytm Wallet', hint: 'Instant one-tap' },
  { name: 'MobiKwik', hint: 'SuperCash eligible' },
];
const QUICK_BANKS = ['HDFC Bank', 'ICICI Bank', 'SBI', 'Axis Bank', 'Kotak Mahindra'];
const ALL_BANKS = [
  ...QUICK_BANKS,
  'Punjab National Bank',
  'Bank of Baroda',
  'Canara Bank',
  'IDFC First Bank',
  'Yes Bank',
];
const PAY_LATER_APPS = [
  { name: 'Simpl', hint: '0% interest · Pay in 15 days' },
  { name: 'LazyPay', hint: 'Instant credit simulation' },
  { name: 'Swiggy Pay Later', hint: 'Bi-monthly demo bill' },
];

function formatCardNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function detectCardBrand(num: string): string {
  const digits = num.replace(/\D/g, '');
  if (digits.startsWith('4')) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(digits)) return 'Mastercard';
  if (/^(60|65|81|82)/.test(digits)) return 'RuPay';
  if (/^3[47]/.test(digits)) return 'Amex';
  return 'Card';
}

export function CheckoutPage({
  context,
  policy,
  user,
  hostels,
  deliveryLocation,
  onChangeDeliveryLocation,
  onOrderConfirmed,
  navigate,
  onNotify,
}: CheckoutPageProps) {
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [showMapPicker, setShowMapPicker] = useState(false);

  // Payment sub-states (all simulated for demo)
  const [upiApp, setUpiApp] = useState(UPI_APPS[0]);
  const [upiId, setUpiId] = useState('');
  const [upiVerified, setUpiVerified] = useState(false);

  const [cardNumber, setCardNumber] = useState('');
  const [cardName, setCardName] = useState(user?.name || '');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvv, setCardCvv] = useState('');

  const [walletName, setWalletName] = useState(WALLETS[0].name);
  const [bankName, setBankName] = useState(QUICK_BANKS[0]);
  const [payLaterProvider, setPayLaterProvider] = useState(PAY_LATER_APPS[0].name);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const isGroup = context.mode === 'group' && context.group;
  const activeTier = isGroup ? context.group!.activeTier : 'individual';

  const getPrice = (item: CartItem) =>
    activeTier === 'full_group'
      ? item.groupPrice
      : activeTier === 'basic_group'
        ? item.basicGroupPrice
        : item.individualPrice;

  const foodSolo = context.items.reduce((s, i) => s + i.individualPrice * i.quantity, 0);
  const foodApplied = context.items.reduce((s, i) => s + getPrice(i) * i.quantity, 0);
  const groupDiscount = Math.max(0, foodSolo - foodApplied);
  const itemCount = context.items.reduce((s, i) => s + i.quantity, 0);
  const packagingFee = itemCount * policy.packagingFeePerItem;
  const platformFee = policy.platformFeePerOrder;
  const deliveryFeeCharged =
    activeTier === 'full_group'
      ? policy.groupDeliveryFeePerStudent
      : activeTier === 'basic_group'
        ? Math.round((policy.individualDeliveryFeeCharged + policy.groupDeliveryFeePerStudent) / 2)
        : policy.individualDeliveryFeeCharged;
  const deliverySavings =
    isGroup && activeTier !== 'individual'
      ? Math.max(0, policy.individualDeliveryFeeCharged - deliveryFeeCharged)
      : 0;
  const tax = Math.round((foodApplied + packagingFee) * 0.05 * 100) / 100;
  const finalPayable =
    Math.round((foodApplied + packagingFee + platformFee + deliveryFeeCharged + tax) * 100) / 100;

  const allowCash = context.restaurant?.allowCashOnDelivery ?? true;

  const resolvePaymentDetail = (): { ok: boolean; detail: string; err?: string } => {
    if (method === 'upi') {
      const trimmed = upiId.trim();
      if (trimmed && !/^[\w.-]+@[\w.-]+$/.test(trimmed)) {
        return { ok: false, detail: '', err: 'Enter a valid UPI ID (e.g., name@okhdfcbank) or leave blank to use the selected app.' };
      }
      return { ok: true, detail: trimmed ? `${trimmed}` : upiApp };
    }
    if (method === 'card') {
      const digits = cardNumber.replace(/\D/g, '');
      if (digits.length < 12) {
        return { ok: false, detail: '', err: 'Enter a valid demo card number (12–16 digits).' };
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        return { ok: false, detail: '', err: 'Enter card expiry in MM/YY format.' };
      }
      if (cardCvv.replace(/\D/g, '').length < 3) {
        return { ok: false, detail: '', err: 'Enter a 3 or 4 digit demo CVV.' };
      }
      const brand = detectCardBrand(digits);
      return { ok: true, detail: `${brand} •••• ${digits.slice(-4)}` };
    }
    if (method === 'wallet') return { ok: true, detail: walletName };
    if (method === 'netbanking') return { ok: true, detail: bankName };
    if (method === 'paylater') return { ok: true, detail: payLaterProvider };
    return { ok: true, detail: 'Cash on Delivery' };
  };

  const handlePay = async () => {
    if (!user) {
      navigate('auth');
      return;
    }
    const validation = resolvePaymentDetail();
    if (!validation.ok) {
      setError(validation.err || 'Please complete your payment details.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      if (isGroup) {
        const res = await apiRequest<{ order: IndividualOrder }>(
          `/api/groups/${context.group!.id}/checkout`,
          {
            method: 'POST',
            body: JSON.stringify({
              paymentMethod: method,
              paymentDetail: validation.detail,
              deliveryLocation,
            }),
          }
        );
        onNotify(
          'success',
          `Payment confirmed (${res.order.orderCode})`,
          `Paid via ${validation.detail} (simulated).`
        );
        onOrderConfirmed(res.order);
      } else {
        const hostelId = user.hostelId || hostels[0]?.id;
        const res = await apiRequest<{ order: IndividualOrder }>('/api/orders/individual', {
          method: 'POST',
          body: JSON.stringify({
            restaurantId: context.restaurant?.id,
            hostelId,
            deliveryLocation,
            items: context.items.map((i) => ({
              foodItemId: i.foodItemId,
              quantity: i.quantity,
              preferences: i.preferences,
            })),
            paymentMethod: method,
            paymentDetail: validation.detail,
          }),
        });
        onNotify(
          'success',
          `Order ${res.order.orderCode} placed`,
          `Paid via ${validation.detail} (simulated).`
        );
        onOrderConfirmed(res.order);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const methods: Array<{
    key: PaymentMethod;
    label: string;
    desc: string;
    icon: typeof Smartphone;
    disabled?: boolean;
  }> = [
    { key: 'upi', label: 'UPI', desc: 'Google Pay, PhonePe, Paytm, BHIM or UPI ID', icon: Smartphone },
    { key: 'card', label: 'Credit / Debit Card', desc: 'Visa, Mastercard, RuPay, Amex (demo)', icon: CreditCard },
    { key: 'wallet', label: 'Wallets', desc: 'Swiggy Money, Amazon Pay, Paytm, MobiKwik', icon: Wallet },
    { key: 'netbanking', label: 'Net Banking', desc: 'HDFC, ICICI, SBI, Axis, Kotak & more', icon: Landmark },
    { key: 'paylater', label: 'Pay Later', desc: 'Simpl, LazyPay, Swiggy Pay Later', icon: Clock },
    {
      key: 'cash',
      label: 'Cash on Delivery (COD)',
      desc: allowCash ? 'Pay rider at your pinned drop-off spot' : 'Unavailable for this restaurant',
      icon: Banknote,
      disabled: !allowCash,
    },
  ];

  const handleVerifyUpi = () => {
    const trimmed = upiId.trim();
    if (!/^[\w.-]+@[\w.-]+$/.test(trimmed)) {
      setUpiVerified(false);
      setError('Enter a valid UPI ID such as name@okaxis to verify.');
      return;
    }
    setError('');
    setUpiVerified(true);
    onNotify('info', 'UPI ID verified (simulated)', trimmed);
  };

  const selectedDetailPreview =
    method === 'upi'
      ? upiId.trim() || upiApp
      : method === 'card'
        ? cardNumber.replace(/\D/g, '').length >= 4
          ? `${detectCardBrand(cardNumber)} •••• ${cardNumber.replace(/\D/g, '').slice(-4)}`
          : 'Card'
        : method === 'wallet'
          ? walletName
          : method === 'netbanking'
            ? bankName
            : method === 'paylater'
              ? payLaterProvider
              : 'Cash on Delivery';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        onClick={() => (isGroup ? navigate('group-detail', context.group!.id) : navigate('explore'))}
        className="text-xs font-semibold text-[#665F57] hover:text-[#1C1917]"
      >
        ← Back
      </button>

      <div>
        <h1 className="text-3xl font-extrabold text-[#1C1917]">Checkout & Payment</h1>
        <p className="text-sm text-[#665F57] mt-1">
          {isGroup
            ? `Paying separately for your share in "${context.group!.title}" (${context.group!.code})`
            : `Solo order from ${context.restaurant?.name || 'restaurant'} — standard menu pricing applies.`}
        </p>
      </div>

      {!isGroup && (
        <div className="p-4 rounded-xl bg-[#FFF4EB] border border-[#FFE3CC] text-sm text-[#9A3412] flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">No CampusBite group discount applied</p>
            <p className="text-xs mt-0.5">
              Individual orders pay full restaurant menu price and solo delivery fee ({formatINR(policy.individualDeliveryFeeCharged)}).
              Join a group order to unlock savings.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Delivery Pin, Items & Payment Selector */}
        <div className="lg:col-span-7 space-y-6">
          {/* Google Maps Delivery Location Card */}
          <div className="cb-card p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#FC8019] inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  <span>Google Maps Delivery Drop-Off</span>
                </p>
                <p className="text-sm font-bold text-[#1C1917] mt-1">{deliveryLocation.address}</p>
                <p className="text-xs text-[#665F57] font-mono tabular-nums mt-0.5">
                  {deliveryLocation.lat.toFixed(5)}, {deliveryLocation.lng.toFixed(5)}
                  {deliveryLocation.landmark ? ` · ${deliveryLocation.landmark}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowMapPicker((v) => !v)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E8E3DC] hover:border-[#FC8019] text-xs font-semibold text-[#1C1917] shrink-0"
              >
                <span>{showMapPicker ? 'Hide Map' : 'Change on Map'}</span>
                {showMapPicker ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
            {showMapPicker && (
              <div className="pt-2 border-t border-[#F0EBE4]">
                <GoogleMapLocationPicker
                  value={deliveryLocation}
                  onChange={onChangeDeliveryLocation}
                  heightClass="h-56"
                  compact
                  label="Adjust Exact Drop-Off Pin"
                />
              </div>
            )}
          </div>

          <div className="cb-card p-6">
            <h2 className="text-base font-bold text-[#1C1917] mb-3">Your Items</h2>
            <div className="divide-y divide-[#F0EBE4]">
              {context.items.map((item) => (
                <div key={item.foodItemId} className="py-3 flex justify-between gap-4 text-sm">
                  <div>
                    <p className="font-semibold text-[#1C1917]">
                      {item.quantity} × {item.name}
                    </p>
                    <p className="text-xs text-[#665F57]">
                      Applied tier: {activeTier.replace('_', ' ')}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-semibold text-[#1C1917]">
                      {formatINR(getPrice(item) * item.quantity)}
                    </p>
                    {groupDiscount > 0 && (
                      <p className="text-xs text-[#665F57] line-through">
                        {formatINR(item.individualPrice * item.quantity)}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Upgraded 6-Method Payment Suite */}
          <div className="cb-card p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#1C1917]">Payment Methods (Simulated)</h2>
              <span className="text-[11px] font-medium text-[#665F57]">No real money charged</span>
            </div>

            <div className="space-y-2.5">
              {methods.map((m) => {
                const Icon = m.icon;
                const active = method === m.key;
                return (
                  <div
                    key={m.key}
                    className={`rounded-xl border transition-colors ${
                      active ? 'border-[#FC8019] bg-[#FFF8F2]' : 'border-[#E8E3DC] bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={m.disabled}
                      onClick={() => {
                        setMethod(m.key);
                        setError('');
                      }}
                      className="w-full p-4 text-left flex items-center gap-3.5 disabled:opacity-45"
                    >
                      <Icon className={`w-5 h-5 shrink-0 ${active ? 'text-[#FC8019]' : 'text-[#665F57]'}`} />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-[#1C1917]">{m.label}</p>
                        <p className="text-xs text-[#665F57] truncate">{m.desc}</p>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border-2 shrink-0 ${
                          active ? 'border-[#FC8019] bg-[#FC8019]' : 'border-[#D6CFC5]'
                        }`}
                      />
                    </button>

                    {/* Expanded Payment Method Details */}
                    {active && m.key === 'upi' && (
                      <div className="px-4 pb-4 pt-1 border-t border-[#FFE3CC] space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
                          {UPI_APPS.map((app) => (
                            <button
                              key={app}
                              type="button"
                              onClick={() => {
                                setUpiApp(app);
                                setUpiId('');
                                setUpiVerified(false);
                              }}
                              className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                                !upiId && upiApp === app
                                  ? 'border-[#FC8019] bg-white text-[#FC8019] shadow-sm'
                                  : 'border-[#E8E3DC] bg-white/70 text-[#1C1917] hover:bg-white'
                              }`}
                            >
                              {app}
                            </button>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={upiId}
                            onChange={(e) => {
                              setUpiId(e.target.value);
                              setUpiVerified(false);
                            }}
                            placeholder="Or enter UPI ID (e.g., name@okhdfcbank)"
                            className="flex-1 px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyUpi}
                            className="px-3.5 py-2 rounded-lg border border-[#E8E3DC] bg-white hover:border-[#15803D] text-xs font-semibold text-[#1C1917] shrink-0"
                          >
                            {upiVerified ? (
                              <span className="inline-flex items-center gap-1 text-[#15803D]">
                                <Check className="w-3.5 h-3.5" /> Verified
                              </span>
                            ) : (
                              'Verify'
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {active && m.key === 'card' && (
                      <div className="px-4 pb-4 pt-3 border-t border-[#FFE3CC] space-y-3">
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={cardNumber}
                            onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                            placeholder="4111 1111 1111 1111 (demo card)"
                            className="w-full px-3 py-2.5 pr-20 rounded-lg border border-[#E8E3DC] bg-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#665F57]">
                            {detectCardBrand(cardNumber)}
                          </span>
                        </div>
                        <input
                          type="text"
                          value={cardName}
                          onChange={(e) => setCardName(e.target.value)}
                          placeholder="Name on Card"
                          className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        />
                        <div className="grid grid-cols-2 gap-3">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={5}
                            value={cardExpiry}
                            onChange={(e) => {
                              const d = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setCardExpiry(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d);
                            }}
                            placeholder="MM/YY"
                            className="px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                          />
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={cardCvv}
                            onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                            placeholder="CVV"
                            className="px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white font-mono text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                          />
                        </div>
                      </div>
                    )}

                    {active && m.key === 'wallet' && (
                      <div className="px-4 pb-4 pt-3 border-t border-[#FFE3CC] grid sm:grid-cols-2 gap-2">
                        {WALLETS.map((w) => (
                          <button
                            key={w.name}
                            type="button"
                            onClick={() => setWalletName(w.name)}
                            className={`p-3 rounded-lg border text-left transition-colors ${
                              walletName === w.name
                                ? 'border-[#FC8019] bg-white shadow-sm'
                                : 'border-[#E8E3DC] bg-white/70 hover:bg-white'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#1C1917]">{w.name}</p>
                            <p className="text-[11px] text-[#665F57]">{w.hint}</p>
                          </button>
                        ))}
                      </div>
                    )}

                    {active && m.key === 'netbanking' && (
                      <div className="px-4 pb-4 pt-3 border-t border-[#FFE3CC] space-y-3">
                        <div className="flex flex-wrap gap-2">
                          {QUICK_BANKS.map((bank) => (
                            <button
                              key={bank}
                              type="button"
                              onClick={() => setBankName(bank)}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                                bankName === bank
                                  ? 'border-[#FC8019] bg-white text-[#FC8019] shadow-sm'
                                  : 'border-[#E8E3DC] bg-white/70 text-[#1C1917] hover:bg-white'
                              }`}
                            >
                              {bank}
                            </button>
                          ))}
                        </div>
                        <select
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                        >
                          {ALL_BANKS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {active && m.key === 'paylater' && (
                      <div className="px-4 pb-4 pt-3 border-t border-[#FFE3CC] grid sm:grid-cols-3 gap-2">
                        {PAY_LATER_APPS.map((pl) => (
                          <button
                            key={pl.name}
                            type="button"
                            onClick={() => setPayLaterProvider(pl.name)}
                            className={`p-3 rounded-lg border text-left transition-colors ${
                              payLaterProvider === pl.name
                                ? 'border-[#FC8019] bg-white shadow-sm'
                                : 'border-[#E8E3DC] bg-white/70 hover:bg-white'
                            }`}
                          >
                            <p className="text-xs font-bold text-[#1C1917]">{pl.name}</p>
                            <p className="text-[11px] text-[#665F57]">{pl.hint}</p>
                          </button>
                        ))}
                      </div>
                    )}

                    {active && m.key === 'cash' && allowCash && (
                      <div className="px-4 pb-4 pt-2 border-t border-[#FFE3CC] text-xs text-[#665F57]">
                        Keep exact change ready when the delivery partner arrives at{' '}
                        <span className="font-semibold text-[#1C1917]">{deliveryLocation.address}</span>.
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Bill Summary */}
        <aside className="lg:col-span-5 cb-card p-6 sticky top-24 space-y-4">
          <h2 className="text-base font-bold text-[#1C1917]">Bill Summary</h2>
          <div className="space-y-2.5 text-sm tabular-nums">
            <div className="flex justify-between text-[#665F57]">
              <span>Food subtotal (menu price)</span>
              <span className="font-mono">{formatINR(foodSolo)}</span>
            </div>
            {groupDiscount > 0 && (
              <div className="flex justify-between text-[#15803D] font-semibold">
                <span>Group discount</span>
                <span className="font-mono">-{formatINR(groupDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#665F57]">
              <span>Packaging charges</span>
              <span className="font-mono">{formatINR(packagingFee)}</span>
            </div>
            <div className="flex justify-between text-[#665F57]">
              <span>Platform fee</span>
              <span className="font-mono">{formatINR(platformFee)}</span>
            </div>
            <div className="flex justify-between text-[#665F57]">
              <span>Delivery fee</span>
              <span className="font-mono">{formatINR(deliveryFeeCharged)}</span>
            </div>
            {deliverySavings > 0 && (
              <div className="flex justify-between text-[#15803D] text-xs">
                <span>Estimated delivery savings</span>
                <span className="font-mono">Saved {formatINR(deliverySavings)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#665F57]">
              <span>GST (5%)</span>
              <span className="font-mono">{formatINR(tax)}</span>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E8E3DC] flex items-center justify-between">
            <div>
              <span className="text-base font-bold text-[#1C1917] block">Final Payable</span>
              <span className="text-[11px] text-[#665F57]">via {selectedDetailPreview}</span>
            </div>
            <span className="text-2xl font-extrabold font-mono tabular-nums text-[#1C1917]">
              {formatINR(finalPayable)}
            </span>
          </div>

          <button
            onClick={handlePay}
            disabled={busy}
            className="w-full py-3.5 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] disabled:opacity-60 text-white text-sm font-semibold"
          >
            {busy
              ? 'Processing simulation...'
              : method === 'cash'
                ? `Place COD Order · ${formatINR(finalPayable)}`
                : `Pay ${formatINR(finalPayable)} via ${selectedDetailPreview}`}
          </button>

          <p className="text-[11px] text-[#665F57] flex items-start gap-2 leading-relaxed">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#15803D]" />
            <span>
              Demo notice: No real money is charged. You will receive a simulated payment receipt,
              live rider movement tracking on Google Maps, and your pickup OTP.
            </span>
          </p>
        </aside>
      </div>
    </div>
  );
}
