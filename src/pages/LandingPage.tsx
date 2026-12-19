import { ArrowRight, Users, Store, BarChart3, ShieldCheck } from 'lucide-react';
import type { GroupOrder } from '../types';
import { FoodImage } from '../components/FoodImage';
import { GroupOrderCard } from '../components/GroupOrderCard';
import { PromoVideoPlayer } from '../components/PromoVideoPlayer';
import type { RoutePath } from '../components/Header';

const HERO_IMG = '/src/assets/images/hero_campus_feast_1797685648140.jpg';

interface LandingPageProps {
  groups: GroupOrder[];
  navigate: (r: RoutePath, param?: string) => void;
  onQuickDemoLogin: (role: 'student' | 'restaurant' | 'admin') => void;
}

export function LandingPage({ groups, navigate, onQuickDemoLogin }: LandingPageProps) {
  const previewGroups = groups.slice(0, 3);

  return (
    <div>
      {/* Hero Section */}
      <section className="cb-hero-backdrop border-b border-[#E8E3DC]/60">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-14 lg:pb-20">
        <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#FC8019] mb-3 tracking-wide">
              Campus-Exclusive Collective Ordering · Prototype Demo
            </p>
            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#1C1917] leading-[1.08]">
              Better food. Better prices. Together.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#665F57] leading-relaxed max-w-xl">
              Hostel students pool individual restaurant orders into one batch delivery. Reach the
              minimum group size to unlock exclusive campus pricing and share delivery expenses —
              without unlimited, loss-making discounts.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button
                onClick={() => onQuickDemoLogin('student')}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-white text-sm font-semibold transition-colors whitespace-nowrap"
              >
                Try Student Demo
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => onQuickDemoLogin('admin')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border border-[#E8E3DC] hover:border-[#D6CFC5] text-[#1C1917] text-sm font-semibold transition-colors whitespace-nowrap"
              >
                View Swiggy Economics
              </button>
              <button
                onClick={() => navigate('auth')}
                className="px-4 py-3 text-sm font-semibold text-[#665F57] hover:text-[#1C1917] whitespace-nowrap"
              >
                Sign in / Register
              </button>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E8E3DC] grid grid-cols-3 gap-4 max-w-lg">
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">₹109</p>
                <p className="text-xs text-[#665F57] mt-0.5">Group biryani vs ₹149 solo</p>
              </div>
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D]">₹9</p>
                <p className="text-xs text-[#665F57] mt-0.5">Shared hostel delivery fee</p>
              </div>
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-[#1C1917]">5+</p>
                <p className="text-xs text-[#665F57] mt-0.5">Students to unlock full tier</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-2xl overflow-hidden border border-[#E8E3DC] bg-[#F3EFEA] shadow-[0_18px_45px_-22px_rgba(28,25,23,0.35)]">
              <FoodImage
                src={HERO_IMG}
                alt="College hostel students sharing a freshly delivered CampusBite feast of biryani, dosa, pizza, and kathi rolls"
                className="w-full h-full object-cover"
                fallbackLabel="CampusBite Hostel Dinner Feast"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs text-white/80">Tonight at BTI Bengaluru · Block A (Simulated)</p>
                  <p className="text-lg font-bold">Paradise Biryani · Biryani Night</p>
                </div>
                <span className="font-mono text-xs bg-white text-[#1C1917] px-3 py-1.5 rounded-lg font-semibold tabular-nums">
                  4/5 joined · ₹109 target
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      </section>

      {/* Promotional Video Showcase */}
      <section className="bg-white/75 backdrop-blur-md border-b border-[#E8E3DC]/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-center">
            <div className="lg:col-span-5 flex justify-center">
              <PromoVideoPlayer />
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#FC8019] mb-2">
                  Promotional Film · Audio On by Default
                </p>
                <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#1C1917] leading-[1.12]">
                  Eat More, Spend Less. Watch the hostel squad feast together.
                </h2>
                <p className="mt-4 text-base text-[#665F57] leading-relaxed max-w-xl">
                  Skip bland mess trays without burning your monthly allowance. Pool orders with
                  friends in your hostel block to cut delivery charges and open group-only restaurant
                  prices automatically.
                </p>
              </div>

              <div className="divide-y divide-[#E8E3DC] border-y border-[#E8E3DC] max-w-xl">
                <div className="py-4 flex items-baseline gap-4">
                  <span className="font-mono text-xs font-bold text-[#FC8019] tabular-nums shrink-0">
                    01.
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#1C1917]">Bring your hostel friends</h3>
                    <p className="text-xs text-[#665F57] mt-0.5 leading-relaxed">
                      Share a 6-character code on your floor chat before the pool timer closes.
                    </p>
                  </div>
                </div>
                <div className="py-4 flex items-baseline gap-4">
                  <span className="font-mono text-xs font-bold text-[#FC8019] tabular-nums shrink-0">
                    02.
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#1C1917]">Hit 5 students to open deals</h3>
                    <p className="text-xs text-[#665F57] mt-0.5 leading-relaxed">
                      Group pricing stays locked for solo orders and turns on once the block hits its threshold.
                    </p>
                  </div>
                </div>
                <div className="py-4 flex items-baseline gap-4">
                  <span className="font-mono text-xs font-bold text-[#FC8019] tabular-nums shrink-0">
                    03.
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#1C1917]">Pay only for your plate</h3>
                    <p className="text-xs text-[#665F57] mt-0.5 leading-relaxed">
                      Every student checks out individually and collects at the hostel pickup point with their own OTP.
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  onClick={() => navigate('groups')}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FC8019] hover:bg-[#E56E0C] text-white text-sm font-semibold transition-colors whitespace-nowrap"
                >
                  Join an Active Group
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => onQuickDemoLogin('student')}
                  className="px-4 py-3 text-sm font-semibold text-[#1C1917] hover:text-[#FC8019] transition-colors whitespace-nowrap"
                >
                  Sign In to Start Ordering
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Preview of Active Group Orders */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold text-[#1C1917]">Active Hostel Group Orders</h2>
            <p className="text-sm text-[#665F57] mt-1">
              Click any live room to inspect tiered pricing, real-time countdown, and separate checkout.
            </p>
          </div>
          <button
            onClick={() => navigate('groups')}
            className="text-sm font-semibold text-[#FC8019] hover:text-[#E56E0C] inline-flex items-center gap-1"
          >
            Browse all groups
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {previewGroups.map((g) => (
            <GroupOrderCard
              key={g.id}
              group={g}
              onSelect={(id) => navigate('group-detail', id)}
            />
          ))}
        </div>
      </section>

      {/* Three-Sided Marketplace Value */}
      <section className="bg-white border-y border-[#E8E3DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-bold text-[#1C1917]">
              Make food affordable through collective demand, not unlimited discounts.
            </h2>
            <p className="text-sm text-[#665F57] mt-2 leading-relaxed">
              Every CampusBite order enforces minimum group thresholds and margin guardrails before
              unlocking campus pricing. Individual orders never receive group discounts.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-[#FAF9F7] border border-[#E8E3DC] flex flex-col">
              <Users className="w-6 h-6 text-[#FC8019] mb-4" strokeWidth={1.75} />
              <h3 className="text-lg font-bold text-[#1C1917]">For Hostel Students</h3>
              <p className="text-sm text-[#665F57] mt-2 leading-relaxed flex-1">
                Join your hostel block order with a 6-character code. Pay only for your own items
                via UPI, Card, or Cash where enabled, and pick up with your individual OTP.
              </p>
              <button
                onClick={() => onQuickDemoLogin('student')}
                className="mt-5 text-sm font-semibold text-[#1C1917] hover:text-[#FC8019] inline-flex items-center gap-1"
              >
                Open Student App
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 rounded-2xl bg-[#FAF9F7] border border-[#E8E3DC] flex flex-col">
              <Store className="w-6 h-6 text-[#FC8019] mb-4" strokeWidth={1.75} />
              <h3 className="text-lg font-bold text-[#1C1917]">For Restaurant Partners</h3>
              <p className="text-sm text-[#665F57] mt-2 leading-relaxed flex-1">
                Receive predictable consolidated prep batches of 8–15 meals at once. Configure
                profitable group pricing tiers with real-time margin validation.
              </p>
              <button
                onClick={() => onQuickDemoLogin('restaurant')}
                className="mt-5 text-sm font-semibold text-[#1C1917] hover:text-[#FC8019] inline-flex items-center gap-1"
              >
                Open Partner Portal
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 rounded-2xl bg-[#FAF9F7] border border-[#E8E3DC] flex flex-col">
              <BarChart3 className="w-6 h-6 text-[#FC8019] mb-4" strokeWidth={1.75} />
              <h3 className="text-lg font-bold text-[#1C1917]">For Swiggy Executives</h3>
              <p className="text-sm text-[#665F57] mt-2 leading-relaxed flex-1">
                Convert price-sensitive hostel demand into positive contribution margin orders by
                consolidating rider trips per drop point.
              </p>
              <button
                onClick={() => onQuickDemoLogin('admin')}
                className="mt-5 text-sm font-semibold text-[#1C1917] hover:text-[#FC8019] inline-flex items-center gap-1"
              >
                Open Admin Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#E8E3DC] flex items-start gap-3 text-xs text-[#665F57]">
            <ShieldCheck className="w-4 h-4 text-[#665F57] shrink-0 mt-0.5" />
            <p>
              Prototype notice: All restaurant names, campus profiles, payments, delivery cost
              savings, and analytics metrics are simulated demo data for hackathon demonstration.
              No live Swiggy integration or real payment processing is performed.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
