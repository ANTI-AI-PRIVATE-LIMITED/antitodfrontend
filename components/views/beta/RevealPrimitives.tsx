import React, { useCallback, useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

interface SkeletonImageProps {
  src: string;
  alt: string;
  className?: string;
  eager?: boolean;
  imgRef?: React.RefObject<HTMLImageElement | null>;
  onLoaded?: () => void;
}

/**
 * Reusable image surface with native lazy loading + subtle dark architectural
 * skeleton loading placeholder until the image completes decoding.
 */
export const SkeletonImage: React.FC<SkeletonImageProps> = ({
  src,
  alt,
  className = '',
  eager = false,
  imgRef,
  onLoaded,
}) => {
  const internalRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);

  const assignRef = useCallback(
    (node: HTMLImageElement | null) => {
      internalRef.current = node;
      if (imgRef) {
        (imgRef as React.MutableRefObject<HTMLImageElement | null>).current = node;
      }
      if (node && node.complete && node.naturalWidth > 0) {
        setLoaded(true);
      }
    },
    [imgRef],
  );

  useEffect(() => {
    const node = internalRef.current;
    if (node && node.complete && node.naturalWidth > 0) {
      setLoaded(true);
    } else {
      setLoaded(false);
    }
  }, [src]);

  const handleComplete = () => {
    setLoaded(true);
    onLoaded?.();
  };

  return (
    <div className="relative h-full w-full bg-[#0F0E13]">
      {/* Architectural dark UI skeleton shimmer (fades away once image loads) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 flex flex-col justify-between p-4 transition-opacity duration-300 sm:p-5 ${
          loaded ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="at-skeleton-surface h-3.5 w-32 rounded-sm" />
          <div className="flex gap-2">
            <div className="at-skeleton-surface h-3.5 w-16 rounded-sm" />
            <div className="at-skeleton-surface h-3.5 w-20 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 py-3">
          <div className="at-skeleton-surface h-12 rounded-sm" />
          <div className="at-skeleton-surface h-12 rounded-sm" />
          <div className="at-skeleton-surface h-12 rounded-sm" />
        </div>
        <div className="at-skeleton-surface min-h-0 flex-1 rounded-sm" />
      </div>

      <img
        ref={assignRef}
        src={src}
        alt={alt}
        loading={eager ? 'eager' : 'lazy'}
        decoding={eager ? 'sync' : 'async'}
        onLoad={handleComplete}
        onError={handleComplete}
        className={`relative z-10 h-full w-full transition-opacity duration-300 motion-reduce:transition-none ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${className}`}
      />
    </div>
  );
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface EditorialHeadingProps {
  children: React.ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  delay?: number;
  immediate?: boolean;
}

/**
 * GSAP masked heading reveal modeled after Reveal.tsx's SplitHeading.
 * Adds clean baseline breathing room (pb-[0.18em]) and clears clipPath after animation
 * so font descenders (g, y, p, q) are never sliced at any viewport size.
 */
export const EditorialHeading: React.FC<EditorialHeadingProps> = ({
  children,
  as: Tag = 'h2',
  className = '',
  delay = 0,
  immediate = false,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { y: 26, opacity: 0, clipPath: 'inset(0 0 100% 0)' },
        {
          y: 0,
          opacity: 1,
          clipPath: 'inset(0 0 0% 0)',
          duration: 0.95,
          delay,
          ease: 'power3.out',
          clearProps: 'clipPath,transform',
          ...(immediate
            ? {}
            : {
                scrollTrigger: {
                  trigger: el,
                  start: 'top 90%',
                  once: true,
                },
              }),
        },
      );
    }, wrapRef);

    return () => ctx.revert();
  }, [delay, immediate]);

  return (
    <div className="overflow-hidden pb-[0.18em] -mb-[0.18em]">
      <div ref={wrapRef} className="pb-[0.06em]">
        <Tag className={className}>{children}</Tag>
      </div>
    </div>
  );
};

interface RevealBlockProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
}

export const RevealBlock: React.FC<RevealBlockProps> = ({
  children,
  className = '',
  delay = 0,
  immediate = false,
}) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.8,
          delay,
          ease: 'power3.out',
          clearProps: 'transform',
          ...(immediate
            ? {}
            : {
                scrollTrigger: {
                  trigger: el,
                  start: 'top 90%',
                  once: true,
                },
              }),
        },
      );
    }, ref);

    return () => ctx.revert();
  }, [delay, immediate]);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
};

interface HairlineDividerProps {
  className?: string;
  dark?: boolean;
}

