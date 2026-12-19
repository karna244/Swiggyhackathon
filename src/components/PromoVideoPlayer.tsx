import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const PROMO_VIDEO_SRC = '/assets/aistudio/CampusBite_food_ordering_ad_anim__2feb76f4_73fe5f54.mp4';

interface PromoVideoPlayerProps {
  className?: string;
}

/**
 * Vertical 9:16 CampusBite promotional video player.
 * Plays continuously in an infinite loop with no pause/play controls.
 * Attempts autoplay with audio enabled by default and exposes strictly
 * a Mute/Unmute toggle (no volume slider or +/- buttons).
 */
export function PromoVideoPlayer({ className = '' }: PromoVideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [needsSoundTap, setNeedsSoundTap] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    let cancelled = false;

    const startLoopingPlayback = async () => {
      video.volume = 1;
      video.muted = false;
      video.loop = true;
      setIsMuted(false);

      try {
        await video.play();
        if (!cancelled) setNeedsSoundTap(false);
      } catch {
        // Browser blocked unmuted autoplay before a user gesture.
        // Fall back smoothly to muted looping autoplay with an instant Unmute button.
        video.muted = true;
        if (!cancelled) {
          setIsMuted(true);
          setNeedsSoundTap(true);
        }
        try {
          await video.play();
        } catch {
          // Wait for first user gesture to begin looping playback
        }
      }
    };

    startLoopingPlayback();

    const resumeOnGesture = () => {
      if (!video) return;
      if (video.paused) {
        video.play().catch(() => {});
      }
    };

    const resumeOnVisibility = () => {
      if (document.visibilityState === 'visible' && video.paused) {
        video.play().catch(() => {});
      }
    };

    document.addEventListener('pointerdown', resumeOnGesture, { passive: true });
    document.addEventListener('visibilitychange', resumeOnVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('pointerdown', resumeOnGesture);
      document.removeEventListener('visibilitychange', resumeOnVisibility);
    };
  }, []);

  const toggleMute = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;

    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted) {
      setNeedsSoundTap(false);
    }
    if (video.paused) {
      video.play().catch(() => {});
    }
  };

  const handleSurfaceClick = () => {
    const video = videoRef.current;
    if (!video) return;

    if (video.muted) {
      video.muted = false;
      setIsMuted(false);
      setNeedsSoundTap(false);
    }
    if (video.paused) {
      video.play().catch(() => {});
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    setProgress((video.currentTime / video.duration) * 100);
  };

  return (
    <div
      className={`relative mx-auto w-full max-w-[340px] sm:max-w-[360px] aspect-[9/16] rounded-[28px] overflow-hidden bg-[#1C1917] border border-[#E8E3DC]/80 shadow-[0_28px_65px_-20px_rgba(28,25,23,0.5)] select-none ${className}`}
    >
      <video
        ref={videoRef}
        src={PROMO_VIDEO_SRC}
        autoPlay
        playsInline
        loop
        preload="auto"
        muted={isMuted}
        onClick={handleSurfaceClick}
        onEnded={(e) => {
          const v = e.currentTarget;
          v.currentTime = 0;
          v.play().catch(() => {});
        }}
        onPause={(e) => {
          const v = e.currentTarget;
          if (!document.hidden) {
            v.play().catch(() => {});
          }
        }}
        onVolumeChange={() => {
          if (videoRef.current) setIsMuted(videoRef.current.muted);
        }}
        onTimeUpdate={handleTimeUpdate}
        className={`w-full h-full object-cover ${isMuted ? 'cursor-pointer' : 'cursor-default'}`}
        aria-label="CampusBite promotional animated video playing in a continuous loop"
      />

      {/* Top subtle scrim for crisp audio toggle legibility */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 via-black/20 to-transparent" />

      {/* Mute / Unmute toggle ONLY (no play/pause, no volume slider or +/- buttons) */}
      <div className="absolute top-3.5 right-3.5 left-3.5 flex items-center justify-between gap-2 z-10 pointer-events-none">
        <span className="text-[11px] font-semibold tracking-wide text-white/95 drop-shadow">
          Official CampusBite Film
        </span>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute video' : 'Mute video'}
          title={isMuted ? 'Unmute video' : 'Mute video'}
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FC8019] ${
            isMuted
              ? 'bg-[#FC8019] hover:bg-[#E56E0C] text-white shadow-lg'
              : 'bg-black/55 hover:bg-black/75 text-white backdrop-blur-md border border-white/20'
          }`}
        >
          {isMuted ? (
            <>
              <VolumeX className="w-4 h-4" />
              <span>Unmute</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4" />
              <span>Mute</span>
            </>
          )}
        </button>
      </div>

      {/* Bottom scrim + sound prompt if browser muted autoplay + non-interactive progress bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />
      <div className="absolute inset-x-4 bottom-4 z-10 space-y-2.5">
        {needsSoundTap && isMuted && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={toggleMute}
              className="text-[11px] font-semibold text-white/95 underline underline-offset-2 hover:text-[#FFD1A6] transition-colors"
            >
              Tap to hear audio
            </button>
          </div>
        )}

        {/* Thin non-interactive visual timeline progress bar */}
        <div className="w-full h-1 rounded-full bg-white/25 overflow-hidden" aria-hidden="true">
          <div
            className="h-full bg-[#FC8019] transition-[width] duration-100 ease-linear"
            style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
          />
        </div>
      </div>
    </div>
  );
}
