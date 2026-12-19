import { useEffect, useState } from 'react';
import { Flame, Pizza, UtensilsCrossed, Sparkles, Star, ShoppingBag, Ticket } from 'lucide-react';
import type { User } from '../types';
import { BrandLogo } from './BrandLogo';

interface LoginBurstOverlayProps {
  user: User;
  hostelName?: string;
  onComplete: () => void;
}

const BURST_PARTICLES = [
  { angle: -15, dist: 210, delay: 40, color: '#FC8019', kind: 'ribbon', size: 18, rot: 45 },
  { angle: 12, dist: 250, delay: 70, color: '#FBBF24', kind: 'icon-pizza', size: 22, rot: -20 },
  { angle: 34, dist: 205, delay: 20, color: '#FFFFFF', kind: 'ribbon', size: 15, rot: 80 },
  { angle: 56, dist: 265, delay: 80, color: '#FC8019', kind: 'icon-star', size: 20, rot: 35 },
  { angle: 78, dist: 220, delay: 30, color: '#FDE047', kind: 'dot', size: 11, rot: 0 },
  { angle: 102, dist: 245, delay: 60, color: '#15803D', kind: 'icon-ticket', size: 21, rot: -35 },
  { angle: 124, dist: 200, delay: 45, color: '#FFB020', kind: 'ribbon', size: 17, rot: 120 },
  { angle: 146, dist: 270, delay: 75, color: '#FC8019', kind: 'icon-flame', size: 22, rot: 18 },
  { angle: 168, dist: 215, delay: 25, color: '#FFFFFF', kind: 'dot', size: 10, rot: 0 },
  { angle: 192, dist: 255, delay: 55, color: '#FBBF24', kind: 'icon-food', size: 22, rot: -45 },
  { angle: 214, dist: 210, delay: 35, color: '#FC8019', kind: 'ribbon', size: 18, rot: 65 },
  { angle: 236, dist: 260, delay: 85, color: '#FDE047', kind: 'icon-bag', size: 21, rot: 28 },
  { angle: 258, dist: 215, delay: 20, color: '#FFFFFF', kind: 'ribbon', size: 14, rot: -60 },
  { angle: 282, dist: 248, delay: 65, color: '#FC8019', kind: 'icon-sparkle', size: 22, rot: 15 },
  { angle: 304, dist: 208, delay: 40, color: '#FBBF24', kind: 'dot', size: 12, rot: 0 },
  { angle: 326, dist: 265, delay: 70, color: '#4ADE80', kind: 'icon-star', size: 19, rot: -25 },
  { angle: 344, dist: 195, delay: 50, color: '#FFEDD5', kind: 'ribbon', size: 16, rot: 105 },
  { angle: 22, dist: 310, delay: 110, color: '#FDE047', kind: 'dot', size: 9, rot: 0 },
  { angle: 112, dist: 320, delay: 100, color: '#FC8019', kind: 'ribbon', size: 14, rot: -40 },
  { angle: 204, dist: 305, delay: 115, color: '#FFFFFF', kind: 'dot', size: 8, rot: 0 },
  { angle: 294, dist: 318, delay: 95, color: '#FBBF24', kind: 'ribbon', size: 16, rot: 72 },
  { angle: 66, dist: 295, delay: 120, color: '#FFFFFF', kind: 'icon-pizza', size: 18, rot: 52 },
  { angle: 248, dist: 300, delay: 105, color: '#FDE047', kind: 'icon-flame', size: 18, rot: -15 },
  { angle: 158, dist: 320, delay: 130, color: '#4ADE80', kind: 'dot', size: 10, rot: 0 },
];

function ParticleGlyph({ kind, color, size }: { kind: string; color: string; size: number }) {
  if (kind === 'icon-pizza') return <Pizza style={{ width: size, height: size, color }} />;
  if (kind === 'icon-flame') return <Flame style={{ width: size, height: size, color }} />;
  if (kind === 'icon-food') return <UtensilsCrossed style={{ width: size, height: size, color }} />;
  if (kind === 'icon-sparkle') return <Sparkles style={{ width: size, height: size, color }} />;
  if (kind === 'icon-star') return <Star style={{ width: size, height: size, color, fill: color }} />;
  if (kind === 'icon-bag') return <ShoppingBag style={{ width: size, height: size, color }} />;
  if (kind === 'icon-ticket') return <Ticket style={{ width: size, height: size, color }} />;
  if (kind === 'dot') {
    return (
      <span
        className="block rounded-full"
        style={{ width: size, height: size, backgroundColor: color, boxShadow: `0 0 12px ${color}` }}
      />
    );
  }
  return (
    <span
      className="block rounded-[3px]"
      style={{
        width: size,
        height: Math.max(5, Math.round(size * 0.36)),
        backgroundColor: color,
        boxShadow: `0 0 10px ${color}80`,
      }}
    />
  );
}

