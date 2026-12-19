import { useMemo, useState } from 'react';
import { MapPin, Plus, ArrowRight, KeyRound, Lock, Heart, ChevronDown, ChevronUp } from 'lucide-react';
import type {
  CampusDeal,
  DeliveryLocation,
  FoodCategory,
  FoodItem,
  GroupOrder,
  User,
} from '../types';
import { formatINR } from '../lib/api';
import { GroupOrderCard } from '../components/GroupOrderCard';
import { FoodImage } from '../components/FoodImage';
import { GoogleMapLocationPicker } from '../components/GoogleMapLocationPicker';
import type { RoutePath } from '../components/Header';

const CATEGORIES: Array<'All' | FoodCategory> = [
  'All',
  'Biryani',
  'South Indian',
  'North Indian',
  'Pizza',
  'Burgers',
  'Rolls',
  'Chinese',
];

interface StudentHomePageProps {
  user: User | null;
  deliveryLocation: DeliveryLocation;
  onChangeDeliveryLocation: (loc: DeliveryLocation) => void;
  groups: GroupOrder[];
  deals: CampusDeal[];
  allItems: Array<FoodItem & { restaurantName?: string }>;
  onToggleFavourite: (itemId: string) => void;
  navigate: (r: RoutePath, param?: string) => void;
}

