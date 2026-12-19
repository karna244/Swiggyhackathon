import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Plus, Trash2, Edit3, Check, X, Store } from 'lucide-react';
import type {
  FoodCategory,
  FoodItem,
  GroupOrder,
  RestaurantDashboardPayload,
  User,
} from '../types';
import { apiRequest, formatINR, getSocket, STAGE_LABELS } from '../lib/api';
import type { RoutePath } from '../components/Header';

interface PartnerPortalPageProps {
  user: User | null;
  activeTab: 'overview' | 'menu';
  onTabChange: (tab: 'overview' | 'menu') => void;
  navigate: (r: RoutePath, param?: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

const EMPTY_FORM = {
  name: '',
  description: '',
  category: 'Biryani' as FoodCategory,
  isVeg: true,
  individualPrice: 149,
  basicGroupPrice: 129,
  groupPrice: 109,
  costEstimate: 62,
  minGroupSize: 5,
};

export function PartnerPortalPage({
  user,
  activeTab,
  onTabChange,
  navigate,
  onNotify,
}: PartnerPortalPageProps) {
  const [data, setData] = useState<RestaurantDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadDashboard = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<RestaurantDashboardPayload>('/api/restaurant/dashboard');
      setData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user || (user.role !== 'restaurant' && user.role !== 'admin')) {
      setLoading(false);
      return;
    }
    loadDashboard();
    const socket = getSocket();
    const onRefresh = () => loadDashboard();
    socket.on('groups:list_updated', onRefresh);
    socket.on('menu:updated', onRefresh);
    return () => {
      socket.off('groups:list_updated', onRefresh);
      socket.off('menu:updated', onRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user || (user.role !== 'restaurant' && user.role !== 'admin')) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <Store className="w-8 h-8 text-[#FC8019] mx-auto" />
        <h1 className="text-2xl font-bold text-[#1C1917]">Restaurant Partner Portal</h1>
        <p className="text-sm text-[#665F57]">
          Sign in with the demo Restaurant Partner account (<span className="font-mono">partner@paradise.demo</span> / <span className="font-mono">Partner@123</span>) to manage menus and incoming group batches.
        </p>
        <button
          onClick={() => navigate('auth')}
          className="px-6 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-semibold"
        >
          Sign In as Partner
        </button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        {error ? (
          <div className="cb-card p-6 text-sm text-[#B91C1C]">{error}</div>
        ) : (
          <>
            <div className="h-24 rounded-xl bg-[#F3EFEA] animate-pulse" />
            <div className="h-80 rounded-xl bg-[#F3EFEA] animate-pulse" />
          </>
        )}
      </div>
    );
  }