export const HairlineDivider: React.FC<HairlineDividerProps> = ({ className = '', dark = false }) => {
  const lineRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = lineRef.current;
    if (!el || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        el,
        { scaleX: 0, transformOrigin: 'left center' },
        {
          scaleX: 1,
          duration: 0.9,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 92%',
            once: true,
          },
        },
      );
    }, lineRef);

    return () => ctx.revert();
  }, []);

  return (
    <div className={`w-full overflow-hidden ${className}`}>
      <div ref={lineRef} className={`h-px w-full ${dark ? 'bg-white/15' : 'bg-[#E2DFD7]'}`} />
    </div>
  );
};

interface SectionEyebrowProps {
  index?: string;
  label: string;
  dark?: boolean;
}

export const SectionEyebrow: React.FC<SectionEyebrowProps> = ({ index, label, dark = false }) => (
  <div className="flex items-center gap-3">
    <span className="h-[1px] w-8 bg-[#D62828]" aria-hidden="true" />
    <span
      className={`font-mono text-[11px] font-medium uppercase tracking-[0.26em] ${
        dark ? 'text-[#E5484D]' : 'text-[#B91C1C]'
      }`}
    >
      {index ? `${index} · ` : ''}
      {label}
    </span>
  </div>
);

interface StudioFrameProps {
  src: string;
  alt: string;
  leftCaption: string;
  rightCaption?: string;
  aspectClass?: string;
  frameSurface?: 'stone' | 'white' | 'dark';
  priority?: boolean;
  parallax?: boolean;
  objectFitClass?: 'object-cover' | 'object-contain';
  objectPositionClass?: string;
}

/**
 * Clean Floating showcase frame: renders a crisp rounded dark app window directly
 * over the page surface with soft multi-stop elevation shadow and subtle rim highlight.
 */
export const StudioFrame: React.FC<StudioFrameProps> = ({
  src,
  alt,
  leftCaption,
  rightCaption,
  aspectClass = 'aspect-[1600/977]',
  frameSurface = 'stone',
  priority = false,
  parallax = false,
  objectFitClass = 'object-contain',
  objectPositionClass = 'object-center',
}) => {
  const outerRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const outer = outerRef.current;
    const clip = clipRef.current;
    const img = imgRef.current;
    if (!outer || !clip || !img || prefersReducedMotion()) return;

    const ctx = gsap.context(() => {
      if (!priority) {
        gsap.fromTo(
          clip,
          { clipPath: 'inset(14% 0 0 0)', opacity: 0.45 },
          {
            clipPath: 'inset(0% 0 0% 0)',
            opacity: 1,
            duration: 1.1,
            ease: 'power3.out',
            clearProps: 'clipPath',
            scrollTrigger: {
              trigger: outer,
              start: 'top 88%',
              once: true,
            },
          },
        );

        gsap.fromTo(
          img,
          { scale: 1.07 },
          {
            scale: 1,
            duration: 1.3,
            ease: 'power2.out',
            clearProps: 'transform',
            scrollTrigger: {
              trigger: outer,
              start: 'top 90%',
              once: true,
            },
          },
        );
      }

      if (parallax && window.matchMedia('(min-width: 1024px)').matches) {
        gsap.fromTo(
          outer,
          { y: 16 },
          {
            y: -16,
            ease: 'none',
            scrollTrigger: {
              trigger: outer,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.6,
            },
          },
        );
      }
    }, outerRef);

    return () => ctx.revert();
  }, [priority, parallax]);

  const isDarkSurface = frameSurface === 'dark';
  const floatShadow = isDarkSurface ? 'at-float-dark ring-1 ring-white/15' : 'at-float-light ring-1 ring-black/10';

  return (
    <figure ref={outerRef} className="group m-0">
      <div
        ref={clipRef}
        className={`at-media-frame relative overflow-hidden rounded-xl bg-[#0F0E13] transition-transform duration-500 ease-out group-hover:-translate-y-1.5 motion-reduce:transition-none ${aspectClass} ${floatShadow}`}
      >
        <SkeletonImage
          imgRef={imgRef}
          src={src}
          alt={alt}
          eager={priority}
          className={`${objectFitClass} ${objectPositionClass}`}
        />
      </div>
      <figcaption className="mt-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tracking-[0.06em]">
        <span className={frameSurface === 'dark' ? 'text-white/65' : 'text-[#5E5B53]'}>
          {leftCaption}
        </span>
        {rightCaption ? (
          <span className={frameSurface === 'dark' ? 'text-white/45' : 'text-[#87837A]'}>
            {rightCaption}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
};
