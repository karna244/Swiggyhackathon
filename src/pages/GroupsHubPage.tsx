import { useEffect, useState } from 'react';
import { KeyRound, Plus, ArrowRight, Radio } from 'lucide-react';
import type { GroupOrder, User } from '../types';
import { apiRequest, extractGroupCode, getSocket } from '../lib/api';
import { GroupOrderCard } from '../components/GroupOrderCard';
import type { RoutePath } from '../components/Header';

interface GroupsHubPageProps {
  groups: GroupOrder[];
  user: User | null;
  initialFocusJoin?: boolean;
  navigate: (r: RoutePath, param?: string) => void;
  onNotify: (tone: 'success' | 'error' | 'info', title: string, desc?: string) => void;
}

export function GroupsHubPage({
  groups,
  user,
  initialFocusJoin = false,
  navigate,
  onNotify,
}: GroupsHubPageProps) {
  const [code, setCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'tracking' | 'closed'>('all');
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [socketLive, setSocketLive] = useState(false);

  useEffect(() => {
    const socket = getSocket();
    setSocketLive(socket.connected);
    const onConnect = () => setSocketLive(true);
    const onDisconnect = () => setSocketLive(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  const lookupAndJoinRoom = async (rawCode: string) => {
    const cleaned = extractGroupCode(rawCode);
    if (!cleaned) {
      setLookupError('Enter a 6-character group invite code or paste the invite link.');
      return;
    }
    setCode(cleaned);
    setLookupError('');
    setLookupBusy(true);
    try {
      const res = await apiRequest<{ group: GroupOrder; matchedBy?: 'code' | 'id' | 'otp' }>(
        `/api/groups/code/${encodeURIComponent(cleaned)}`
      );
      if (res.matchedBy === 'otp') {
        onNotify(
          'info',
          `Matched by Delivery OTP ${cleaned}`,
          `Opening ${res.group.title} (Invite code: ${res.group.code}).`
        );
      } else {
        onNotify('info', `Opening live room: ${res.group.title}`, `Invite code ${res.group.code}`);
      }
      navigate('group-detail', res.group.id);
    } catch (err) {
      setLookupError((err as Error).message);
    } finally {
      setLookupBusy(false);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    await lookupAndJoinRoom(code);
  };

  const openSampleCodes = groups
    .filter((g) => ['created', 'joining', 'min_achieved'].includes(g.stage))
    .slice(0, 5)
    .map((g) => g.code);
  const sampleCodes =
    openSampleCodes.length > 0 ? openSampleCodes : ['BRY710', 'MTR842', 'TRF319', 'EMP504', 'MGH908'];

  const filtered = groups.filter((g) => {
    if (statusFilter === 'open') return ['created', 'joining', 'min_achieved'].includes(g.stage);
    if (statusFilter === 'tracking') return ['locked', 'preparing', 'ready'].includes(g.stage);
    if (statusFilter === 'closed') return ['completed', 'expired', 'cancelled'].includes(g.stage);
    return true;
  });

  const userGroupIds = new Set(
    groups.filter((g) => user && g.participants.some((p) => p.userId === user.id)).map((g) => g.id)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#665F57] mb-1.5">
            <Radio className={`w-3.5 h-3.5 ${socketLive ? 'text-[#15803D]' : 'text-[#B45309]'}`} />
            <span>{socketLive ? 'Real-time rooms live' : 'Connecting real-time sync…'}</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1C1917]">
            Group Orders
          </h1>
          <p className="text-sm text-[#665F57] mt-1">
            One person starts a group and gets a 6-character code. Everyone else enters the code to join live in real time.
          </p>
        </div>

        <button
          onClick={() => navigate('create-group')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-white text-sm font-semibold whitespace-nowrap w-fit"
        >
          <Plus className="w-4 h-4" />
          Start Group & Get Code
        </button>
      </div>

      {/* Join by Unique Code Panel */}
      <form
        onSubmit={handleJoinByCode}
        className="cb-card p-5 sm:p-6 bg-[#FFF8F2] border-[#FFE3CC] flex flex-col lg:flex-row lg:items-center justify-between gap-5"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#FC8019] text-white flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="space-y-2">
            <div>
              <h2 className="text-base font-bold text-[#1C1917]">Join Any Group Live with Code</h2>
              <p className="text-xs text-[#665F57] mt-0.5">
                Enter the 6-character code shared by the group initiator to jump straight into their live room.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#665F57]">
              <span>Active codes:</span>
              {sampleCodes.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => {
                    setCode(sc);
                    setLookupError('');
                    lookupAndJoinRoom(sc);
                  }}
                  className="px-2 py-0.5 rounded-md bg-white border border-[#E8E3DC] hover:border-[#FC8019] font-mono font-semibold text-[#1C1917] transition-colors"
                >
                  {sc}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            autoFocus={initialFocusJoin}
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setLookupError('');
            }}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              const extracted = extractGroupCode(pasted);
              if (extracted) {
                e.preventDefault();
                setCode(extracted);
                setLookupError('');
              }
            }}
            placeholder="BRY710 or paste link"
            aria-label="Group invite code"
            className="px-4 py-2.5 rounded-xl bg-white border border-[#E8E3DC] font-mono text-sm sm:text-base font-bold tracking-[0.12em] uppercase w-48 sm:w-52 text-center focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
          />
          <button
            type="submit"
            disabled={lookupBusy || !code.trim()}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#1C1917] hover:bg-[#FC8019] disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap transition-colors"
          >
            {lookupBusy ? 'Joining…' : 'Join Live'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
      {lookupError && <p className="text-sm text-[#B91C1C] -mt-5 font-medium">{lookupError}</p>}

      {/* Filter Bar */}
      <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg w-fit">
        {(
          [
            { key: 'all', label: 'All Groups' },
            { key: 'open', label: 'Open to Join' },
            { key: 'tracking', label: 'Preparing / Locked' },
            { key: 'closed', label: 'Past / Expired' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setStatusFilter(tab.key)}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
              statusFilter === tab.key ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="cb-card p-10 text-center">
          <p className="font-semibold text-[#1C1917]">No groups in this view.</p>
          <p className="text-sm text-[#665F57] mt-1">
            Switch filter or create a new hostel group order.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((g) => (
            <GroupOrderCard
              key={g.id}
              group={g}
              joined={userGroupIds.has(g.id)}
              onSelect={(id) => navigate('group-detail', id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
