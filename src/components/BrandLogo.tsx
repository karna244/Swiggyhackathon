interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showSwiggy?: boolean;
  className?: string;
}

/**
 * Custom geometric logo mark for Swiggy CampusBite:
 * Combines a warm location-pin emblem, a food cloche silhouette, and a collective-arc roof
 * representing hostel students ordering together.
 */
export function BrandLogo({ size = 'md', showSwiggy = true, className = '' }: BrandLogoProps) {
  const box =
    size === 'sm' ? 'w-7 h-7 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-xl' : 'w-9 h-9 rounded-xl';
  const icon = size === 'sm' ? 18 : size === 'lg' ? 28 : 22;
  const textClass =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg sm:text-xl';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <span
        className={`${box} bg-gradient-to-br from-[#FF9436] via-[#FC8019] to-[#E05E00] shadow-[0_6px_16px_-6px_rgba(252,128,25,0.65)] flex items-center justify-center shrink-0`}
        aria-hidden="true"
      >
        <svg
          width={icon}
          height={icon}
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Collective hostel arch */}
          <path
            d="M7.5 19.5C7.5 14.8056 11.3056 11 16 11C20.6944 11 24.5 14.8056 24.5 19.5"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Top cloche handle / bite spark */}
          <circle cx="16" cy="7.5" r="2.1" fill="#FFFFFF" />
          {/* Serving tray baseline */}
          <path
            d="M5.5 21.5H26.5"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          {/* Subtle campus pin tail / unity dot row */}
          <circle cx="11.5" cy="25.5" r="1.4" fill="rgba(255,255,255,0.9)" />
          <circle cx="16" cy="25.5" r="1.7" fill="#FFFFFF" />
          <circle cx="20.5" cy="25.5" r="1.4" fill="rgba(255,255,255,0.9)" />
        </svg>
      </span>
      <span className={`${textClass} font-extrabold tracking-tight leading-none text-[#1C1917]`}>
        {showSwiggy && <span className="text-[#FC8019] mr-1">Swiggy</span>}
        <span>CampusBite</span>
      </span>
    </span>
  );
}
