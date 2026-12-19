import { useMemo, useState } from 'react';
import {
  Search,
  Star,
  Clock,
  Heart,
  Plus,
  Users,
  AlertCircle,
  MapPin,
  Leaf,
} from 'lucide-react';
import type {
  CartItem,
  FoodCategory,
  FoodItem,
  GroupOrder,
  Restaurant,
  User,
} from '../types';
import { formatINR } from '../lib/api';
import { FoodImage } from '../components/FoodImage';
import { GroupOrderCard } from '../components/GroupOrderCard';
import type { RoutePath } from '../components/Header';

interface EnrichedRestaurant extends Restaurant {
  itemCount?: number;
  activeGroupsCount?: number;
  minGroupPrice?: number;
}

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

interface ExplorePageProps {
  restaurants: EnrichedRestaurant[];
  navigate: (r: RoutePath, param?: string) => void;
}

export function ExplorePage({ restaurants, navigate }: ExplorePageProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | FoodCategory>('All');
  const [vegOnly, setVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'time' | 'price'>('rating');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = restaurants.filter((r) => {
      const matchSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.cuisine.some((c) => c.toLowerCase().includes(q)) ||
        (r.address || '').toLowerCase().includes(q);
      const matchCat = category === 'All' || r.cuisine.includes(category);
      const matchVeg = !vegOnly || Boolean(r.isVegOnly);
      return matchSearch && matchCat && matchVeg;
    });
    if (sortBy === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'time') list = [...list].sort((a, b) => a.deliveryTimeMins - b.deliveryTimeMins);
    if (sortBy === 'price')
      list = [...list].sort((a, b) => (a.minGroupPrice || 999) - (b.minGroupPrice || 999));
    return list;
  }, [restaurants, search, category, vegOnly, sortBy]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#1C1917]">
            Explore Hotels & Menus
          </h1>
          <p className="text-sm text-[#665F57] mt-1">
            Popular Bengaluru hotels with authentic dishes & group pricing tiers (simulated ordering).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#665F57] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search hotels, area, or cuisine"
              className="pl-9 pr-4 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm w-64 focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
            />
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'rating' | 'time' | 'price')}
            aria-label="Sort restaurants"
            className="px-3 py-2 rounded-lg border border-[#E8E3DC] bg-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
          >
            <option value="rating">Top Rated</option>
            <option value="time">Fastest Delivery</option>
            <option value="price">Lowest Group Price</option>
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            onClick={() => setCategory(c)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
              category === c
                ? 'bg-[#1C1917] text-white border-[#1C1917]'
                : 'bg-white text-[#665F57] border-[#E8E3DC] hover:text-[#1C1917]'
            }`}
          >
            {c}
          </button>
        ))}
        <button
          onClick={() => setVegOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border transition-colors ${
            vegOnly
              ? 'bg-[#15803D] text-white border-[#15803D]'
              : 'bg-white text-[#15803D] border-[#BBF7D0] hover:bg-[#F0FDF4]'
          }`}
        >
          <Leaf className="w-3.5 h-3.5" />
          Pure Veg Hotels
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="cb-card p-12 text-center">
          <p className="font-semibold text-[#1C1917]">No hotels match your filter.</p>
          <button
            onClick={() => {
              setSearch('');
              setCategory('All');
              setVegOnly(false);
            }}
            className="mt-3 text-sm font-semibold text-[#FC8019]"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((r) => (
            <article
              key={r.id}
              onClick={() => navigate('restaurant', r.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  navigate('restaurant', r.id);
                }
              }}
              className="cb-card cb-card-interactive overflow-hidden cursor-pointer flex flex-col"
            >
              <div className="h-44 bg-[#F3EFEA] relative">
                <FoodImage
                  src={r.image}
                  alt={r.name}
                  className="w-full h-full object-cover"
                  fallbackLabel={r.name}
                />
                {r.isVegOnly && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#15803D]/95 text-white text-[11px] font-semibold shadow-sm">
                    <Leaf className="w-3 h-3" /> Pure Veg
                  </span>
                )}
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-lg font-bold text-[#1C1917] leading-tight">{r.name}</h2>
                  <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#15803D] shrink-0">
                    <Star className="w-3.5 h-3.5 fill-[#15803D]" />
                    {r.rating.toFixed(1)}
                  </span>
                </div>
                <p className="text-xs text-[#665F57] mt-0.5">
                  {r.cuisine.join(' · ')}
                  {r.costForTwo ? ` · ${r.costForTwo}` : ''}
                </p>
                {r.address && (
                  <p className="text-[11px] text-[#665F57] mt-1.5 inline-flex items-start gap-1 line-clamp-1">
                    <MapPin className="w-3 h-3 text-[#FC8019] shrink-0 mt-0.5" />
                    <span className="truncate">{r.address}</span>
                  </p>
                )}
                <p className="text-xs text-[#665F57] mt-2 line-clamp-2 flex-1">{r.description}</p>
                <div className="mt-4 pt-3 border-t border-[#F0EBE4] flex items-center justify-between text-xs text-[#665F57] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {r.deliveryTimeMins} min · {r.itemCount || 6} dishes
                  </span>
                  <span className="font-semibold text-[#FC8019]">
                    {r.activeGroupsCount ? `${r.activeGroupsCount} active group(s)` : 'View Menu →'}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

interface RestaurantMenuPageProps {
  restaurant: Restaurant;
  items: FoodItem[];
  activeGroups: GroupOrder[];
  user: User | null;
  onAddIndividualItem: (rest: Restaurant, item: CartItem) => void;
  onToggleFavourite: (itemId: string) => void;
  onStartGroupWithItem: (restaurantId: string, itemId: string) => void;
  navigate: (r: RoutePath, param?: string) => void;
}

export function RestaurantMenuPage({
  restaurant,
  items,
  activeGroups,
  user,
  onAddIndividualItem,
  onToggleFavourite,
  onStartGroupWithItem,
  navigate,
}: RestaurantMenuPageProps) {
  const [menuSearch, setMenuSearch] = useState('');
  const [dietFilter, setDietFilter] = useState<'all' | 'veg' | 'nonveg'>('all');

  const filteredItems = useMemo(() => {
    const q = menuSearch.trim().toLowerCase();
    return items.filter((item) => {
      const matchText =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);
      const matchDiet =
        dietFilter === 'all' || (dietFilter === 'veg' ? item.isVeg : !item.isVeg);
      return matchText && matchDiet;
    });
  }, [items, menuSearch, dietFilter]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <button
        onClick={() => navigate('explore')}
        className="text-xs font-semibold text-[#665F57] hover:text-[#1C1917]"
      >
        ← Back to Explore Hotels
      </button>

      {/* Hotel Header */}
      <div className="cb-card overflow-hidden grid md:grid-cols-12">
        <div className="md:col-span-5 h-56 md:h-auto bg-[#F3EFEA] relative">
          <FoodImage
            src={restaurant.image}
            alt={restaurant.name}
            className="w-full h-full object-cover"
          />
          {restaurant.isVegOnly && (
            <span className="absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#15803D]/95 text-white text-xs font-semibold shadow">
              <Leaf className="w-3.5 h-3.5" /> Pure Veg Hotel
            </span>
          )}
        </div>
        <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-center">
          <p className="text-xs font-medium text-[#665F57]">
            {restaurant.cuisine.join(' · ')}
            {restaurant.costForTwo ? ` · ${restaurant.costForTwo}` : ''}
          </p>
          <h1 className="text-3xl font-extrabold text-[#1C1917] mt-1">{restaurant.name}</h1>
          <p className="text-sm text-[#665F57] mt-2 leading-relaxed">{restaurant.description}</p>

          {restaurant.address && (
            <p className="text-xs text-[#1C1917] mt-3 inline-flex items-start gap-1.5">
              <MapPin className="w-4 h-4 text-[#FC8019] shrink-0 mt-0.5" />
              <span>{restaurant.address}</span>
            </p>
          )}
          {restaurant.openingHours && (
            <p className="text-xs text-[#665F57] mt-1 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#665F57] shrink-0" />
              <span>Hours: {restaurant.openingHours}</span>
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-5 text-xs text-[#1C1917] font-medium tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Star className="w-4 h-4 fill-[#15803D] text-[#15803D]" />
              {restaurant.rating} ({restaurant.reviewCount.toLocaleString('en-IN')} ratings)
            </span>
            <span>{restaurant.deliveryTimeMins} mins batch prep</span>
            <span>Min order {formatINR(restaurant.minOrderValue)}</span>
            <span>{restaurant.allowCashOnDelivery ? 'Cash accepted' : 'Digital payment only'}</span>
          </div>
          <div className="mt-5 p-3 rounded-lg bg-[#FFF4EB] text-xs text-[#9A3412] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Menu prices are approximate real-world Bengaluru prices for demo reference. Solo orders
              pay menu price; group discounts unlock when 5+ people order together.
            </span>
          </div>
        </div>
      </div>

      {/* Active Groups at this Hotel */}
      {activeGroups.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-[#1C1917] mb-4 inline-flex items-center gap-2">
            <Users className="w-5 h-5 text-[#FC8019]" />
            Open Groups Ordering from {restaurant.name}
          </h2>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {activeGroups.map((g) => (
              <GroupOrderCard
                key={g.id}
                group={g}
                onSelect={(id) => navigate('group-detail', id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Full Hotel Menu Grid */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-[#1C1917]">
            Full Menu ({filteredItems.length} of {items.length} dishes)
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#665F57] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={menuSearch}
                onChange={(e) => setMenuSearch(e.target.value)}
                placeholder="Search dishes..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[#E8E3DC] bg-white text-xs w-48 focus:outline-none focus:ring-2 focus:ring-[#FC8019]"
              />
            </div>
            {!restaurant.isVegOnly && (
              <div className="inline-flex rounded-lg border border-[#E8E3DC] bg-white p-0.5 text-xs font-semibold">
                {(['all', 'veg', 'nonveg'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDietFilter(d)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      dietFilter === d
                        ? d === 'veg'
                          ? 'bg-[#15803D] text-white'
                          : d === 'nonveg'
                            ? 'bg-[#B91C1C] text-white'
                            : 'bg-[#1C1917] text-white'
                        : 'text-[#665F57]'
                    }`}
                  >
                    {d === 'all' ? 'All' : d === 'veg' ? 'Veg' : 'Non-Veg'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-5">
          {filteredItems.map((item) => {
            const isFav = user?.favourites.includes(item.id) ?? false;
            return (
              <div key={item.id} className="cb-card p-4 flex gap-4">
                <div className="w-28 h-28 rounded-xl overflow-hidden bg-[#F3EFEA] shrink-0">
                  <FoodImage
                    src={item.image}
                    alt={item.name}
                    className="w-full h-full object-cover"
                    fallbackLabel={item.category}
                  />
                </div>
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-medium text-[#665F57] inline-flex items-center gap-1.5">
                        <span
                          className={`inline-block w-2 h-2 rounded-full ${
                            item.isVeg ? 'bg-[#15803D]' : 'bg-[#B91C1C]'
                          }`}
                        />
                        <span>
                          {item.isVeg ? 'Veg' : 'Non-veg'} · {item.category}
                          {item.isBestseller ? ' · Bestseller' : ''}
                        </span>
                      </p>
                      <h3 className="text-base font-bold text-[#1C1917]">{item.name}</h3>
                    </div>
                    {user && (
                      <button
                        onClick={() => onToggleFavourite(item.id)}
                        aria-label="Toggle favourite"
                        className="p-1 text-[#665F57] hover:text-[#FC8019]"
                      >
                        <Heart className={`w-4 h-4 ${isFav ? 'fill-[#FC8019] text-[#FC8019]' : ''}`} />
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#665F57] mt-1 line-clamp-2">{item.description}</p>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums">
                    <span className="text-[#1C1917]">
                      Solo: <strong>{formatINR(item.individualPrice)}</strong>
                    </span>
                    {restaurant.allowBasicGroupTier && (
                      <span className="text-[#B45309]">
                        3+: <strong>{formatINR(item.basicGroupPrice)}</strong>
                      </span>
                    )}
                    <span className="text-[#15803D]">
                      {item.minGroupSize}+: <strong>{formatINR(item.groupPrice)}</strong>
                    </span>
                  </div>

                  <div className="mt-auto pt-3 flex flex-wrap gap-2">
                    <button
                      onClick={() => onStartGroupWithItem(restaurant.id, item.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FC8019] hover:bg-[#E56E0C] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <Users className="w-3.5 h-3.5" />
                      Start Group ({formatINR(item.groupPrice)})
                    </button>
                    <button
                      onClick={() =>
                        onAddIndividualItem(restaurant, {
                          foodItemId: item.id,
                          name: item.name,
                          quantity: 1,
                          individualPrice: item.individualPrice,
                          basicGroupPrice: item.basicGroupPrice,
                          groupPrice: item.groupPrice,
                          isVeg: item.isVeg,
                          category: item.category,
                          image: item.image,
                        })
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E8E3DC] hover:border-[#1C1917] text-[#1C1917] text-xs font-semibold whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Solo ({formatINR(item.individualPrice)})
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
