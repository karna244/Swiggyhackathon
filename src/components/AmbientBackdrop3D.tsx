import { useEffect, useRef } from 'react';

const BG_PLATES = [
  {
    src: '/src/assets/images/food_biryani_1797685649826.jpg',
    alt: '',
    className:
      'top-[4%] -left-16 sm:-left-10 lg:-left-6 w-56 sm:w-72 lg:w-[26rem] h-48 sm:h-60 lg:h-80 opacity-30 sm:opacity-35 blur-[1.5px]',
    rotate: 'rotateX(12deg) rotateY(16deg) rotateZ(-10deg)',
    depth: 22,
    scrollRate: -0.06,
    floatClass: 'cb-float-a',
  },
  {
    src: '/src/assets/images/food_pizza_1797685651950.jpg',
    alt: '',
    className:
      'top-[14%] -right-20 sm:-right-12 lg:-right-8 w-56 sm:w-80 lg:w-[28rem] h-48 sm:h-64 lg:h-80 opacity-25 sm:opacity-32 blur-[2px]',
    rotate: 'rotateX(10deg) rotateY(-18deg) rotateZ(12deg)',
    depth: -28,
    scrollRate: -0.09,
    floatClass: 'cb-float-b',
  },
  {
    src: '/src/assets/images/food_dosa_1797685653101.jpg',
    alt: '',
    className:
      'top-[48%] -left-24 sm:-left-16 lg:-left-10 w-52 sm:w-72 lg:w-[24rem] h-44 sm:h-56 lg:h-72 opacity-22 sm:opacity-28 blur-[2.5px]',
    rotate: 'rotateX(-10deg) rotateY(14deg) rotateZ(8deg)',
    depth: 32,
    scrollRate: -0.11,
    floatClass: 'cb-float-c',
  },
  {
    src: '/src/assets/images/food_north_indian_1797685651671.jpg',
    alt: '',
    className:
      'top-[60%] -right-24 sm:-right-14 lg:-right-10 w-56 sm:w-80 lg:w-[26rem] h-44 sm:h-60 lg:h-72 opacity-22 sm:opacity-28 blur-[2px]',
    rotate: 'rotateX(-8deg) rotateY(-15deg) rotateZ(-9deg)',
    depth: -24,
    scrollRate: -0.08,
    floatClass: 'cb-float-a',
  },
  {
    src: '/src/assets/images/food_burger_rolls_1797685649223.jpg',
    alt: '',
    className:
      'bottom-[-4%] left-[24%] hidden sm:block sm:w-80 lg:w-[30rem] h-52 lg:h-64 opacity-20 blur-[3px]',
    rotate: 'rotateX(14deg) rotateY(-6deg) rotateZ(6deg)',
    depth: 18,
    scrollRate: -0.05,
    floatClass: 'cb-float-b',
  },
];

/**
 * GPU-composited 3D blended food photography background layer.
 * Uses radial feather masks, soft perspective tilt, warm color blending,
 * and subtle mouse + scroll parallax for genuine visual depth without hurting text legibility.
 */
export function AmbientBackdrop3D() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let rafId = 0;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;
    let scrollY = window.scrollY;

    const tick = () => {
      curX += (targetX - curX) * 0.07;
      curY += (targetY - curY) * 0.07;
      el.style.setProperty('--cb-mx', curX.toFixed(4));
      el.style.setProperty('--cb-my', curY.toFixed(4));
      el.style.setProperty('--cb-sy', `${Math.min(1800, scrollY).toFixed(1)}px`);
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      targetX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
      targetY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
    };

    const onScroll = () => {
      scrollY = window.scrollY;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none cb-perspective-stage"
      aria-hidden="true"
    >
      {/* Warm Editorial Base Canvas */}
      <div className="absolute inset-0 bg-[#FAF5EE]" />

      {/* Subtle Wide Blended Hero Feast Horizon Wash */}
      <div
        className="absolute inset-x-0 top-0 h-[62vh] opacity-[0.14] mix-blend-multiply cb-feast-wash"
        style={{
          backgroundImage: "url('/src/assets/images/hero_campus_feast_1797685648140.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center 25%',
        }}
      />

      {/* Ambient Warm Orange & Soft Sage Radial Glows */}
      <div className="cb-orb-primary absolute -top-28 -left-24 w-[28rem] sm:w-[40rem] lg:w-[54rem] h-[28rem] sm:h-[40rem] lg:h-[54rem] rounded-full bg-[radial-gradient(circle,rgba(252,128,25,0.22)_0%,rgba(255,190,128,0.1)_46%,transparent_72%)]" />
      <div className="cb-orb-secondary absolute top-[18%] -right-28 w-[24rem] sm:w-[36rem] lg:w-[48rem] h-[24rem] sm:h-[36rem] lg:h-[48rem] rounded-full bg-[radial-gradient(circle,rgba(251,146,60,0.18)_0%,rgba(254,215,170,0.09)_48%,transparent_74%)]" />
      <div className="cb-orb-primary absolute -bottom-32 left-[22%] w-[26rem] sm:w-[38rem] lg:w-[46rem] h-[26rem] sm:h-[38rem] lg:h-[46rem] rounded-full bg-[radial-gradient(circle,rgba(21,128,61,0.11)_0%,rgba(187,247,208,0.05)_48%,transparent_74%)]" />

      {/* 3D Floating Blended Food Photography Planes */}
      {BG_PLATES.map((plate, idx) => (
        <div
          key={idx}
          className={`absolute ${plate.className} will-change-transform`}
          style={{
            transform: `translate3d(calc(var(--cb-mx, 0) * ${plate.depth}px), calc(var(--cb-my, 0) * ${Math.round(plate.depth * 0.7)}px + var(--cb-sy, 0px) * ${plate.scrollRate}), 0) perspective(1100px) ${plate.rotate}`,
          }}
        >
          <div className={`w-full h-full ${plate.floatClass} rounded-[2.5rem] overflow-hidden shadow-[0_32px_64px_-24px_rgba(28,25,23,0.38)] cb-feather-mask`}>
            <img
              src={plate.src}
              alt={plate.alt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover saturate-[1.08] contrast-[1.02] mix-blend-multiply"
            />
          </div>
        </div>
      ))}

      {/* Delicate Hairline Architectural Grid */}
      <div className="cb-bg-pattern absolute inset-0" />

      {/* Center Readability Veil so foreground typography stays razor sharp */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_62%_70%_at_50%_46%,rgba(250,245,238,0.68)_0%,rgba(250,245,238,0.22)_60%,transparent_100%)]" />
    </div>
  );
}
