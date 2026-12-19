import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface CountdownTimerProps {
  closesAt: string;
  stopped?: boolean;
  className?: string;
}

export function CountdownTimer({ closesAt, stopped = false, className = '' }: CountdownTimerProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (stopped) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [stopped]);

  if (stopped) {
    return <span className={`font-mono tabular-nums text-xs text-[#665F57] ${className}`}>Closed</span>;
  }

  const remaining = Math.max(0, Math.floor((new Date(closesAt).getTime() - now) / 1000));
  if (remaining === 0) {
    return (
      <span className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs text-[#B45309] ${className}`}>
        <Clock className="w-3.5 h-3.5" />
        Closing now
      </span>
    );
  }

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const urgent = mins < 5;

  return (
    <span
      className={`inline-flex items-center gap-1 font-mono tabular-nums text-xs font-medium ${
        urgent ? 'text-[#B91C1C]' : 'text-[#665F57]'
      } ${className}`}
    >
      <Clock className="w-3.5 h-3.5" />
      {mins}m {String(secs).padStart(2, '0')}s left
    </span>
  );
}
