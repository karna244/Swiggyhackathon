import { Users, ArrowRight } from 'lucide-react';
import type { GroupOrder } from '../types';
import { formatINR, STAGE_LABELS } from '../lib/api';
import { FoodImage } from './FoodImage';
import { CountdownTimer } from './CountdownTimer';

interface GroupOrderCardProps {
  group: GroupOrder;
  onSelect: (groupId: string) => void;
  joined?: boolean;
}

export function GroupOrderCard({ group, onSelect, joined }: GroupOrderCardProps) {
  const count = group.participants.length;
  const target = group.minGroupSize;
  const pct = Math.min(100, Math.round((count / Math.max(1, target)) * 100));
  const fullUnlocked = group.activeTier === 'full_group';
  const basicUnlocked = group.activeTier === 'basic_group';
  const isClosed = ['locked', 'preparing', 'ready', 'completed', 'expired', 'cancelled'].includes(
    group.stage
  );
  const currentPrice = fullUnlocked
    ? group.sampleGroupPrice
    : basicUnlocked
      ? group.sampleBasicPrice
      : group.sampleIndividualPrice;
  const saving = group.sampleIndividualPrice - group.sampleGroupPrice;

  return (
    <article
      onClick={() => onSelect(group.id)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(group.id);
        }
      }}
      className="cb-card cb-card-interactive overflow-hidden flex flex-col text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FC8019]"
    >
      <div className="relative h-44 bg-[#F3EFEA] overflow-hidden shrink-0">
        <FoodImage
          src={group.featuredImage || group.restaurantImage}
          alt={`${group.title} from ${group.restaurantName}`}
          className="w-full h-full object-cover"
          fallbackLabel={group.restaurantName}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent" />
        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white">
          <div className="min-w-0">
            <p className="text-xs text-white/85 truncate">
              {group.restaurantName} · {group.hostelName}
            </p>
            <h3 className="text-lg font-bold leading-tight truncate">{group.title}</h3>
          </div>
          <span className="font-mono text-xs bg-black/55 backdrop-blur px-2 py-1 rounded text-white/95 shrink-0 ml-2">
            {group.code}
          </span>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <div className="flex items-center justify-between text-xs text-[#665F57] gap-2">
          <span className="truncate">
            {STAGE_LABELS[group.stage] || group.stage}
            {group.isDemo ? ' · Simulated' : ''}
          </span>
          <CountdownTimer closesAt={group.closesAt} stopped={isClosed} />
        </div>

        {/* Participant Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#1C1917] tabular-nums">
              <Users className="w-3.5 h-3.5 text-[#665F57]" />
              {count}/{target} joined
            </span>
            <span
              className={`font-medium ${
                fullUnlocked
                  ? 'text-[#15803D]'
                  : basicUnlocked
                    ? 'text-[#B45309]'
                    : 'text-[#665F57]'
              }`}
            >
              {fullUnlocked
                ? 'Full deal unlocked'
                : basicUnlocked
                  ? `${Math.max(0, target - count)} more for ${formatINR(group.sampleGroupPrice)}`
                  : `${Math.max(0, group.basicTierMinSize - count)} more for basic tier`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#F3EFEA] overflow-hidden">
            <div
              className={`h-full rounded-full transition-transform duration-300 origin-left ${
                fullUnlocked ? 'bg-[#15803D]' : 'bg-[#FC8019]'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Pricing Comparison Row */}
        <div className="mt-auto pt-3 border-t border-[#F0EBE4] flex items-center justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-lg font-bold text-[#1C1917] font-mono">
                {formatINR(group.sampleGroupPrice)}
              </span>
              <span className="text-xs text-[#665F57] line-through font-mono">
                {formatINR(group.sampleIndividualPrice)}
              </span>
              <span className="text-xs font-semibold text-[#15803D]">
                Save {formatINR(saving)}
              </span>
            </div>
            <p className="text-[11px] text-[#665F57] mt-0.5 tabular-nums">
              Current tier: {formatINR(currentPrice)} · {group.featuredItemName}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 ${
              joined
                ? 'bg-[#F0FDF4] text-[#15803D]'
                : isClosed
                  ? 'bg-[#F3EFEA] text-[#665F57]'
                  : 'bg-[#FC8019] text-white'
            }`}
          >
            {joined ? 'View' : isClosed ? 'Track' : 'Join'}
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </article>
  );
}
