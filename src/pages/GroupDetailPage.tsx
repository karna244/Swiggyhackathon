import { useEffect, useRef, useState } from 'react';
import {
  Users,
  Copy,
  Check,
  Plus,
  Minus,
  MapPin,
  Lock,
  AlertTriangle,
  LogOut,
  ArrowRight,
  Radio,
  ShieldCheck,
  KeyRound,
  Share2,
} from 'lucide-react';
import type { DeliveryLocation, FoodItem, GroupOrder, Restaurant, User } from '../types';
import {
  apiRequest,
  formatINR,
  formatRelativeTime,
  getSocket,
  notifyCrossTabGroupsChanged,
  STAGE_LABELS,
  subscribeCrossTabGroupsChanged,
} from '../lib/api';
import { CountdownTimer } from '../components/CountdownTimer';
import { FoodImage } from '../components/FoodImage';
import { LiveDeliveryTrackerMap } from '../components/LiveDeliveryTrackerMap';
import type { RoutePath } from '../components/Header';

const STAGES: Array<{ key: string; label: string }> = [
  { key: 'created', label: 'Created' },
  { key: 'joining', label: 'Joining' },
  { key: 'min_achieved', label: 'Min Achieved' },
  { key: 'locked', label: 'Locked' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready', label: 'Ready' },
  { key: 'completed', label: 'Completed' },
];

function getStageIndex(stage: string): number {
  const idx = STAGES.findIndex((s) => s.key === stage);
  return idx === -1 ? 0 : idx;
}

interface GroupDetailPageProps {
  groupId: string;
  user: User | null;
  deliveryLocation: DeliveryLocation;
  navigate: (r: RoutePath, param?: string) => void;
  onStartGroupCheckout: (group: GroupOrder) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export function GroupDetailPage({
  groupId,
  user,
  deliveryLocation,
  navigate,
  onStartGroupCheckout,
  onNotify,
}: GroupDetailPageProps) {
  const [group, setGroup] = useState<GroupOrder | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menuItems, setMenuItems] = useState<FoodItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [joinQty, setJoinQty] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState('');
  const [socketLive, setSocketLive] = useState(false);
  const [presenceCount, setPresenceCount] = useState(1);
  const [presenceUsers, setPresenceUsers] = useState<string[]>([]);
  const [codeCopied, setCodeCopied] = useState(false);
  const [riderOtpInput, setRiderOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpCopied, setOtpCopied] = useState(false);
  const latestGroupRef = useRef<GroupOrder | null>(null);
  latestGroupRef.current = group;

  const loadGroup = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{
        group: GroupOrder;
        restaurant: Restaurant;
        menuItems: FoodItem[];
      }>(`/api/groups/${groupId}`);
      setGroup(res.group);
      setRestaurant(res.restaurant);
      setMenuItems(res.menuItems);
      if (res.menuItems.length > 0) {
        setJoinQty({ [res.group.featuredItemId || res.menuItems[0].id]: 1 });
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroup();
    const socket = getSocket();
    const room = `group:${groupId}`;
    const displayName = user?.name || 'Guest viewer';
    socket.emit('room:join', { room, userName: displayName });
    socket.emit('group:request_sync', { groupId });
    setSocketLive(socket.connected);

    const onConnect = () => {
      setSocketLive(true);
      socket.emit('room:join', { room, userName: displayName });
      socket.emit('group:request_sync', { groupId });
    };
    const onDisconnect = () => setSocketLive(false);
    const onPresence = (payload: { groupId: string; count: number; users: string[] }) => {
      if (payload.groupId !== groupId) return;
      setPresenceCount(Math.max(1, payload.count));
      setPresenceUsers(payload.users || []);
    };
    const onGroupUpdate = (updated: GroupOrder) => {
      if (updated.id === groupId) setGroup(updated);
    };
    const onParticipantJoined = (updated: GroupOrder) => {
      if (updated.id !== groupId) return;
      const prev = latestGroupRef.current;
      if (prev && updated.participants.length > prev.participants.length) {
        const newest = updated.participants[updated.participants.length - 1];
        if (newest && newest.userId !== user?.id) {
          onNotify(
            'success',
            `${newest.userName} joined live!`,
            `${updated.participants.length} / ${updated.minGroupSize} members in ${updated.code}.`
          );
        }
      }
      setGroup(updated);
    };

    const silentRefresh = () => {
      apiRequest<{ group: GroupOrder; restaurant: Restaurant; menuItems: FoodItem[] }>(
        `/api/groups/${groupId}`
      )
        .then((res) => {
          setGroup(res.group);
          setRestaurant(res.restaurant);
          setMenuItems(res.menuItems);
        })
        .catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') silentRefresh();
    };
    const onFocus = () => silentRefresh();
    const unsubCrossTab = subscribeCrossTabGroupsChanged((changedId) => {
      if (!changedId || changedId === groupId) silentRefresh();
    });

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('group:presence', onPresence);
    socket.on('group:updated', onGroupUpdate);
    socket.on('group:participant_joined', onParticipantJoined);
    socket.on('group:stage_changed', onGroupUpdate);
    socket.on('group:cancelled', onGroupUpdate);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', onFocus);

    return () => {
      socket.emit('room:leave', { room });
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('group:presence', onPresence);
      socket.off('group:updated', onGroupUpdate);
      socket.off('group:participant_joined', onParticipantJoined);
      socket.off('group:stage_changed', onGroupUpdate);
      socket.off('group:cancelled', onGroupUpdate);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', onFocus);
      unsubCrossTab();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, user?.id, user?.name]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <div className="h-44 rounded-2xl bg-[#F3EFEA] animate-pulse" />
        <div className="h-64 rounded-2xl bg-[#F3EFEA] animate-pulse" />
      </div>
    );
  }

  if (error || !group) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-lg font-bold text-[#1C1917]">{error || 'Group not found'}</p>
        <button
          onClick={() => navigate('groups')}
          className="mt-4 px-5 py-2.5 rounded-lg bg-[#FC8019] text-white text-sm font-semibold"
        >
          Back to Group Orders
        </button>
      </div>
    );
  }

  const myParticipant = user ? group.participants.find((p) => p.userId === user.id) : undefined;
  const count = group.participants.length;
  const pct = Math.min(100, Math.round((count / Math.max(1, group.minGroupSize)) * 100));
  const isOpen = ['created', 'joining', 'min_achieved'].includes(group.stage);
  const isTerminal = ['expired', 'cancelled'].includes(group.stage);
  const stageIdx = getStageIndex(group.stage);
  const currentUnitPrice =
    group.activeTier === 'full_group'
      ? group.sampleGroupPrice
      : group.activeTier === 'basic_group'
        ? group.sampleBasicPrice
        : group.sampleIndividualPrice;

  const selectedItems = menuItems.filter((m) => (joinQty[m.id] || 0) > 0);

  const handleCopyInvite = () => {
    const link = `${window.location.origin}${window.location.pathname}#code/${group.code}`;
    navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    onNotify('info', 'Live invite link copied', `Share ${link} or code ${group.code}`);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleCopyCodeOnly = () => {
    navigator.clipboard?.writeText(group.code).catch(() => {});
    setCodeCopied(true);
    onNotify('info', `Group code ${group.code} copied`, 'Friends can enter it on Group Orders to join live.');
    window.setTimeout(() => setCodeCopied(false), 2000);
  };

  const handleJoin = async () => {
    if (!user) {
      onNotify('info', 'Sign in to join this group order');
      navigate('auth');
      return;
    }
    if (selectedItems.length === 0) {
      onNotify('error', 'Select at least one dish to join');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ group: GroupOrder }>(`/api/groups/${group.id}/join`, {
        method: 'POST',
        body: JSON.stringify({
          items: selectedItems.map((m) => ({
            foodItemId: m.id,
            quantity: joinQty[m.id],
            preferences: notes || undefined,
          })),
          notes: notes || undefined,
        }),
      });
      setGroup(res.group);
      notifyCrossTabGroupsChanged(res.group.id);
      onNotify('success', `Joined ${group.title}!`, 'Proceed to individual checkout to lock your meal.');
    } catch (err) {
      onNotify('error', 'Could not join group', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ group: GroupOrder }>(`/api/groups/${group.id}/leave`, {
        method: 'POST',
      });
      setGroup(res.group);
      onNotify('info', 'Left group order', 'Any simulated payment has been refunded.');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLockNow = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ group: GroupOrder }>(`/api/groups/${group.id}/lock`, {
        method: 'POST',
      });
      setGroup(res.group);
      onNotify('success', 'Orders locked & sent to restaurant');
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSimulateExpire = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ group: GroupOrder; refundCount: number }>(
        `/api/groups/${group.id}/simulate-expire`,
        { method: 'POST' }
      );
      setGroup(res.group);
      onNotify(
        'info',
        'Simulated deadline expired',
        `Discount blocked. ${res.refundCount} simulated refund(s) issued.`
      );
    } catch (err) {
      onNotify('error', (err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCopyOtp = () => {
    if (!group.deliveryOtp) return;
    navigator.clipboard?.writeText(group.deliveryOtp).catch(() => {});
    setOtpCopied(true);
    onNotify('info', 'Shared Group OTP copied', `OTP: ${group.deliveryOtp}`);
    window.setTimeout(() => setOtpCopied(false), 2000);
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNotify('info', 'Please sign in first to validate the delivery OTP.');
      navigate('auth');
      return;
    }
    const clean = riderOtpInput.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      setOtpError('Enter the 4-digit OTP shared by the group members.');
      return;
    }
    setOtpError('');
    setBusy(true);
    try {
      const res = await apiRequest<{ group: GroupOrder; message: string }>(
        `/api/groups/${group.id}/verify-otp`,
        {
          method: 'POST',
          body: JSON.stringify({ otp: clean }),
        }
      );
      setGroup(res.group);
      setRiderOtpInput('');
      onNotify('success', 'Delivery OTP Verified!', res.message);
    } catch (err) {
      const msg = (err as Error).message;
      setOtpError(msg);
      onNotify('error', 'OTP Verification Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate('groups')}
          className="text-xs font-semibold text-[#665F57] hover:text-[#1C1917]"
        >
          ← Back to Group Orders
        </button>
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#665F57]">
          <span
            title={presenceUsers.length > 0 ? `Live now: ${presenceUsers.join(', ')}` : 'Live room presence'}
            className="inline-flex items-center gap-1.5 font-medium text-[#1C1917]"
          >
            <Users className="w-3.5 h-3.5 text-[#FC8019]" />
            {presenceCount} {presenceCount === 1 ? 'person' : 'people'} live in room
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Radio className={`w-3.5 h-3.5 ${socketLive ? 'text-[#15803D]' : 'text-[#B45309]'}`} />
            <span>{socketLive ? 'Real-time sync connected' : 'Reconnecting live sync'}</span>
          </span>
        </div>
      </div>

      {/* Prominent One-Initiator Share Invite Code Banner */}
      {isOpen && (
        <section className="cb-card p-5 sm:p-6 bg-[#FFF8F2] border-[#FFE3CC] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#FC8019] text-white flex items-center justify-center shrink-0">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#1C1917]">
                {user?.id === group.creatorId
                  ? 'You initiated this group — share this code so everyone joins live'
                  : 'Invite more friends into this live group room with this code'}
              </p>
              <p className="text-xs text-[#665F57] mt-0.5">
                Anyone who opens <span className="font-semibold text-[#1C1917]">Group Orders</span> and enters{' '}
                <span className="font-mono font-bold text-[#1C1917]">{group.code}</span> (or uses the link) joins immediately in real time.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <span className="px-4 py-2 rounded-xl bg-white border border-[#E8E3DC] font-mono text-xl font-extrabold tracking-[0.22em] text-[#1C1917] tabular-nums select-all">
              {group.code}
            </span>
            <button
              type="button"
              onClick={handleCopyCodeOnly}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#E8E3DC] hover:border-[#FC8019] text-xs font-semibold text-[#1C1917] transition-colors"
            >
              {codeCopied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              {codeCopied ? 'Code Copied' : 'Copy Code'}
            </button>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#FC8019] text-white text-xs font-semibold transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#86EFAC]" /> : <Share2 className="w-3.5 h-3.5" />}
              {copied ? 'Link Copied' : 'Copy Invite Link'}
            </button>
          </div>
        </section>
      )}

      {/* Hero Banner */}
      <div className="cb-card overflow-hidden grid lg:grid-cols-12">
        <div className="lg:col-span-5 h-56 lg:h-auto relative bg-[#F3EFEA]">
          <FoodImage
            src={group.featuredImage || restaurant?.image}
            alt={group.title}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium text-[#665F57]">
                {group.restaurantName} · Live Google Maps Drop-Off · Simulated
              </p>
              <button
                onClick={handleCopyInvite}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E8E3DC] hover:bg-[#FAF9F7] text-xs font-mono font-semibold text-[#1C1917]"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                Code: {group.code}
              </button>
            </div>
            <h1 className="text-3xl font-extrabold text-[#1C1917] mt-1">{group.title}</h1>
            <p className="text-sm text-[#665F57] mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#FC8019]" />
                Drop-Off: {group.deliveryLocation?.address || group.pickupPoint || deliveryLocation.address}
              </span>
              <CountdownTimer closesAt={group.closesAt} stopped={!isOpen} />
            </p>
          </div>

          {/* Pricing Tier Thermometer */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <span className="inline-flex items-center gap-1.5 font-bold text-[#1C1917] tabular-nums">
                <Users className="w-4 h-4 text-[#FC8019]" />
                {count} / {group.minGroupSize} students joined
              </span>
              <span className="text-xs font-mono font-semibold tabular-nums text-[#15803D]">
                Current tier: {formatINR(currentUnitPrice)} (Solo {formatINR(group.sampleIndividualPrice)})
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-[#F3EFEA] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  group.activeTier === 'full_group'
                    ? 'bg-[#15803D]'
                    : isTerminal
                      ? 'bg-[#B91C1C]'
                      : 'bg-[#FC8019]'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
              <div
                className={`p-2.5 rounded-lg border ${
                  group.activeTier === 'individual'
                    ? 'border-[#1C1917] bg-[#FAF9F7]'
                    : 'border-[#E8E3DC] bg-white opacity-70'
                }`}
              >
                <p className="font-semibold text-[#1C1917]">1–{group.basicTierMinSize - 1} Students</p>
                <p className="font-mono text-[#665F57] mt-0.5">
                  {formatINR(group.sampleIndividualPrice)} · Solo
                </p>
              </div>
              <div
                className={`p-2.5 rounded-lg border ${
                  group.activeTier === 'basic_group'
                    ? 'border-[#B45309] bg-[#FFFBEB]'
                    : 'border-[#E8E3DC] bg-white opacity-80'
                }`}
              >
                <p className="font-semibold text-[#1C1917]">
                  {group.basicTierMinSize}–{group.minGroupSize - 1} Students
                </p>
                <p className="font-mono text-[#B45309] mt-0.5">
                  {formatINR(group.sampleBasicPrice)} · Basic
                </p>
              </div>
              <div
                className={`p-2.5 rounded-lg border ${
                  group.activeTier === 'full_group'
                    ? 'border-[#15803D] bg-[#F0FDF4]'
                    : 'border-[#E8E3DC] bg-white opacity-80'
                }`}
              >
                <p className="font-semibold text-[#1C1917]">{group.minGroupSize}+ Students</p>
                <p className="font-mono text-[#15803D] mt-0.5">
                  {formatINR(group.sampleGroupPrice)} · Full Deal
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 7-Stage Real-Time Order Tracker */}
      <section className="cb-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <h2 className="text-base font-bold text-[#1C1917]">
            Live Group Status: {STAGE_LABELS[group.stage] || group.stage}
          </h2>
          <span className="text-xs font-mono text-[#665F57] tabular-nums">
            Margin guard: {group.marginViable ? 'Viable' : 'Blocked'} ({group.estimatedContributionMarginPct}% est.)
          </span>
        </div>

        {isTerminal ? (
          <div className="p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C] flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {group.stage === 'expired'
                  ? 'Minimum group size was not reached before the deadline.'
                  : 'This group order was cancelled.'}
              </p>
              <p className="text-xs mt-1">
                Exclusive group discounts were not activated. Prepaid participants have received
                simulated refunds.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {STAGES.map((st, idx) => {
              const reached = idx <= stageIdx;
              const current = idx === stageIdx;
              return (
                <div key={st.key} className="flex flex-col gap-1.5">
                  <div
                    className={`h-1.5 rounded-full ${
                      reached ? (group.stage === 'completed' || current ? 'bg-[#15803D]' : 'bg-[#FC8019]') : 'bg-[#E8E3DC]'
                    }`}
                  />
                  <span
                    className={`text-xs ${
                      reached ? 'font-semibold text-[#1C1917]' : 'text-[#665F57]'
                    }`}
                  >
                    {idx + 1}. {st.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Live Delivery Rider Movement Map */}
      {!isTerminal && (
        <section className="space-y-4">
          <LiveDeliveryTrackerMap
            destination={group.deliveryLocation || deliveryLocation}
            restaurantName={group.restaurantName}
            orderCode={group.code}
            orderStage={STAGE_LABELS[group.stage] || group.stage}
            isDelivered={Boolean(group.otpVerified || group.stage === 'completed')}
          />

          {/* Shared Group Delivery OTP & Rider OTP Verification */}
          <div className="grid md:grid-cols-2 gap-4">
            {/* Shared OTP shown to all group members */}
            <div
              className={`cb-card p-5 flex flex-col justify-between gap-3 ${
                group.otpVerified ? 'bg-[#F0FDF4] border-[#BBF7D0]' : 'bg-[#FFF8F2] border-[#FFE3CC]'
              }`}
            >
              <div className="space-y-1">
                <p
                  className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                    group.otpVerified ? 'text-[#15803D]' : 'text-[#9A3412]'
                  }`}
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>
                    {group.otpVerified
                      ? 'Order Verified & Completed'
                      : `Shared Group Delivery OTP · Same for all ${group.participants.length} members`}
                  </span>
                </p>
                <p className="text-xs text-[#665F57]">
                  {group.otpVerified
                    ? `Verified at handover${group.otpVerifiedBy ? ` by ${group.otpVerifiedBy}` : ''}. All ${group.participants.length} orders marked delivered.`
                    : 'Every member in this group receives this exact same OTP. Share it with the rider to validate handover.'}
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-3xl font-mono font-extrabold tracking-[0.28em] text-[#1C1917] tabular-nums">
                  {group.deliveryOtp || '----'}
                </span>
                {group.deliveryOtp && (
                  <button
                    type="button"
                    onClick={handleCopyOtp}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E8E3DC] hover:border-[#FC8019] text-xs font-semibold text-[#1C1917]"
                  >
                    {otpCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" /> Copy OTP
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Rider Handover OTP Validation Form */}
            <div className="cb-card p-5 space-y-3 bg-white">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#1C1917] inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#FC8019]" />
                  <span>Rider OTP Verification (Handover)</span>
                </p>
                <p className="text-xs text-[#665F57]">
                  {group.otpVerified
                    ? 'Handover validated successfully for every member of this group.'
                    : 'Enter the 4-digit OTP provided by any group member to validate & complete the delivery.'}
                </p>
              </div>

              {group.otpVerified ? (
                <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-sm font-semibold text-[#15803D] inline-flex items-center gap-2 w-full">
                  <Check className="w-4 h-4" />
                  <span>Delivery Confirmed via Shared OTP {group.deliveryOtp}</span>
                </div>
              ) : (
                <form onSubmit={handleVerifyOtp} className="space-y-2">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={riderOtpInput}
                      onChange={(e) => {
                        setRiderOtpInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                        setOtpError('');
                      }}
                      placeholder="Enter 4-digit OTP"
                      aria-label="Enter 4-digit delivery OTP"
                      className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] font-mono text-base font-bold tracking-[0.25em] text-center focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
                    />
                    <button
                      type="submit"
                      disabled={busy || riderOtpInput.length !== 4}
                      className="px-4 py-2.5 rounded-lg bg-[#1C1917] hover:bg-[#FC8019] disabled:opacity-45 text-white text-xs font-semibold whitespace-nowrap transition-colors"
                    >
                      Validate OTP
                    </button>
                  </div>
                  {otpError && <p className="text-xs text-[#B91C1C] font-medium">{otpError}</p>}
                </form>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Join or My Group Action Panel */}
        <div className="lg:col-span-6 space-y-6">
          {myParticipant ? (
            <div className="cb-card p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-[#1C1917]">You are in this group</h2>
                  <p className="text-xs text-[#665F57] mt-0.5">
                    Separate bill & individual payment · Status:{' '}
                    <span className="font-semibold text-[#1C1917]">
                      {myParticipant.paymentStatus.toUpperCase()}
                    </span>
                  </p>
                </div>
                {isOpen && (
                  <button
                    onClick={handleLeave}
                    disabled={busy}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B91C1C] hover:underline"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Leave
                  </button>
                )}
              </div>

              <div className="divide-y divide-[#F0EBE4]">
                {myParticipant.items.map((item) => (
                  <div key={item.foodItemId} className="py-2.5 flex justify-between text-sm">
                    <div>
                      <p className="font-semibold text-[#1C1917]">
                        {item.quantity} × {item.name}
                      </p>
                      {item.preferences && (
                        <p className="text-xs text-[#665F57]">Note: {item.preferences}</p>
                      )}
                    </div>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatINR(
                        (group.activeTier === 'full_group'
                          ? item.groupPrice
                          : group.activeTier === 'basic_group'
                            ? item.basicGroupPrice
                            : item.individualPrice) * item.quantity
                      )}
                    </span>
                  </div>
                ))}
              </div>

              {myParticipant.paymentStatus === 'paid' ? (
                <button
                  onClick={() => navigate('orders')}
                  className="w-full py-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#15803D] text-sm font-semibold"
                >
                  Paid {formatINR(myParticipant.paidAmount)} (Simulated) · View Order & OTP
                </button>
              ) : isOpen ? (
                <button
                  onClick={() => onStartGroupCheckout(group)}
                  className="w-full py-3 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  Pay My Share Separately
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : null}
            </div>
          ) : isOpen ? (
            <div className="cb-card p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-[#1C1917]">Join with Your Own Order</h2>
                <p className="text-xs text-[#665F57] mt-0.5">
                  Each student picks their own dishes and pays individually.
                </p>
              </div>
              <div className="divide-y divide-[#F0EBE4]">
                {menuItems.map((item) => {
                  const qty = joinQty[item.id] || 0;
                  return (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1C1917] truncate">{item.name}</p>
                        <p className="text-xs font-mono tabular-nums text-[#665F57]">
                          Solo {formatINR(item.individualPrice)} · Full{' '}
                          <span className="text-[#15803D] font-semibold">
                            {formatINR(item.groupPrice)}
                          </span>
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setJoinQty((p) => ({ ...p, [item.id]: Math.max(0, (p[item.id] || 0) - 1) }))
                          }
                          className="w-8 h-8 rounded-lg border border-[#E8E3DC] flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-5 text-center font-mono text-sm font-semibold tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setJoinQty((p) => ({ ...p, [item.id]: Math.min(6, (p[item.id] || 0) + 1) }))
                          }
                          className="w-8 h-8 rounded-lg border border-[#E8E3DC] flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional food preference (e.g., less spicy, extra chutney)"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E8E3DC] text-sm focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />

              <button
                onClick={handleJoin}
                disabled={busy || selectedItems.length === 0}
                className="w-full py-3 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] disabled:opacity-50 text-white text-sm font-semibold"
              >
                {busy
                  ? 'Joining group...'
                  : user
                    ? `Join Group (${count + 1}/${group.minGroupSize})`
                    : 'Sign In to Join Group'}
              </button>
            </div>
          ) : null}

          {/* Hackathon Demo Controls */}
          {isOpen && user && (user.id === group.creatorId || user.role === 'admin' || user.role === 'restaurant') && (
            <div className="cb-card p-5 space-y-3 bg-[#FAF9F7]">
              <p className="text-xs font-semibold text-[#1C1917]">
                Host / Demo Controls
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={handleLockNow}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1C1917] text-white text-xs font-semibold"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock & Send to Kitchen
                </button>
                {count < group.minGroupSize && (
                  <button
                    onClick={handleSimulateExpire}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#FECACA] bg-white text-[#B91C1C] text-xs font-semibold"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Simulate Unmet Deadline & Refund
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right: Participants & Live Activity Feed */}
        <div className="lg:col-span-6 space-y-6">
          <div className="cb-card p-6">
            <h2 className="text-base font-bold text-[#1C1917] mb-4">
              Participants ({group.participants.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-[#665F57] border-b border-[#E8E3DC]">
                    <th className="pb-2 font-medium">Student</th>
                    <th className="pb-2 font-medium">Order</th>
                    <th className="pb-2 font-medium text-right">Payment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EBE4]">
                  {group.participants.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-[#1C1917]">{p.userName}</p>
                        <p className="text-[11px] text-[#665F57]">{p.hostelName}</p>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-[#665F57]">
                        {p.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}
                      </td>
                      <td className="py-2.5 text-right text-xs font-semibold whitespace-nowrap">
                        <span
                          className={
                            p.paymentStatus === 'paid'
                              ? 'text-[#15803D]'
                              : p.paymentStatus === 'refunded'
                                ? 'text-[#B91C1C]'
                                : 'text-[#B45309]'
                          }
                        >
                          {p.paymentStatus === 'paid'
                            ? `Paid`
                            : p.paymentStatus === 'refunded'
                              ? 'Refunded'
                              : 'Pending'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="cb-card p-6">
            <h2 className="text-base font-bold text-[#1C1917] mb-3">Live Activity Log</h2>
            <ul className="space-y-3 text-xs">
              {[...group.historyEvents].reverse().map((ev, i) => (
                <li key={`${ev.timestamp}-${i}`} className="flex justify-between gap-4 border-b border-[#F0EBE4] pb-2.5 last:border-0">
                  <span className="text-[#1C1917] leading-relaxed">{ev.message}</span>
                  <span className="text-[#665F57] whitespace-nowrap shrink-0 font-mono">
                    {formatRelativeTime(ev.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