  const updateGroupStage = async (
    group: GroupOrder,
    stage: 'locked' | 'preparing' | 'ready' | 'completed' | 'cancelled'
  ) => {
    try {
      await apiRequest(`/api/groups/${group.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          stage,
          reason: stage === 'cancelled' ? 'Kitchen capacity reached (demo).' : undefined,
        }),
      });
      onNotify('success', `Group ${group.code} → ${STAGE_LABELS[stage]}`);
      loadDashboard();
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  const openCreateForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
  };

  const openEditForm = (item: FoodItem) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      description: item.description,
      category: item.category,
      isVeg: item.isVeg,
      individualPrice: item.individualPrice,
      basicGroupPrice: item.basicGroupPrice,
      groupPrice: item.groupPrice,
      costEstimate: item.costEstimate,
      minGroupSize: item.minGroupSize,
    });
    setShowForm(true);
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingId) {
        await apiRequest(`/api/items/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        });
        onNotify('success', 'Menu item updated', 'Margin guardrail check passed.');
      } else {
        await apiRequest(`/api/restaurants/${data.restaurant.id}/items`, {
          method: 'POST',
          body: JSON.stringify(form),
        });
        onNotify('success', 'Menu item added', 'Available immediately for hostel group orders.');
      }
      setShowForm(false);
      loadDashboard();
    } catch (err) {
      onNotify('error', 'Deal margin check blocked save', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (id: string, name: string) => {
    try {
      await apiRequest(`/api/items/${id}`, { method: 'DELETE' });
      onNotify('info', `Removed ${name}`);
      loadDashboard();
    } catch (err) {
      onNotify('error', (err as Error).message);
    }
  };

  const liveDiscountPct = Math.round(
    ((form.individualPrice - form.groupPrice) / Math.max(1, form.individualPrice)) * 100
  );
  const liveRestMargin = Math.round(
    ((form.groupPrice * (1 - data.restaurant.commissionRate) - form.costEstimate) /
      Math.max(1, form.groupPrice)) *
      100
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#FC8019]">
            Restaurant Partner Portal · Simulated Demo Data
          </p>
          <h1 className="text-3xl font-extrabold text-[#1C1917] mt-0.5">
            {data.restaurant.name}
          </h1>
          <p className="text-sm text-[#665F57] mt-1">
            Commission rate {(data.restaurant.commissionRate * 100).toFixed(0)}% · Min margin threshold{' '}
            {(data.restaurant.minMarginThreshold * 100).toFixed(0)}%
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg w-fit">
          <button
            onClick={() => onTabChange('overview')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'overview' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
            }`}
          >
            Orders & Analytics
          </button>
          <button
            onClick={() => onTabChange('menu')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors ${
              activeTab === 'menu' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
            }`}
          >
            Menu Management ({data.items.length})
          </button>
        </div>
      </div>

      {activeTab === 'overview' ? (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Simulated Revenue', value: formatINR(data.metrics.dailyRevenue) },
              { label: 'Active Group Batches', value: String(data.metrics.activeGroupOrders) },
              { label: 'Avg Group Size', value: `${data.metrics.avgGroupSize} students` },
              { label: 'Campus Repeat Rate', value: `${data.metrics.repeatCampusRate}%` },
            ].map((k) => (
              <div key={k.label} className="cb-card p-5">
                <p className="text-xs text-[#665F57]">{k.label}</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#1C1917] mt-1">
                  {k.value}
                </p>
              </div>
            ))}
          </div>

          {/* Incoming Consolidated Group Orders */}
          <section className="cb-card p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[#1C1917]">Incoming Group Orders</h2>
              <p className="text-xs text-[#665F57] mt-0.5">
                Advancing a batch status broadcasts live via Socket.IO to every participating student.
              </p>
            </div>
            {data.incomingGroupOrders.length === 0 ? (
              <p className="text-sm text-[#665F57] py-4">No group orders for this restaurant yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-[#665F57] border-b border-[#E8E3DC]">
                      <th className="pb-2.5 font-medium">Group</th>
                      <th className="pb-2.5 font-medium">Hostel</th>
                      <th className="pb-2.5 font-medium">Size</th>
                      <th className="pb-2.5 font-medium">Shared OTP</th>
                      <th className="pb-2.5 font-medium">Stage</th>
                      <th className="pb-2.5 font-medium text-right">Kitchen Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EBE4]">
                    {data.incomingGroupOrders.map((g) => (
                      <tr key={g.id}>
                        <td className="py-3 pr-4">
                          <p className="font-bold text-[#1C1917]">{g.title}</p>
                          <p className="text-xs font-mono text-[#665F57]">{g.code}</p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-[#665F57]">
                          {g.hostelName} · {g.pickupPoint}
                        </td>
                        <td className="py-3 pr-4 font-mono tabular-nums text-xs font-semibold">
                          {g.participants.length}/{g.minGroupSize}
                        </td>
                        <td className="py-3 pr-4">
                          <span className="font-mono text-xs font-bold tracking-wider text-[#1C1917]">
                            {g.deliveryOtp || '----'}
                          </span>
                          <p
                            className={`text-[10px] font-semibold ${
                              g.otpVerified ? 'text-[#15803D]' : 'text-[#B45309]'
                            }`}
                          >
                            {g.otpVerified ? 'Verified ✓' : 'Awaiting rider'}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs font-semibold text-[#1C1917]">
                          {STAGE_LABELS[g.stage] || g.stage}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            {['created', 'joining', 'min_achieved'].includes(g.stage) && (
                              <>
                                <button
                                  onClick={() => updateGroupStage(g, 'locked')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold"
                                >
                                  <Check className="w-3 h-3" /> Accept
                                </button>
                                <button
                                  onClick={() => updateGroupStage(g, 'cancelled')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FECACA] text-[#B91C1C] text-xs font-semibold"
                                >
                                  <X className="w-3 h-3" /> Reject
                                </button>
                              </>
                            )}
                            {g.stage === 'locked' && (
                              <button
                                onClick={() => updateGroupStage(g, 'preparing')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#FC8019] text-white text-xs font-semibold"
                              >
                                Start Preparing
                              </button>
                            )}
                            {g.stage === 'preparing' && (
                              <button
                                onClick={() => updateGroupStage(g, 'ready')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-semibold"
                              >
                                Mark Ready
                              </button>
                            )}
                            {g.stage === 'ready' && (
                              <button
                                onClick={() => updateGroupStage(g, 'completed')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#1C1917] text-white text-xs font-semibold"
                              >
                                Complete Batch
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 cb-card p-6">
              <h2 className="text-base font-bold text-[#1C1917] mb-4">
                Weekly Order Volume (Group vs Individual)
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.volumeChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DC" />
                    <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#665F57' }} />
                    <YAxis tick={{ fontSize: 12, fill: '#665F57' }} />
                    <Tooltip
                      contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DC', fontSize: 12 }}
                    />
                    <Bar dataKey="groupOrders" name="Group Orders" fill="#FC8019" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="individualOrders" name="Individual" fill="#D6CFC5" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 cb-card p-6">
              <h2 className="text-base font-bold text-[#1C1917] mb-4">Most Popular Items</h2>
              <div className="space-y-3">
                {data.popularItems.map((it) => (
                  <div key={it.name} className="pb-3 border-b border-[#F0EBE4] last:border-0 flex justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#1C1917]">{it.name}</p>
                      <p className="text-xs text-[#665F57] tabular-nums">
                        {it.orders} orders · Est. kitchen margin {it.marginPct}%
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#1C1917] tabular-nums shrink-0">
                      {formatINR(it.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : (
        /* Menu Management Tab */
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-[#1C1917]">Campus Deal Menu Pricing</h2>
            <button
              onClick={openCreateForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FC8019] hover:bg-[#E56E0C] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Food Item
            </button>
          </div>

          {showForm && (
            <form onSubmit={handleSaveItem} className="cb-card p-6 space-y-4">
              <h3 className="text-base font-bold text-[#1C1917]">
                {editingId ? 'Edit Menu Item' : 'New Campus Deal Item'}
              </h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Item Name</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as FoodCategory })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm"
                  >
                    {['Biryani', 'South Indian', 'North Indian', 'Pizza', 'Burgers', 'Rolls', 'Chinese'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <input
                  required
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Solo ₹</label>
                  <input
                    type="number"
                    required
                    value={form.individualPrice}
                    onChange={(e) => setForm({ ...form, individualPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Basic (3+) ₹</label>
                  <input
                    type="number"
                    required
                    value={form.basicGroupPrice}
                    onChange={(e) => setForm({ ...form, basicGroupPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Group ₹</label>
                  <input
                    type="number"
                    required
                    value={form.groupPrice}
                    onChange={(e) => setForm({ ...form, groupPrice: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Prep Cost ₹</label>
                  <input
                    type="number"
                    required
                    value={form.costEstimate}
                    onChange={(e) => setForm({ ...form, costEstimate: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Min Group</label>
                  <input
                    type="number"
                    required
                    min={3}
                    value={form.minGroupSize}
                    onChange={(e) => setForm({ ...form, minGroupSize: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1">
                <label className="inline-flex items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={form.isVeg}
                    onChange={(e) => setForm({ ...form, isVeg: e.target.checked })}
                  />
                  Vegetarian item
                </label>
                <span className="font-mono tabular-nums text-[#665F57]">
                  Discount: <strong className={liveDiscountPct > 35 ? 'text-[#B91C1C]' : 'text-[#1C1917]'}>{liveDiscountPct}%</strong> · Est. restaurant margin:{' '}
                  <strong className={liveRestMargin < 5 ? 'text-[#B91C1C]' : 'text-[#15803D]'}>{liveRestMargin}%</strong>
                </span>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#FC8019] text-white text-sm font-semibold"
                >
                  {saving ? 'Validating...' : editingId ? 'Save Changes' : 'Create Item'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-[#E8E3DC] text-sm font-semibold"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="cb-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#665F57] border-b border-[#E8E3DC]">
                  <th className="p-4 font-medium">Dish</th>
                  <th className="p-4 font-medium">Category</th>
                  <th className="p-4 font-medium text-right">Solo</th>
                  <th className="p-4 font-medium text-right">Basic (3+)</th>
                  <th className="p-4 font-medium text-right">Group Deal</th>
                  <th className="p-4 font-medium text-right">Min Size</th>
                  <th className="p-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBE4]">
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td className="p-4">
                      <p className="font-semibold text-[#1C1917]">{item.name}</p>
                      <p className="text-xs text-[#665F57]">{item.isVeg ? 'Veg' : 'Non-veg'}</p>
                    </td>
                    <td className="p-4 text-xs text-[#665F57]">{item.category}</td>
                    <td className="p-4 text-right font-mono tabular-nums">{formatINR(item.individualPrice)}</td>
                    <td className="p-4 text-right font-mono tabular-nums text-[#B45309]">{formatINR(item.basicGroupPrice)}</td>
                    <td className="p-4 text-right font-mono tabular-nums font-bold text-[#15803D]">{formatINR(item.groupPrice)}</td>
                    <td className="p-4 text-right font-mono tabular-nums">{item.minGroupSize}+</td>
                    <td className="p-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => openEditForm(item)}
                          aria-label={`Edit ${item.name}`}
                          className="p-1.5 rounded hover:bg-[#FAF9F7] text-[#665F57]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item.id, item.name)}
                          aria-label={`Delete ${item.name}`}
                          className="p-1.5 rounded hover:bg-[#FEF2F2] text-[#B91C1C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
