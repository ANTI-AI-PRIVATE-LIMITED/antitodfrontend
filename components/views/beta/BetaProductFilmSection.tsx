import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { EditorialHeading, RevealBlock, SectionEyebrow, SkeletonImage } from './RevealPrimitives';

interface BetaProductFilmSectionProps {
  onGetStarted: () => void;
}

interface WalkthroughStage {
  num: string;
  label: string;
  subtitle: string;
  seekTime: number;
  rangeEnd: number;
  poster: string;
  alt: string;
}

const WALKTHROUGH_DURATION_FALLBACK = 13.6;

const WALKTHROUGH_STAGES: WalkthroughStage[] = [
  {
    num: '01',
    label: 'Command Center',
    subtitle: 'Active honeypots, ingestion quota meter, export entitlements, and 24h security posture.',
    seekTime: 0.2,
    rangeEnd: 4.5,
    poster: '/media/beta/v2/hero-command-center.webp',
    alt: 'ANTITODE Command Center interface preview',
  },
  {
    num: '02',
    label: 'Honeypot Logs',
    subtitle: 'Incoming attack stream pairing severity scoring, source origins, and session detail context.',
    seekTime: 5.4,
    rangeEnd: 8.8,
    poster: '/media/beta/v2/honeypot-logs.webp',
    alt: 'ANTITODE Honeypot Logs stream preview',
  },
  {
    num: '03',
    label: 'IOC Manager',
    subtitle: 'Observed IP addresses, hashes, domains, and URLs enriched with source attribution.',
    seekTime: 9.2,
    rangeEnd: 11.0,
    poster: '/media/beta/v2/ioc-manager.webp',
    alt: 'ANTITODE IOC Manager preview',
  },
  {
    num: '04',
    label: 'CVE Catalog',
    subtitle: 'Searchable vulnerability repository ranked by CVSS score and CISA KEV active exploitation.',
    seekTime: 11.4,
    rangeEnd: WALKTHROUGH_DURATION_FALLBACK,
    poster: '/media/beta/v2/vulnerabilities.webp',
    alt: 'ANTITODE CVE Catalog preview',
  },
];

const preloadedStageCache = new Map<string, Promise<void>>();

function preloadStagePoster(src: string): Promise<void> {
  const cached = preloadedStageCache.get(src);
  if (cached) return cached;

  const p = new Promise<void>((resolve) => {
    const img = new Image();
    img.src = src;
    if (img.complete) {
      resolve();
      return;
    }
    const done = () => resolve();
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
    if (typeof img.decode === 'function') {
      img.decode().then(done).catch(() => undefined);
    }
  });

  preloadedStageCache.set(src, p);
  return p;
}

function getStageIndexForTime(time: number): number {
  for (let i = 0; i < WALKTHROUGH_STAGES.length; i++) {
    if (time < WALKTHROUGH_STAGES[i].rangeEnd) return i;
  }
  return WALKTHROUGH_STAGES.length - 1;
}

