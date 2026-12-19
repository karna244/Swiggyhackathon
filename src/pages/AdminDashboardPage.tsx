import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { BarChart3, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import type { AdminAnalyticsPayload, User } from '../types';
import { apiRequest, formatINR, getSocket } from '../lib/api';
import type { RoutePath } from '../components/Header';

interface AdminDashboardPageProps {
  user: User | null;
  navigate: (r: RoutePath, param?: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export function AdminDashboardPage({ user, navigate, onNotify }: AdminDashboardPageProps) {
  const [data, setData] = useState<AdminAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [simGroupSize, setSimGroupSize] = useState(5);
  const [policyDraft, setPolicyDraft] = useState({
    defaultMinGroupSize: 5,
    minContributionMarginPct: 4,
    maxGroupDiscountPct: 35,
    groupDeliveryFeePerStudent: 9,
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<AdminAnalyticsPayload>('/api/admin/analytics');
      setData(res);
      setPolicyDraft({
        defaultMinGroupSize: res.policy.defaultMinGroupSize,
        minContributionMarginPct: res.policy.minContributionMarginPct,
        maxGroupDiscountPct: res.policy.maxGroupDiscountPct,
        groupDeliveryFeePerStudent: res.policy.groupDeliveryFeePerStudent,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!user || user.role !== 'admin') {
      setLoading(false);
      return;
    }
    loadAnalytics();
    const socket = getSocket();
    socket.emit('room:join', { room: 'admin:analytics' });
    const onDirty = () => loadAnalytics();
    socket.on('analytics:dirty', onDirty);
    return () => {
      socket.emit('room:leave', { room: 'admin:analytics' });
      socket.off('analytics:dirty', onDirty);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <BarChart3 className="w-8 h-8 text-[#FC8019] mx-auto" />
        <h1 className="text-2xl font-bold text-[#1C1917]">Swiggy Admin Analytics</h1>
        <p className="text-sm text-[#665F57]">
          Sign in with the demo Admin account (<span className="font-mono">admin@swiggy.demo</span> / <span className="font-mono">Admin@123</span>) to view unit economics, profitability modeling, and margin guardrails.
        </p>
        <button
          onClick={() => navigate('auth')}
          className="px-6 py-2.5 rounded-xl bg-[#FC8019] text-white text-sm font-semibold"
        >
          Sign In as Admin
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
            <div className="h-28 rounded-xl bg-[#F3EFEA] animate-pulse" />
            <div className="h-80 rounded-xl bg-[#F3EFEA] animate-pulse" />
          </>
        )}
      </div>
    );
  }

  const s = data.summary;
  const p = data.policy;

  // Interactive simulator calculations for "Why CampusBite is Profitable for Swiggy"
  const soloAov = 149;
  const grpAov = 109;
  const commRate = 0.22;
  const soloDeliveryCost = p.singleOrderDeliveryCost;
  const batchTotalCost = p.batchDeliveryBaseCost + Math.max(0, simGroupSize - 1) * p.batchDeliveryPerExtraOrder;
  const batchPerStudent = batchTotalCost / simGroupSize;
  const estSavingsPerStudent = Math.max(0, soloDeliveryCost - batchPerStudent);
  const estSavingsTotal = estSavingsPerStudent * simGroupSize;

  const soloMargin =
    soloAov * commRate + p.platformFeePerOrder + p.individualDeliveryFeeCharged - soloDeliveryCost - (soloAov + 41) * p.paymentGatewayRate;
  const grpMarginPerStudent =
    grpAov * commRate + p.platformFeePerOrder + p.groupDeliveryFeePerStudent - batchPerStudent - (grpAov + 15) * p.paymentGatewayRate;
  const totalBatchMargin = grpMarginPerStudent * simGroupSize;

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await apiRequest<{ analytics: AdminAnalyticsPayload }>('/api/admin/policy', {
        method: 'PATCH',
        body: JSON.stringify(policyDraft),
      });
      setData(res.analytics);
      onNotify('success', 'Platform margin policy updated', 'All active groups re-evaluated.');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setSavingPolicy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#FC8019]">
            Swiggy Executive Analytics · Simulated Demo Metrics
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1C1917] mt-0.5">
            CampusBite Business & Unit Economics
          </h1>
          <p className="text-sm text-[#665F57] mt-1 max-w-3xl">
            {data.disclaimer}
          </p>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {[
          { label: 'Participating Students', value: s.totalParticipatingStudents.toLocaleString('en-IN'), note: 'Demo unique accounts' },
          { label: 'Active Campuses', value: String(s.activeCampuses), note: 'Bengaluru hostel pilot' },
          { label: 'Total Group Orders', value: String(s.totalGroupOrders), note: `${s.activeGroupOrders} active right now` },
          { label: 'Gross Order Value (GOV)', value: formatINR(s.grossOrderValue), note: `AOV ${formatINR(s.averageOrderValue)}` },
          { label: 'Average Group Size', value: `${s.averageGroupSize} students`, note: 'Per consolidated pool' },
          { label: 'Group Deal Conversion', value: `${s.groupDealConversionRate}%`, note: 'Hit min group size' },
          { label: 'Est. Delivery Cost Savings', value: formatINR(s.estimatedDeliveryCostSavings), note: 'Estimated vs solo trips', green: true },
          { label: 'Est. Contribution Margin', value: `${formatINR(s.estimatedContributionMargin)}`, note: `${s.estimatedContributionMarginPct}% of GOV (est.)`, green: s.estimatedContributionMargin >= 0 },
          { label: 'Restaurant Net Revenue', value: formatINR(s.restaurantRevenue), note: 'After commission' },
          { label: 'Platform Revenue', value: formatINR(s.platformRevenue), note: 'Commission + fees' },
        ].map((kpi) => (
          <div key={kpi.label} className="cb-card p-5">
            <p className="text-xs text-[#665F57]">{kpi.label}</p>
            <p
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                kpi.green ? 'text-[#15803D]' : 'text-[#1C1917]'
              }`}
            >
              {kpi.value}
            </p>
            <p className="text-[11px] text-[#665F57] mt-1">{kpi.note}</p>
          </div>
        ))}
      </div>

      {/* Flagship Executive Section: Why CampusBite is Profitable for Swiggy */}
      <section className="cb-card p-6 sm:p-8 bg-white space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#15803D]">Unit Economics Simulator · Estimated Model</p>
            <h2 className="text-2xl font-extrabold text-[#1C1917] mt-1">
              Why CampusBite is Profitable for Swiggy
            </h2>
            <p className="text-sm text-[#665F57] mt-1 leading-relaxed">
              Instead of subsidizing unlimited discounts on solo deliveries, one rider carries {simGroupSize} meals
              to a single hostel drop point. Slide group size below to see how estimated delivery cost per student drops sharply.
            </p>
          </div>
          <div className="flex items-center gap-3 bg-[#FAF9F7] px-4 py-3 rounded-xl border border-[#E8E3DC]">
            <span className="text-xs font-semibold text-[#1C1917] whitespace-nowrap">
              Batch Size:
            </span>
            <input
              type="range"
              min={1}
              max={15}
              value={simGroupSize}
              onChange={(e) => setSimGroupSize(Number(e.target.value))}
              className="accent-[#FC8019] w-32"
              aria-label="Simulated group size"
            />
            <span className="font-mono font-bold text-sm tabular-nums w-8 text-right text-[#FC8019]">
              {simGroupSize}
            </span>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-5 tabular-nums">
          <div className="p-5 rounded-xl bg-[#FAF9F7] border border-[#E8E3DC] space-y-2">
            <p className="text-xs font-semibold text-[#665F57]">1. Solo Order (Baseline · ₹149 Biryani)</p>
            <p className="text-sm flex justify-between">
              <span className="text-[#665F57]">Est. rider cost / student</span>
              <span className="font-mono font-semibold">{formatINR(soloDeliveryCost)}</span>
            </p>
            <p className="text-sm flex justify-between">
              <span className="text-[#665F57]">Student delivery fee</span>
              <span className="font-mono">{formatINR(p.individualDeliveryFeeCharged)}</span>
            </p>
            <p className="text-sm flex justify-between">
              <span className="text-[#665F57]">Commission + platform fee</span>
              <span className="font-mono">{formatINR(soloAov * commRate + p.platformFeePerOrder)}</span>
            </p>
            <div className="pt-2 border-t border-[#E8E3DC] flex justify-between font-bold">
              <span>Est. margin / order</span>
              <span className="font-mono text-[#1C1917]">{formatINR(soloMargin)}</span>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] space-y-2">
            <p className="text-xs font-semibold text-[#15803D]">
              2. Group Order ({simGroupSize} Students · ₹109 Biryani)
            </p>
            <p className="text-sm flex justify-between">
              <span className="text-[#166534]">Est. rider cost / student</span>
              <span className="font-mono font-bold text-[#15803D]">{formatINR(batchPerStudent)}</span>
            </p>
            <p className="text-sm flex justify-between">
              <span className="text-[#166534]">Student delivery fee</span>
              <span className="font-mono">{formatINR(p.groupDeliveryFeePerStudent)}</span>
            </p>
            <p className="text-sm flex justify-between">
              <span className="text-[#166534]">Commission + platform fee</span>
              <span className="font-mono">{formatINR(grpAov * commRate + p.platformFeePerOrder)}</span>
            </p>
            <div className="pt-2 border-t border-[#BBF7D0] flex justify-between font-bold text-[#15803D]">
              <span>Est. margin / student</span>
              <span className="font-mono">{formatINR(grpMarginPerStudent)}</span>
            </div>
          </div>

          <div className="p-5 rounded-xl bg-[#1C1917] text-white space-y-2">
            <p className="text-xs font-semibold text-[#FC8019]">3. Consolidated Batch Impact ({simGroupSize} Orders)</p>
            <p className="text-sm flex justify-between">
              <span className="text-white/75">Est. solo trips cost</span>
              <span className="font-mono">{formatINR(soloDeliveryCost * simGroupSize)}</span>
            </p>
            <p className="text-sm flex justify-between">
              <span className="text-white/75">Est. single batch cost</span>
              <span className="font-mono">{formatINR(batchTotalCost)}</span>
            </p>
            <p className="text-sm flex justify-between text-[#86EFAC]">
              <span>Est. delivery cost saved</span>
              <span className="font-mono font-bold">{formatINR(estSavingsTotal)}</span>
            </p>
            <div className="pt-2 border-t border-white/15 flex justify-between font-bold">
              <span>Est. total batch margin</span>
              <span className="font-mono text-[#FC8019]">{formatINR(totalBatchMargin)}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Charts Row 1 */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 cb-card p-6">
          <h2 className="text-base font-bold text-[#1C1917] mb-1">Group Orders & GOV Over Time</h2>
          <p className="text-xs text-[#665F57] mb-4">Daily order volume across demo campuses</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.ordersOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DC" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#665F57' }} />
                <YAxis tick={{ fontSize: 11, fill: '#665F57' }} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DC', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="groupOrders" name="Group Orders" stroke="#FC8019" fill="#FFF4EB" strokeWidth={2} />
                <Area type="monotone" dataKey="individualOrders" name="Individual Orders" stroke="#665F57" fill="#F3EFEA" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 cb-card p-6">
          <h2 className="text-base font-bold text-[#1C1917] mb-1">Orders by Campus</h2>
          <p className="text-xs text-[#665F57] mb-4">Simulated campus participation & group size</p>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.ordersByCampus} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DC" />
                <XAxis type="number" tick={{ fontSize: 11, fill: '#665F57' }} />
                <YAxis dataKey="campusName" type="category" width={105} tick={{ fontSize: 11, fill: '#1C1917' }} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DC', fontSize: 12 }} />
                <Bar dataKey="orders" name="Orders" fill="#FC8019" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Individual vs Group + Restaurant Revenue */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 cb-card p-6">
          <h2 className="text-base font-bold text-[#1C1917] mb-1">Individual vs Group Economics</h2>
          <p className="text-xs text-[#665F57] mb-4">Per-student INR comparison (estimated)</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.individualVsGroup}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8E3DC" />
                <XAxis dataKey="metric" tick={{ fontSize: 10, fill: '#665F57' }} />
                <YAxis tick={{ fontSize: 11, fill: '#665F57' }} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E8E3DC', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="individual" name="Individual (₹)" fill="#A8A29E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="group" name="Group (₹)" fill="#15803D" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 cb-card p-6">
          <h2 className="text-base font-bold text-[#1C1917] mb-1">Restaurant Revenue Performance</h2>
          <p className="text-xs text-[#665F57] mb-4">Gross food value by simulated partner</p>
          <div className="overflow-x-auto mt-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#665F57] border-b border-[#E8E3DC]">
                  <th className="pb-2 font-medium">Restaurant</th>
                  <th className="pb-2 font-medium text-right">Orders</th>
                  <th className="pb-2 font-medium text-right">Avg Group</th>
                  <th className="pb-2 font-medium text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EBE4]">
                {data.popularRestaurants.map((r) => (
                  <tr key={r.name}>
                    <td className="py-2.5 font-semibold text-[#1C1917]">{r.name}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{r.orders}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{r.avgGroupSize}</td>
                    <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                      {formatINR(r.revenue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Campus Demand Heatmap */}
      <section className="cb-card p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold text-[#1C1917]">Campus Demand Heatmap (Simulated)</h2>
          <p className="text-xs text-[#665F57] mt-0.5">
            Peak hostel ordering clusters show ideal 7 PM – 11 PM batching windows.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[#665F57]">
                <th className="text-left py-2 pr-4 font-medium">Hostel Block</th>
                {data.campusHeatmap[0]?.slots.map((slot) => (
                  <th key={slot.hour} className="text-center py-2 px-2 font-mono font-medium">
                    {slot.hour}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.campusHeatmap.map((row) => (
                <tr key={`${row.campus}-${row.hostel}`}>
                  <td className="py-1.5 pr-4 whitespace-nowrap">
                    <span className="font-semibold text-[#1C1917]">{row.hostel}</span>{' '}
                    <span className="text-[#665F57]">· {row.campus}</span>
                  </td>
                  {row.slots.map((slot) => {
                    const bg =
                      slot.intensity >= 9
                        ? 'bg-[#FC8019] text-white'
                        : slot.intensity >= 7
                          ? 'bg-[#FDBA74] text-[#7C2D12]'
                          : slot.intensity >= 5
                            ? 'bg-[#FFEDD5] text-[#9A3412]'
                            : 'bg-[#F3EFEA] text-[#665F57]';
                    return (
                      <td key={slot.hour} className="p-1">
                        <div className={`rounded-md py-2 text-center font-mono font-semibold tabular-nums ${bg}`}>
                          {slot.orders}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Margin Guardrails Configuration */}
      <form onSubmit={handleSavePolicy} className="cb-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#FC8019]" />
          <h2 className="text-base font-bold text-[#1C1917]">
            Platform Eligibility & Margin Policy
          </h2>
        </div>
        <p className="text-xs text-[#665F57]">
          No group deal unlocks if it drops below the configured contribution margin floor or exceeds the discount cap.
        </p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Default Min Group Size</label>
            <input
              type="number"
              min={3}
              max={25}
              value={policyDraft.defaultMinGroupSize}
              onChange={(e) => setPolicyDraft({ ...policyDraft, defaultMinGroupSize: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Min Margin Threshold (%)</label>
            <input
              type="number"
              min={0}
              max={25}
              value={policyDraft.minContributionMarginPct}
              onChange={(e) => setPolicyDraft({ ...policyDraft, minContributionMarginPct: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Max Group Discount Cap (%)</label>
            <input
              type="number"
              min={5}
              max={50}
              value={policyDraft.maxGroupDiscountPct}
              onChange={(e) => setPolicyDraft({ ...policyDraft, maxGroupDiscountPct: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Group Delivery Fee (₹)</label>
            <input
              type="number"
              min={0}
              max={30}
              value={policyDraft.groupDeliveryFeePerStudent}
              onChange={(e) => setPolicyDraft({ ...policyDraft, groupDeliveryFeePerStudent: Number(e.target.value) })}
              className="w-full px-3 py-2 rounded-lg border border-[#E8E3DC] font-mono text-sm"
            />
          </div>
        </div>
        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-[#665F57] inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
            Changes re-evaluate all active groups instantly.
          </span>
          <button
            type="submit"
            disabled={savingPolicy}
            className="px-5 py-2 rounded-lg bg-[#1C1917] hover:bg-[#332E2A] text-white text-sm font-semibold"
          >
            {savingPolicy ? 'Saving...' : 'Update Policy'}
          </button>
        </div>
      </form>
    </div>
  );
}
