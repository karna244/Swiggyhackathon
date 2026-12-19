import { useEffect, useMemo, useState } from 'react';
import { Plus, Minus, ArrowRight } from 'lucide-react';
import type { DeliveryLocation, FoodItem, GroupOrder, Hostel, Restaurant, User } from '../types';
import { apiRequest, formatINR } from '../lib/api';
import { GoogleMapLocationPicker } from '../components/GoogleMapLocationPicker';
import type { RoutePath } from '../components/Header';

interface CreateGroupPageProps {
  user: User | null;
  restaurants: Restaurant[];
  hostels: Hostel[];
  allItems: FoodItem[];
  deliveryLocation: DeliveryLocation;
  onChangeDeliveryLocation: (loc: DeliveryLocation) => void;
  preselectedRestaurantId?: string;
  preselectedItemId?: string;
  navigate: (r: RoutePath, param?: string) => void;
  onGroupCreated: (group: GroupOrder) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export function CreateGroupPage({
  user,
  restaurants,
  hostels,
  allItems,
  deliveryLocation,
  onChangeDeliveryLocation,
  preselectedRestaurantId,
  preselectedItemId,
  navigate,
  onGroupCreated,
  onNotify,
}: CreateGroupPageProps) {
  const [restaurantId, setRestaurantId] = useState(
    preselectedRestaurantId || restaurants[0]?.id || ''
  );
  const [title, setTitle] = useState('Evening Group Feast');
  const [minGroupSize, setMinGroupSize] = useState('5');
  const [maxGroupSize, setMaxGroupSize] = useState('15');
  const [durationMins, setDurationMins] = useState(30);

  const parsedMinSize = minGroupSize === '' ? 5 : Number(minGroupSize);

  const sanitizeSizeInput = (raw: string) => {
    const digitsOnly = raw.replace(/[^\d]/g, '');
    if (digitsOnly === '') return '';
    return digitsOnly.replace(/^0+/, '');
  };
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    preselectedItemId ? { [preselectedItemId]: 1 } : {}
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const menuItems = useMemo(
    () => allItems.filter((fi) => fi.restaurantId === restaurantId && fi.isAvailable),
    [allItems, restaurantId]
  );

  useEffect(() => {
    const hasSelected = menuItems.some((m) => (quantities[m.id] || 0) > 0);
    if (!hasSelected && menuItems.length > 0) {
      setQuantities({ [menuItems[0].id]: 1 });
    }
  }, [restaurantId, menuItems, quantities]);

  const selectedLines = menuItems.filter((m) => (quantities[m.id] || 0) > 0);
  const soloTotal = selectedLines.reduce((s, m) => s + m.individualPrice * quantities[m.id], 0);
  const groupTotal = selectedLines.reduce((s, m) => s + m.groupPrice * quantities[m.id], 0);
  const savings = soloTotal - groupTotal;

  const updateQty = (id: string, delta: number) => {
    setQuantities((prev) => {
      const next = Math.max(0, Math.min(8, (prev[id] || 0) + delta));
      const copy = { ...prev };
      if (next === 0) delete copy[id];
      else copy[id] = next;
      return copy;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNotify('info', 'Please sign in first', 'Create or sign into a student account to host a group.');
      navigate('auth');
      return;
    }
    if (selectedLines.length === 0) {
      setError('Select at least one food item for your own order.');
      return;
    }
    const minVal = Number(minGroupSize);
    const maxVal = Number(maxGroupSize);
    if (!minGroupSize || Number.isNaN(minVal) || minVal < 3 || minVal > 30) {
      setError('Minimum group size must be between 3 and 30 students.');
      return;
    }
    if (!maxGroupSize || Number.isNaN(maxVal) || maxVal < 4 || maxVal > 50) {
      setError('Maximum group size must be between 4 and 50 students.');
      return;
    }
    if (maxVal < minVal) {
      setError('Maximum group size must be greater than or equal to minimum size.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ group: GroupOrder }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          title,
          restaurantId,
          hostelId: user.hostelId || hostels[0]?.id || 'hostel-rv-a',
          pickupPoint: deliveryLocation.landmark
            ? `${deliveryLocation.landmark} — ${deliveryLocation.address}`
            : deliveryLocation.address,
          deliveryLocation,
          minGroupSize: minVal,
          maxGroupSize: maxVal,
          durationMins,
          items: selectedLines.map((m) => ({
            foodItemId: m.id,
            quantity: quantities[m.id],
          })),
        }),
      });
      onNotify('success', `Group ${res.group.code} created!`, 'Share the code with friends nearby.');
      onGroupCreated(res.group);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
      <button
        onClick={() => navigate('groups')}
        className="text-xs font-semibold text-[#665F57] hover:text-[#1C1917] mb-4"
      >
        ← Back to Group Orders
      </button>

      <h1 className="text-3xl font-extrabold tracking-tight text-[#1C1917]">
        Create a Group Order
      </h1>
      <p className="text-sm text-[#665F57] mt-1">
        Everyone pays separately for their own items. Exclusive deals unlock when your group reaches its minimum size.
      </p>

      {error && (
        <div className="mt-4 p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-6 grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="cb-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#1C1917]">1. Group Details</h2>
            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                Group Title
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Sunday Biryani Night"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                Restaurant
              </label>
              <select
                value={restaurantId}
                onChange={(e) => {
                  setRestaurantId(e.target.value);
                  setQuantities({});
                }}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-1">
              <GoogleMapLocationPicker
                value={deliveryLocation}
                onChange={onChangeDeliveryLocation}
                heightClass="h-60"
                label="Group Drop-Off Location on Google Maps"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                  Min Size
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={3}
                  max={30}
                  placeholder="5"
                  value={minGroupSize}
                  onFocus={(e) => {
                    if (e.target.value === '0') setMinGroupSize('');
                  }}
                  onChange={(e) => setMinGroupSize(sanitizeSizeInput(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                  Max Size
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min={4}
                  max={50}
                  placeholder="15"
                  value={maxGroupSize}
                  onFocus={(e) => {
                    if (e.target.value === '0') setMaxGroupSize('');
                  }}
                  onChange={(e) => setMaxGroupSize(sanitizeSizeInput(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1C1917] mb-1.5">
                  Closes In
                </label>
                <select
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm"
                >
                  <option value={15}>15 mins</option>
                  <option value={30}>30 mins</option>
                  <option value={45}>45 mins</option>
                  <option value={60}>60 mins</option>
                </select>
              </div>
            </div>
          </div>

          <div className="cb-card p-6 space-y-4">
            <h2 className="text-base font-bold text-[#1C1917]">2. Pick Your Own Items</h2>
            <div className="divide-y divide-[#F0EBE4]">
              {menuItems.map((item) => {
                const qty = quantities[item.id] || 0;
                return (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1C1917] truncate">{item.name}</p>
                      <p className="text-xs text-[#665F57] font-mono tabular-nums mt-0.5">
                        Solo {formatINR(item.individualPrice)} · Group{' '}
                        <span className="text-[#15803D] font-semibold">
                          {formatINR(item.groupPrice)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, -1)}
                        className="w-8 h-8 rounded-lg border border-[#E8E3DC] flex items-center justify-center hover:bg-[#FAF9F7]"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.id, 1)}
                        className="w-8 h-8 rounded-lg border border-[#E8E3DC] flex items-center justify-center hover:bg-[#FAF9F7]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Summary & Tier Rules */}
        <aside className="lg:col-span-5 cb-card p-6 sticky top-24 space-y-5">
          <h2 className="text-base font-bold text-[#1C1917]">Pricing Tier Unlock Rules</h2>
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-2 border-b border-[#F0EBE4]">
              <span className="text-[#665F57]">1–2 students</span>
              <span className="font-semibold text-[#1C1917]">Standard Individual Price</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#F0EBE4]">
              <span className="text-[#665F57]">3–{Math.max(3, parsedMinSize - 1)} students</span>
              <span className="font-semibold text-[#B45309]">Basic Group Tier (if allowed)</span>
            </div>
            <div className="flex justify-between py-2">
              <span className="text-[#665F57]">{parsedMinSize}+ students</span>
              <span className="font-semibold text-[#15803D]">Full Campus Deal + Shared Delivery</span>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E8E3DC] space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#665F57]">
              <span>Your items at solo price</span>
              <span className="font-mono">{formatINR(soloTotal)}</span>
            </div>
            <div className="flex justify-between text-[#15803D] font-semibold">
              <span>Target food price ({parsedMinSize}+ students)</span>
              <span className="font-mono">{formatINR(groupTotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-[#665F57]">
              <span>Estimated savings (incl. delivery share)</span>
              <span className="font-mono">Up to {formatINR(savings + 26)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || selectedLines.length === 0}
            className="w-full py-3 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {submitting ? 'Creating group...' : 'Launch Group Order'}
            <ArrowRight className="w-4 h-4" />
          </button>
          <p className="text-[11px] text-[#665F57] leading-relaxed">
            If the group does not reach its minimum size before the deadline, the exclusive deal is
            not unlocked and prepaid participants receive simulated refunds.
          </p>
        </aside>
      </form>
    </div>
  );
}