export const BetaProductFilmSection: React.FC<BetaProductFilmSectionProps> = ({ onGetStarted }) => {
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const transitionIdRef = useRef(0);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [userPaused, setUserPaused] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [isSeeking, setIsSeeking] = useState(false);

  const [activeStage, setActiveStage] = useState(0);
  const [duration, setDuration] = useState(WALKTHROUGH_DURATION_FALLBACK);
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Preload next stage poster proactively whenever activeStage changes.
  useEffect(() => {
    const nextIdx = (activeStage + 1) % WALKTHROUGH_STAGES.length;
    void preloadStagePoster(WALKTHROUGH_STAGES[nextIdx].poster);
  }, [activeStage]);

  // Autoplay when inside viewport (unless user paused/interacted) and auto-pause outside viewport.
  useEffect(() => {
    const container = sectionRef.current;
    const video = videoRef.current;
    if (!container || !video || reducedMotion || videoFailed) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !userPaused) {
          video
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => setIsPlaying(false));
        } else {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: 0.2 },
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [reducedMotion, userPaused, videoFailed]);

  // Smooth rAF progress sync while video is playing.
  useEffect(() => {
    const video = videoRef.current;
    if (!isPlaying || !video) return;

    let rafId = 0;
    const updateLoop = () => {
      const t = video.currentTime || 0;
      setCurrentTime(t);
      const computed = getStageIndexForTime(t);
      setActiveStage((prev) => (prev === computed ? prev : computed));
      rafId = window.requestAnimationFrame(updateLoop);
    };

    rafId = window.requestAnimationFrame(updateLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying]);

  const jumpToStage = useCallback(
    async (targetIdx: number) => {
      const token = ++transitionIdRef.current;
      const target = WALKTHROUGH_STAGES[targetIdx];
      const video = videoRef.current;

      setUserPaused(true);
      setIsPlaying(false);
      if (video && !video.paused) {
        video.pause();
      }

      setIsSeeking(true);
      await preloadStagePoster(target.poster);
      if (transitionIdRef.current !== token) return;

      setActiveStage(targetIdx);
      setCurrentTime(target.seekTime);

      if (video && !reducedMotion && !videoFailed) {
        try {
          video.currentTime = target.seekTime;
        } catch {
          setIsSeeking(false);
        }
        window.setTimeout(() => {
          if (transitionIdRef.current === token) setIsSeeking(false);
        }, 280);
      } else {
        setIsSeeking(false);
      }
    },
    [reducedMotion, videoFailed],
  );

  const handlePrev = () => {
    const prevIdx = (activeStage - 1 + WALKTHROUGH_STAGES.length) % WALKTHROUGH_STAGES.length;
    void jumpToStage(prevIdx);
  };

  const handleNext = () => {
    const nextIdx = (activeStage + 1) % WALKTHROUGH_STAGES.length;
    void jumpToStage(nextIdx);
  };

  const togglePlayback = () => {
    const video = videoRef.current;
    if (reducedMotion || videoFailed) return;

    if (!video) return;
    if (!video.paused) {
      video.pause();
      setUserPaused(true);
      setIsPlaying(false);
    } else {
      setUserPaused(false);
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    }
  };

  const showStaticPoster = reducedMotion || videoFailed;
  const currentStage = WALKTHROUGH_STAGES[activeStage] || WALKTHROUGH_STAGES[0];
  const progressPercent = duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <section
      ref={sectionRef}
      aria-label="ANTITODE product walkthrough"
      className="border-b border-white/10 bg-[#121110] py-10 text-white sm:py-12 lg:py-14"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        {/* Header + Controls */}
        <div className="flex flex-col justify-between gap-4 border-b border-white/15 pb-4 lg:flex-row lg:items-end">
          <div className="max-w-2xl">
            <SectionEyebrow index="03" label="Product Walkthrough · Real Recording" dark />
            <EditorialHeading className="mt-2.5 text-3xl font-light leading-[1.12] tracking-[-0.025em] text-white sm:text-4xl lg:text-[42px]">
              From raw honeypot packet to verified indicator.
            </EditorialHeading>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-white/60">
              Stage {currentStage.num} / 0{WALKTHROUGH_STAGES.length}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous demo stage"
                className="inline-flex h-9 w-9 items-center justify-center border border-white/20 bg-[#1A1917] text-white/85 transition-colors hover:border-white hover:bg-white hover:text-[#141413]"
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Next demo stage"
                className="inline-flex h-9 w-9 items-center justify-center border border-white/20 bg-[#1A1917] text-white/85 transition-colors hover:border-white hover:bg-white hover:text-[#141413]"
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={togglePlayback}
                disabled={showStaticPoster}
                aria-pressed={isPlaying}
                aria-label={isPlaying ? 'Pause walkthrough video' : 'Play walkthrough video'}
                className="inline-flex h-9 shrink-0 items-center gap-2 border border-white/25 bg-[#1A1917] px-4 font-mono text-[11px] uppercase tracking-[0.2em] text-white/90 transition-colors hover:border-white hover:bg-white hover:text-[#141413] disabled:opacity-50"
              >
                {isPlaying ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Play</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Larger Floating Video Stage + Minimal Inline Chapter Rail */}
        <RevealBlock className="mx-auto mt-5 w-full max-w-[900px] xl:max-w-[960px]">
          <div className="at-float-dark relative aspect-[1282/700] max-h-[56vh] w-full overflow-hidden rounded-xl bg-[#0F0E13] ring-1 ring-white/15">
            {/* Crossfaded Poster Layer (shown cleanly during seek/buffer or reduced motion) */}
            <div
              className={`absolute inset-0 transition-opacity duration-300 ease-out motion-reduce:transition-none ${
                showStaticPoster || !videoReady || isSeeking ? 'z-20 opacity-100' : 'z-0 opacity-0 pointer-events-none'
              }`}
            >
              <SkeletonImage
                src={currentStage.poster}
                alt={currentStage.alt}
                eager
                className="object-contain object-center"
              />
            </div>

            {!showStaticPoster && (
              <video
                ref={videoRef}
                poster={WALKTHROUGH_STAGES[0].poster}
                muted
                loop
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d) && d > 0) setDuration(d);
                }}
                onLoadedData={() => setVideoReady(true)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                onSeeked={() => setIsSeeking(false)}
                onError={() => setVideoFailed(true)}
                aria-label="Recording inside ANTITODE Command Center, Honeypot Logs, IOC Manager, and CVE Database"
                className={`relative z-10 h-full w-full object-contain object-center transition-opacity duration-300 ease-out motion-reduce:transition-none ${
                  isSeeking ? 'opacity-25' : 'opacity-100'
                }`}
              >
                <source src="/media/beta/v2/walkthrough-v2.webm" type="video/webm" />
              </video>
            )}
          </div>

          {/* Real-Time Video Progress Bar */}
          <div
            role="progressbar"
            aria-label="Walkthrough video progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progressPercent)}
            className="mt-3.5 h-[2px] w-full overflow-hidden bg-white/15"
          >
            <div
              className="h-full bg-[#D62828] transition-[width] duration-100 ease-linear motion-reduce:transition-none"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Slim Inline Clickable Chapter Links (replaces heavy card strip) */}
          <div
            role="tablist"
            aria-label="ANTITODE walkthrough stages"
            className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap sm:items-center sm:justify-between"
          >
            {WALKTHROUGH_STAGES.map((stage, idx) => {
              const isActive = idx === activeStage;
              return (
                <button
                  key={stage.num}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => void jumpToStage(idx)}
                  className={`flex items-center gap-2 border-b pb-1.5 text-left font-mono text-[11px] uppercase tracking-[0.14em] transition-colors ${
                    isActive
                      ? 'border-[#D62828] text-white'
                      : 'border-transparent text-white/50 hover:text-white/85'
                  }`}
                >
                  <span className={isActive ? 'text-[#E5484D]' : 'text-white/40'}>{stage.num}</span>
                  <span className="truncate">{stage.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Stage Summary + Primary CTA */}
          <div className="mt-3 flex flex-col justify-between gap-3 border-t border-white/12 pt-3.5 sm:flex-row sm:items-center">
            <p className="font-mono text-[11px] leading-relaxed text-white/65">
              {currentStage.subtitle}
            </p>

            <button
              type="button"
              onClick={onGetStarted}
              className="group inline-flex shrink-0 items-center gap-2 self-start whitespace-nowrap bg-white px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#141413] transition-colors duration-200 hover:bg-[#D62828] hover:text-white sm:self-auto"
            >
              <span>Create your free account</span>
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </button>
          </div>
        </RevealBlock>
      </div>
    </section>
  );
};