export function StudentHomePage({
  user,
  deliveryLocation,
  onChangeDeliveryLocation,
  groups,
  deals,
  allItems,
  onToggleFavourite,
  navigate,
}: StudentHomePageProps) {
  const [selectedCategory, setSelectedCategory] = useState<'All' | FoodCategory>('All');
  const [hostelFilter, setHostelFilter] = useState<'all' | 'mine'>('all');
  const [mapOpen, setMapOpen] = useState(false);

  const visibleGroups = useMemo(() => {
    const active = groups.filter((g) =>
      ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready'].includes(g.stage)
    );
    if (hostelFilter === 'mine') {
      return active.filter((g) => g.stage === 'joining' || g.stage === 'min_achieved');
    }
    return active;
  }, [groups, hostelFilter]);

  const budgetItems = useMemo(() => {
    const base =
      selectedCategory === 'All'
        ? allItems
        : allItems.filter((i) => i.category === selectedCategory);
    return [...base].sort((a, b) => a.groupPrice - b.groupPrice).slice(0, 6);
  }, [allItems, selectedCategory]);

  const userGroupIds = new Set(
    groups
      .filter((g) => user && g.participants.some((p) => p.userId === user.id))
      .map((g) => g.id)
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-12">
      {/* Greeting & Campus Selector */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1917]">
            Good evening! What are we eating today?
          </h1>
          <p className="text-base text-[#665F57] mt-1.5">
            Better food. Better prices. Together.
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
            <button
              type="button"
              onClick={() => setMapOpen((o) => !o)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[#E8E3DC] bg-white hover:border-[#FC8019] text-left transition-colors max-w-full"
            >
              <MapPin className="w-4 h-4 text-[#FC8019] shrink-0" />
              <span className="truncate max-w-[260px] sm:max-w-sm font-medium text-[#1C1917]">
                {deliveryLocation.address}
              </span>
              {mapOpen ? (
                <ChevronUp className="w-4 h-4 text-[#665F57] shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#665F57] shrink-0" />
              )}
            </button>
            <span className="text-xs font-mono text-[#665F57] tabular-nums">
              {deliveryLocation.lat.toFixed(4)}, {deliveryLocation.lng.toFixed(4)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => navigate('join-group')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/95 border border-[#E8E3DC] hover:border-[#D6CFC5] text-sm font-semibold text-[#1C1917] whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4 text-[#665F57]" />
            Join with Code
          </button>
          <button
            onClick={() => navigate('create-group')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-sm font-semibold text-white whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create Your Own Group
          </button>
        </div>
      </section>

      {mapOpen && (
        <section className="cb-card p-5 sm:p-6">
          <GoogleMapLocationPicker
            value={deliveryLocation}
            onChange={onChangeDeliveryLocation}
            label="Update Your Delivery Location on Google Maps"
          />
        </section>
      )}

      {/* Shared Group Delivery OTPs on Dashboard */}
      {user &&
        (() => {
          const myOtpGroups = groups.filter(
            (g) =>
              g.deliveryOtp &&
              ['created', 'joining', 'min_achieved', 'locked', 'preparing', 'ready'].includes(g.stage) &&
              g.participants.some((p) => p.userId === user.id)
          );
          if (myOtpGroups.length === 0) return null;
          return (
            <section className="space-y-3">
              {myOtpGroups.map((g) => (
                <div
                  key={g.id}
                  className="cb-card p-5 bg-gradient-to-r from-[#1C1917] to-[#2E2620] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-none shadow-lg"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FC8019]">
                      Shared Group Delivery OTP · Same for all {g.participants.length} members
                    </p>
                    <h2 className="text-lg font-extrabold truncate">
                      {g.title} ({g.restaurantName})
                    </h2>
                    <p className="text-xs text-white/75">
                      Share this 4-digit OTP with your delivery partner at handover to verify the order.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="px-4 py-2 rounded-xl bg-white/10 border border-white/20 text-center">
                      <p className="text-[10px] uppercase tracking-wider text-white/70">OTP</p>
                      <p className="text-2xl font-mono font-extrabold tracking-[0.25em] text-[#FC8019] tabular-nums">
                        {g.deliveryOtp}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('group-detail', g.id)}
                      className="px-4 py-2.5 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Track & Verify
                    </button>
                  </div>
                </div>
              ))}
            </section>
          );
        })()}

      {/* Active Group Orders */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#1C1917]">Active Group Orders</h2>
            <p className="text-sm text-[#665F57] mt-0.5">
              Join before the timer ends to unlock shared delivery and campus-tier pricing (simulated data).
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg">
            <button
              onClick={() => setHostelFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                hostelFilter === 'all' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
              }`}
            >
              All Groups
            </button>
            <button
              onClick={() => setHostelFilter('mine')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                hostelFilter === 'mine' ? 'bg-white text-[#1C1917] shadow-sm' : 'text-[#665F57]'
              }`}
            >
              Open to Join
            </button>
          </div>
        </div>

        {visibleGroups.length === 0 ? (
          <div className="cb-card p-10 text-center">
            <p className="text-base font-semibold text-[#1C1917]">
              No active group orders for this hostel block yet.
            </p>
            <p className="text-sm text-[#665F57] mt-1">
              Start one and share the 6-character code with your floor group!
            </p>
            <button
              onClick={() => navigate('create-group')}
              className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#FC8019] text-white text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Create Group Order
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleGroups.map((group) => (
              <GroupOrderCard
                key={group.id}
                group={group}
                joined={userGroupIds.has(group.id)}
                onSelect={(id) => navigate('group-detail', id)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Budget-Friendly Food by Category */}
      <section>
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#1C1917]">Budget-Friendly Food</h2>
            <p className="text-sm text-[#665F57] mt-0.5">
              Group prices apply exclusively inside qualifying group orders.
            </p>
          </div>
          <button
            onClick={() => navigate('explore')}
            className="text-sm font-semibold text-[#FC8019] hover:text-[#E56E0C] inline-flex items-center gap-1 whitespace-nowrap"
          >
            Explore all restaurants
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors border ${
                selectedCategory === cat
                  ? 'bg-[#1C1917] text-white border-[#1C1917]'
                  : 'bg-white text-[#665F57] border-[#E8E3DC] hover:text-[#1C1917]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {budgetItems.map((item) => {
            const isFav = user?.favourites.includes(item.id) ?? false;
            return (
              <div
                key={item.id}
                className="cb-card overflow-hidden flex flex-col"
              >
                <div className="relative h-36 bg-[#F3EFEA]">
                  <FoodImage
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={item.category}
                  />
                  {user && (
                    <button
                      onClick={() => onToggleFavourite(item.id)}
                      aria-label={isFav ? 'Remove from favourites' : 'Add to favourites'}
                      className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 border border-[#E8E3DC] flex items-center justify-center hover:scale-105 transition-transform"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav ? 'fill-[#FC8019] text-[#FC8019]' : 'text-[#665F57]'
                        }`}
                      />
                    </button>
                  )}
                </div>
                <div className="p-4 flex-1 flex flex-col">
                  <p className="text-[11px] font-medium text-[#665F57]">
                    {item.restaurantName} · {item.category} · {item.isVeg ? 'Veg' : 'Non-veg'}
                  </p>
                  <h3 className="text-base font-bold text-[#1C1917] mt-0.5">{item.name}</h3>
                  <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                    <div className="tabular-nums">
                      <span className="text-base font-bold font-mono text-[#15803D]">
                        {formatINR(item.groupPrice)}
                      </span>
                      <span className="text-xs text-[#665F57] line-through font-mono ml-2">
                        {formatINR(item.individualPrice)}
                      </span>
                      <p className="text-[11px] text-[#665F57]">
                        Group of {item.minGroupSize}+ required
                      </p>
                    </div>
                    <button
                      onClick={() => navigate('restaurant', item.restaurantId)}
                      className="px-3 py-1.5 rounded-lg border border-[#E8E3DC] hover:border-[#FC8019] text-xs font-semibold text-[#1C1917] hover:text-[#FC8019] whitespace-nowrap"
                    >
                      View Menu
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Campus Deals (Locked unless in qualifying group) */}
      <section className="cb-card p-6 sm:p-8 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-[#1C1917]">Exclusive Campus Deals</h2>
            <p className="text-sm text-[#665F57] mt-0.5">
              These rates unlock only inside a qualifying hostel group order. Solo orders pay standard menu prices.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#665F57]">
            <Lock className="w-3.5 h-3.5" />
            Group-locked pricing
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {deals.map((deal) => (
            <div
              key={deal.id}
              className="rounded-xl border border-[#E8E3DC] bg-[#FAF9F7] p-4 flex flex-col"
            >
              <p className="text-[11px] font-semibold text-[#FC8019]">{deal.restaurantName}</p>
              <h3 className="text-sm font-bold text-[#1C1917] mt-1">{deal.title}</h3>
              <p className="text-xs text-[#665F57] mt-1.5 leading-relaxed flex-1">
                {deal.description}
              </p>
              <div className="mt-3 pt-3 border-t border-[#E8E3DC] flex items-center justify-between text-xs tabular-nums">
                <span className="font-mono font-bold text-[#15803D]">
                  {formatINR(deal.groupPrice)}{' '}
                  <span className="text-[#665F57] line-through font-normal">
                    {formatINR(deal.individualPrice)}
                  </span>
                </span>
                <span className="text-[#665F57]">{deal.minGroupSize}+ students</span>
              </div>
              <button
                onClick={() => navigate('restaurant', deal.restaurantId)}
                className="mt-3 w-full py-2 rounded-lg bg-white border border-[#E8E3DC] hover:border-[#FC8019] text-xs font-semibold text-[#1C1917] transition-colors"
              >
                Start Qualifying Group
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