/**
 * Full-screen CampusBite-themed golden feast shockwave played on successful sign-in / register.
 * Mirrors the explosive golden burst from the CampusBite promo film ("GROUP DEAL UNLOCKED!").
 */
export function LoginBurstOverlay({ user, hostelName, onComplete }: LoginBurstOverlayProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const exitDelay = prefersReduced ? 650 : 1550;
    const doneDelay = prefersReduced ? 850 : 1950;

    const exitTimer = window.setTimeout(() => setExiting(true), exitDelay);
    const doneTimer = window.setTimeout(onComplete, doneDelay);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  const firstName = user.name.split(' ')[0] || 'Friend';
  const roleCopy =
    user.role === 'admin'
      ? {
          kicker: 'Swiggy Executive Command Unlocked',
          headline: `Welcome back, ${firstName}!`,
          sub: 'Unit economics, hostel margins, and live batching synced.',
        }
      : user.role === 'restaurant'
        ? {
            kicker: 'Kitchen Batch Console Live',
            headline: `Order up, ${firstName}!`,
            sub: 'Consolidated hostel pools are ready for prep confirmation.',
          }
        : {
            kicker: 'Group Deal Mode Unlocked',
            headline: `Feast time, ${firstName}!`,
            sub: hostelName
              ? `Ready to pool tonight’s dinner at ${hostelName}.`
              : 'Eat more, spend less — your squad deals are unlocked.',
          };

  return (
    <div
      role="status"
      aria-live="polite"
      onClick={() => {
        setExiting(true);
        window.setTimeout(onComplete, 220);
      }}
      className={`fixed inset-0 z-[100] flex items-center justify-center overflow-hidden cursor-pointer ${
        exiting ? 'cb-login-exit' : 'cb-login-enter'
      }`}
    >
      {/* Deep warm saffron-to-espresso radial cinema backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,#FC8019_0%,#C2410C_34%,#2A140A_74%,#120B07_100%)]" />

      {/* Spinning golden sunburst rays inspired by the ad's deal-unlock climax */}
      <div
        aria-hidden="true"
        className="absolute w-[150vmax] h-[150vmax] cb-sunburst-spin opacity-35 pointer-events-none"
        style={{
          background:
            'repeating-conic-gradient(from 0deg, rgba(254,240,138,0.42) 0deg 8deg, transparent 8deg 24deg)',
          maskImage: 'radial-gradient(circle, #000 0%, rgba(0,0,0,0.45) 38%, transparent 66%)',
          WebkitMaskImage: 'radial-gradient(circle, #000 0%, rgba(0,0,0,0.45) 38%, transparent 66%)',
        }}
      />

      {/* Triple expanding shockwave rings */}
      <div aria-hidden="true" className="absolute w-36 h-36 rounded-full border-4 border-[#FDE047] cb-shockwave-1" />
      <div aria-hidden="true" className="absolute w-36 h-36 rounded-full border-2 border-[#FFEDD5] cb-shockwave-2" />
      <div aria-hidden="true" className="absolute w-36 h-36 rounded-full border-2 border-[#FC8019] cb-shockwave-3" />

      {/* Radial food & golden confetti explosion */}
      <div aria-hidden="true" className="relative flex items-center justify-center pointer-events-none">
        {BURST_PARTICLES.map((p, i) => {
          const rad = (p.angle * Math.PI) / 180;
          const tx = Math.cos(rad) * p.dist;
          const ty = Math.sin(rad) * p.dist;
          return (
            <span
              key={i}
              className="absolute cb-burst-particle"
              style={
                {
                  '--cb-tx': `${tx.toFixed(1)}px`,
                  '--cb-ty': `${ty.toFixed(1)}px`,
                  '--cb-rot': `${p.rot}deg`,
                  animationDelay: `${p.delay}ms`,
                } as React.CSSProperties
              }
            >
              <ParticleGlyph kind={p.kind} color={p.color} size={p.size} />
            </span>
          );
        })}

        {/* Central elastic Brand Emblem + Welcome Message */}
        <div className="relative z-10 flex flex-col items-center text-center px-6 py-8 max-w-md cb-login-card-pop">
          <div className="px-6 py-3.5 rounded-2xl bg-white shadow-[0_24px_60px_-10px_rgba(0,0,0,0.55),0_0_0_4px_rgba(253,224,71,0.55)] cb-logo-stamp">
            <BrandLogo size="lg" />
          </div>

          <p className="mt-6 text-xs font-bold tracking-[0.14em] uppercase text-[#FEF08A] drop-shadow cb-text-rise-1">
            {roleCopy.kicker}
          </p>

          <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.4)] cb-text-rise-2">
            {roleCopy.headline}
          </h2>

          <p className="mt-2 text-sm sm:text-base text-white/90 leading-relaxed max-w-sm cb-text-rise-3">
            {roleCopy.sub}
          </p>

          <p className="mt-5 text-[11px] font-medium text-white/60">
            Click anywhere to continue immediately
          </p>
        </div>
      </div>
    </div>
  );
}
