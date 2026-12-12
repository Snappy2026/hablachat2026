"use client";

import React, { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

const INJECTED_STYLES = `
  .gsap-reveal { visibility: hidden; }
  .film-grain {
      position: absolute; inset: 0; width: 100%; height: 100%;
      pointer-events: none; z-index: 50; opacity: 0.05; mix-blend-mode: overlay;
      background: url('data:image/svg+xml;utf8,<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg"><filter id="noiseFilter"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch"/></filter><rect width="100%" height="100%" filter="url(%23noiseFilter)"/></svg>');
  }
  .bg-grid-theme {
      background-size: 60px 60px;
      background-image:
          linear-gradient(to right, color-mix(in srgb, var(--color-foreground) 5%, transparent) 1px, transparent 1px),
          linear-gradient(to bottom, color-mix(in srgb, var(--color-foreground) 5%, transparent) 1px, transparent 1px);
      mask-image: radial-gradient(ellipse at center, black 0%, transparent 70%);
      -webkit-mask-image: radial-gradient(ellipse at center, black 0%, transparent 70%);
  }
  .text-3d-matte {
      color: #fff7f8;
      text-shadow:
          0 0 32px rgba(255, 214, 226, 0.55),
          0 2px 10px rgba(0, 0, 0, 0.35);
  }
  .text-silver-matte {
      background: linear-gradient(180deg, #ffffff 0%, #ffe4ec 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      transform: translateZ(0);
      filter:
          drop-shadow(0px 10px 20px color-mix(in srgb, var(--color-foreground) 15%, transparent))
          drop-shadow(0px 2px 4px color-mix(in srgb, var(--color-foreground) 10%, transparent));
  }
  .text-card-silver-matte {
      background: linear-gradient(180deg, #FFFFFF 0%, #E7B7C6 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      background-clip: text;
      transform: translateZ(0);
      filter:
          drop-shadow(0px 12px 24px rgba(0,0,0,0.8))
          drop-shadow(0px 4px 8px rgba(0,0,0,0.6));
  }
  .premium-depth-card {
      background: linear-gradient(145deg, #5c2840 0%, #12080e 100%);
      box-shadow:
          0 40px 100px -20px rgba(0, 0, 0, 0.9),
          0 20px 40px -20px rgba(0, 0, 0, 0.8),
          inset 0 1px 2px rgba(255, 255, 255, 0.2),
          inset 0 -2px 4px rgba(0, 0, 0, 0.8);
      border: 1px solid rgba(232, 139, 170, 0.16);
      position: relative;
  }
  .card-sheen {
      position: absolute; inset: 0; border-radius: inherit; pointer-events: none; z-index: 50;
      background: radial-gradient(800px circle at var(--mouse-x, 50%) var(--mouse-y, 50%), rgba(255,255,255,0.07) 0%, transparent 40%);
      mix-blend-mode: screen; transition: opacity 0.3s ease;
  }
  .iphone-bezel {
      background-color: #111;
      box-shadow:
          inset 0 0 0 2px #52525B,
          inset 0 0 0 7px #000,
          0 40px 80px -15px rgba(0,0,0,0.9),
          0 15px 25px -5px rgba(0,0,0,0.7);
      transform-style: preserve-3d;
  }
  .hardware-btn {
      background: linear-gradient(90deg, #404040 0%, #171717 100%);
      box-shadow:
          -2px 0 5px rgba(0,0,0,0.8),
          inset -1px 0 1px rgba(255,255,255,0.15),
          inset 1px 0 2px rgba(0,0,0,0.8);
      border-left: 1px solid rgba(255,255,255,0.05);
  }
  .screen-glare {
      background: linear-gradient(110deg, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0) 45%);
  }
  .widget-depth {
      background: linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.01) 100%);
      box-shadow:
          0 10px 20px rgba(0,0,0,0.3),
          inset 0 1px 1px rgba(255,255,255,0.05),
          inset 0 -1px 1px rgba(0,0,0,0.5);
      border: 1px solid rgba(255,255,255,0.03);
  }
  .floating-ui-badge {
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.01) 100%);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
      transform: translateZ(0);
      -webkit-transform: translateZ(0);
      isolation: isolate;
      box-shadow:
          0 0 0 1px rgba(255, 255, 255, 0.1),
          0 25px 50px -12px rgba(0, 0, 0, 0.8),
          inset 0 1px 1px rgba(255,255,255,0.2),
          inset 0 -1px 1px rgba(0,0,0,0.5);
  }
  .btn-modern-light, .btn-modern-dark { transition: all 0.4s cubic-bezier(0.25, 1, 0.5, 1); }
  .btn-modern-light {
      background: linear-gradient(180deg, #FFFFFF 0%, #F1F5F9 100%);
      color: #0F172A;
      box-shadow: 0 0 0 1px rgba(0,0,0,0.05), 0 2px 4px rgba(0,0,0,0.1), 0 12px 24px -4px rgba(0,0,0,0.3), inset 0 1px 1px rgba(255,255,255,1), inset 0 -3px 6px rgba(0,0,0,0.06);
  }
  .btn-modern-light:hover { transform: translateY(-3px); }
  .btn-modern-light:active { transform: translateY(1px); }
  .btn-modern-dark {
      background: linear-gradient(180deg, #3a2430 0%, #1a1016 100%);
      color: #FFFFFF;
      box-shadow: 0 0 0 1px rgba(255,255,255,0.1), 0 2px 4px rgba(0,0,0,0.6), 0 12px 24px -4px rgba(0,0,0,0.9), inset 0 1px 1px rgba(255,255,255,0.15), inset 0 -3px 6px rgba(0,0,0,0.8);
  }
  .btn-modern-dark:hover { transform: translateY(-3px); }
  .btn-modern-dark:active { transform: translateY(1px); }
  .progress-ring {
      transform: rotate(-90deg);
      transform-origin: center;
      stroke-dasharray: 120;
      stroke-dashoffset: 120;
      stroke-linecap: round;
  }
  .dh-wave {
      --dh-wave-colour: var(--dh-accent, #e88baa);
      --dh-bg: var(--color-background, #100a0e);
      position: relative; overflow: hidden; width: 100%; height: 100%;
      background: var(--dh-bg); color: #fff;
  }
  .dh-wave-art { position: absolute; inset: 0 0 auto; width: 100%; height: max(760px, 60vw); pointer-events: none; }
  .dh-wave-content {
      position: relative; z-index: 1; display: flex; flex-direction: column; align-items: center;
      text-align: center; padding: clamp(96px, 16vh, 170px) 24px 0;
  }
  .dh-wave--docked .dh-wave-content { padding: clamp(72px, 12vh, 120px) 24px 0; }
  .dh-wave-deep, .dh-wave-top { stop-color: color-mix(in srgb, var(--dh-wave-colour) 55%, #2a1018); fill: color-mix(in srgb, var(--dh-wave-colour) 55%, #2a1018); }
  .dh-wave-mid { stop-color: var(--dh-wave-colour); }
  .dh-wave-pale { stop-color: color-mix(in srgb, var(--dh-wave-colour) 35%, var(--dh-bg)); }
  .dh-wave-foam { fill: color-mix(in srgb, var(--dh-wave-colour) 22%, var(--dh-bg)); }
  @keyframes dh-wave-tide { from { transform: translate3d(0, -6px, 0); } to { transform: translate3d(0, 22px, 0); } }
  .dh-wave-tide { animation: dh-wave-tide 7s ease-in-out infinite alternate; will-change: transform; }
  .dh-wave-tide--slow { animation-duration: 9s; animation-delay: -3s; }
  @media (prefers-reduced-motion: reduce) { .dh-wave-tide { animation: none; } }
  @property --dh-dbutton-from { syntax: "<percentage>"; inherits: true; initial-value: 58%; }
  .dh-dbutton {
      --dh-dbutton-colour: var(--dh-accent, #e88baa);
      --dh-dbutton-dots: color-mix(in oklab, var(--dh-dbutton-colour) 62%, #000);
      --dh-dbutton-from: 58%;
      position: relative; isolation: isolate; display: inline-flex; align-items: center; justify-content: center;
      gap: 0.6em; height: 2.75em; padding: 0 1.05em 0 1.2em; overflow: hidden; border: 0; border-radius: 0.65em;
      background: var(--dh-dbutton-colour);
      box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.3), 0 8px 24px rgb(0 0 0 / 0.3);
      color: var(--dh-on-accent, #211019); font-size: 0.95rem; font-weight: 600; letter-spacing: -0.01em;
      text-decoration: none; cursor: pointer;
      transition: --dh-dbutton-from 700ms cubic-bezier(0.23, 1, 0.32, 1), transform 150ms cubic-bezier(0.23, 1, 0.32, 1);
  }
  .dh-dbutton::before {
      content: ""; position: absolute; inset: 0; z-index: -1; background: var(--dh-dbutton-dots);
      -webkit-mask-image: radial-gradient(circle, #000 0.085em, transparent 0.11em), linear-gradient(90deg, transparent var(--dh-dbutton-from), #000 calc(var(--dh-dbutton-from) + 55%));
      mask-image: radial-gradient(circle, #000 0.085em, transparent 0.11em), linear-gradient(90deg, transparent var(--dh-dbutton-from), #000 calc(var(--dh-dbutton-from) + 55%));
      -webkit-mask-size: 0.3em 0.3em, auto; mask-size: 0.3em 0.3em, auto;
      -webkit-mask-composite: source-in; mask-composite: intersect;
  }
  .dh-dbutton svg { transition: transform 350ms cubic-bezier(0.23, 1, 0.32, 1); }
  .dh-dbutton:active { transform: scale(0.97); }
  .dh-dbutton:focus-visible { outline: 2px solid #e88baa; outline-offset: 2px; }
  @media (hover: hover) {
      .dh-dbutton:hover { --dh-dbutton-from: 8%; }
      .dh-dbutton:hover svg { transform: translateX(0.2em); }
  }
  .dh-dbutton[data-quiet] {
      --dh-dbutton-dots: color-mix(in srgb, var(--dh-dbutton-colour) 34%, transparent);
      background: rgba(255,255,255,0.08);
      box-shadow: 0 0 0 0.5px rgba(255,255,255,0.16), 0 8px 24px rgb(0 0 0 / 0.28);
      color: #fff5f7;
  }
  @media (prefers-reduced-motion: reduce) { .dh-dbutton, .dh-dbutton svg { transition: none; } }
  .dh-dbutton-row { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.75em; }
`;

const DH_WAVE_PATH = "M-200 -60H1480V250C1380 215 1150 200 1040 250C960 290 940 330 860 350C700 395 560 400 420 360C280 320 120 300 -200 340Z";
const DH_FOAM_PATH = "M-200 -60H1480V282C1380 247 1150 232 1040 282C960 322 940 362 860 382C700 427 560 432 420 392C280 352 120 332 -200 372Z";
const DH_SOLID_PATH = "M-200 -60H1480V140C1380 105 1150 90 1040 140C960 180 940 220 860 240C700 285 560 290 420 250C280 210 120 190 -200 230Z";

export function DitherWave({ children, className }: { children?: React.ReactNode; className?: string }) {
  const uid = React.useId().replace(/:/g, "");
  const seaId = `dhw-sea-${uid}`;
  const dotsId = `dhw-dots-${uid}`;
  const ditherId = `dhw-dither-${uid}`;
  const softId = `dhw-soft-${uid}`;
  const gridId = `dhw-grid-${uid}`;
  const seaMaskId = `dhw-sea-mask-${uid}`;
  const foamMaskId = `dhw-foam-mask-${uid}`;

  return (
    <section className={cn("dh-wave", className)}>
      <svg className="dh-wave-art" viewBox="0 0 1280 760" preserveAspectRatio="xMidYMin slice" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={seaId} x1="0" y1="0" x2="0" y2="660" gradientUnits="userSpaceOnUse">
            <stop className="dh-wave-deep" offset="0" />
            <stop className="dh-wave-mid" offset=".55" />
            <stop className="dh-wave-pale" offset="1" />
          </linearGradient>
          <pattern id={dotsId} width="5" height="5" patternUnits="userSpaceOnUse">
            <rect width="3.6" height="3.6" fill="#fff" />
          </pattern>
          <filter id={ditherId} x="-10%" y="-20%" width="120%" height="180%" colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceAlpha" stdDeviation="30" result="blur" />
            <feTurbulence type="fractalNoise" baseFrequency="0.21" numOctaves="1" seed="11" result="noise" />
            <feColorMatrix in="noise" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1.7 0 0 0 -0.35" result="grain" />
            <feComposite in="blur" in2="grain" operator="arithmetic" k1="0" k2="1" k3="1" k4="-1" result="sum" />
            <feComponentTransfer in="sum">
              <feFuncA type="linear" slope="60" intercept="0" />
            </feComponentTransfer>
          </filter>
          <filter id={softId} x="-10%" y="-20%" width="120%" height="160%">
            <feGaussianBlur stdDeviation="22" />
          </filter>
          <mask id={gridId} maskUnits="userSpaceOnUse" x="0" y="0" width="1280" height="660">
            <rect width="1280" height="660" fill={`url(#${dotsId})`} />
          </mask>
          <mask id={seaMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width="1280" height="660" style={{ maskType: "alpha" }}>
            <g mask={`url(#${gridId})`}>
              <path filter={`url(#${ditherId})`} fill="#fff" d={DH_WAVE_PATH} />
            </g>
          </mask>
          <mask id={foamMaskId} maskUnits="userSpaceOnUse" x="0" y="0" width="1280" height="660" style={{ maskType: "alpha" }}>
            <g mask={`url(#${gridId})`}>
              <path filter={`url(#${ditherId})`} fill="#fff" d={DH_FOAM_PATH} />
            </g>
          </mask>
        </defs>
        <rect className="dh-wave-top" width="1280" height="200" />
        <g transform="translate(0 100)">
          <rect className="dh-wave-foam dh-wave-tide dh-wave-tide--slow" width="1280" height="660" mask={`url(#${foamMaskId})`} />
          <rect className="dh-wave-tide" width="1280" height="660" fill={`url(#${seaId})`} mask={`url(#${seaMaskId})`} />
          <path className="dh-wave-tide" filter={`url(#${softId})`} fill={`url(#${seaId})`} d={DH_SOLID_PATH} />
        </g>
      </svg>
      <div className="dh-wave-content">{children}</div>
    </section>
  );
}

export interface DitherButtonProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  quiet?: boolean;
  arrow?: boolean;
}

export function DitherButton({ children, quiet = false, arrow = true, className, ...props }: DitherButtonProps) {
  return (
    <a className={cn("dh-dbutton", className)} data-quiet={quiet ? "" : undefined} {...props}>
      {children}
      {arrow && (
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 8h9.500M8.500 4l4 4-4 4" />
        </svg>
      )}
    </a>
  );
}

export interface HeroCtaConfig {
  label: string;
  sublabel: string;
  href: string;
  target?: string;
  rel?: string;
  ariaLabel?: string;
  icon?: React.ReactNode;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}

export interface HeroBadgeConfig {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
}

export interface HeroPhoneFeatureConfig {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  tag?: string;
  accent?: "blue" | "emerald" | "indigo";
}

export interface CinematicHeroProps extends React.HTMLAttributes<HTMLDivElement> {
  brandName?: string;
  brandClassName?: string;
  sideBenefits?: string[];
  tagline1?: string;
  tagline2?: string;
  tagline3?: string;
  coverLine?: string;
  cardHeading?: string;
  cardDescription?: React.ReactNode;
  cardCoverImage?: string;
  cardCoverAlt?: string;
  cardCoverHref?: string;
  cardAspectRatio?: number;
  dockCardAtEnd?: boolean;
  metricValue?: number;
  metricLabel?: string;
  metricSublabel?: string;
  ctaHeading?: string;
  ctaDescription?: string;
  ctaPoints?: string[];
  showSecondaryCta?: boolean;
  showDitherWave?: boolean;
  ctaButtonsVariant?: "modern" | "dither";
  phoneEyebrow?: string;
  phoneTitle?: string;
  phoneAvatar?: string;
  phonePreviewImage?: string;
  phonePreviewAlt?: string;
  phonePreviewTag?: string;
  phoneFeatures?: [HeroPhoneFeatureConfig, HeroPhoneFeatureConfig];
  badges?: [HeroBadgeConfig, HeroBadgeConfig];
  mobileBadges?: { icon: React.ReactNode; title: string }[];
  primaryCta?: HeroCtaConfig;
  secondaryCta?: HeroCtaConfig;
  scrollContainerRef?: React.RefObject<HTMLElement | null>;
  scrollDistancePx?: number;
}

function activateCta(event: React.MouseEvent<HTMLAnchorElement>, cta?: HeroCtaConfig) {
  if (!cta?.onClick) return;
  event.preventDefault();
  cta.onClick(event);
}

function findScrollContainer(el: HTMLElement | null): HTMLElement | Window {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body && node !== document.documentElement) {
    const { overflowY } = window.getComputedStyle(node);
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return window;
}

export function CinematicHero({
  brandName = "The new way to work.",
  brandClassName,
  sideBenefits = [],
  tagline1 = "Time is Valuable.",
  tagline2 = "Every Client important.",
  tagline3 = "24hr Receptionist.",
  coverLine = "Work Smart",
  cardHeading = "Sounds like you.",
  cardDescription,
  cardCoverImage,
  cardCoverAlt = "HablaChat",
  cardCoverHref,
  cardAspectRatio,
  dockCardAtEnd = false,
  metricValue = 3,
  metricLabel = "Languages",
  metricSublabel = "English · Spanish · Portuguese",
  ctaHeading = "Meet HablaChat",
  ctaDescription = "Replies, photos, and bookings. In your voice.",
  ctaPoints = [],
  showSecondaryCta = true,
  showDitherWave = false,
  ctaButtonsVariant = "dither",
  phoneEyebrow = "Today",
  phoneTitle = "Inbox",
  phoneAvatar = "✦",
  phonePreviewImage,
  phonePreviewAlt = "HablaChat",
  phonePreviewTag = "Live",
  phoneFeatures,
  badges,
  mobileBadges = [],
  primaryCta,
  secondaryCta,
  scrollContainerRef,
  scrollDistancePx = 4600,
  className,
  ...props
}: CinematicHeroProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const mainCardRef = useRef<HTMLDivElement>(null);
  const mockupRef = useRef<HTMLDivElement>(null);
  const requestRef = useRef<number>(0);

  const features = phoneFeatures ?? [
    { icon: null, title: "Replies in your tone", subtitle: "Same voice, every client.", tag: "SMS", accent: "blue" as const },
    { icon: null, title: "Books them in", subtitle: "Time, street, then the door.", tag: "OK", accent: "emerald" as const },
  ];
  const floating = badges ?? [
    { icon: null, title: "Sends photos", subtitle: "When they ask" },
    { icon: null, title: "Confirms the time", subtitle: "You stay in control" },
  ];

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      cancelAnimationFrame(requestRef.current);
      requestRef.current = requestAnimationFrame(() => {
        if (!mainCardRef.current) return;
        const rect = mainCardRef.current.getBoundingClientRect();
        mainCardRef.current.style.setProperty("--mouse-x", `${e.clientX - rect.left}px`);
        mainCardRef.current.style.setProperty("--mouse-y", `${e.clientY - rect.top}px`);
        if (mockupRef.current && window.scrollY <= window.innerHeight * 2) {
          const xVal = (e.clientX / window.innerWidth - 0.5) * 2;
          const yVal = (e.clientY / window.innerHeight - 0.5) * 2;
          gsap.to(mockupRef.current, { rotationY: xVal * 12, rotationX: -yVal * 12, ease: "power3.out", duration: 1.2 });
        }
      });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      cancelAnimationFrame(requestRef.current);
    };
  }, []);

  useEffect(() => {
    const detectedScroller = scrollContainerRef?.current ?? findScrollContainer(trackRef.current);
    const scroller = detectedScroller instanceof Window ? undefined : detectedScroller;

    const getCollapsedCardMetrics = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw < 768;
      if (!cardAspectRatio) {
        return { width: mobile ? vw * 0.92 : vw * 0.85, height: mobile ? vh * 0.92 : vh * 0.85, borderRadius: mobile ? 32 : 40 };
      }
      const maxW = vw * (mobile ? 0.92 : 0.72);
      const maxH = vh * (mobile ? 0.72 : 0.78);
      const width = Math.min(maxW, maxH * cardAspectRatio);
      const height = width / cardAspectRatio;
      return { width: Math.round(width), height: Math.round(height), borderRadius: mobile ? 24 : 36 };
    };

    const getDockedCardMetrics = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = vw < 768;
      const ratio = cardAspectRatio ?? 3 / 4;
      const topReserve = mobile ? Math.min(Math.max(vh * 0.56, 340), vh * 0.64) : Math.min(Math.max(vh * 0.52, 360), 460);
      const availH = Math.max(150, vh - topReserve - (mobile ? 20 : 28));
      const maxW = mobile ? vw * 0.7 : Math.min(vw * 0.34, 360);
      const width = Math.min(maxW, availH * ratio);
      const height = width / ratio;
      const targetCenterY = topReserve + height / 2 + 8;
      return { width: Math.round(width), height: Math.round(height), y: Math.round(targetCenterY - vh / 2), borderRadius: mobile ? 20 : 28 };
    };

    const initialCard = getCollapsedCardMetrics();
    const ctx = gsap.context(() => {
      gsap.set(".text-track", { autoAlpha: 0, y: 60, scale: 0.85, filter: "blur(20px)", rotationX: -20 });
      gsap.set(".text-days", { autoAlpha: 1, clipPath: "inset(-30% 100% -30% -10%)" });
      gsap.set(".main-card", {
        y: window.innerHeight + 200,
        width: initialCard.width,
        height: initialCard.height,
        borderRadius: `${initialCard.borderRadius}px`,
        autoAlpha: 1,
      });
      if (cardCoverImage) gsap.set(".card-cover-overlay", { autoAlpha: 1, scale: 1 });
      gsap.set(".work-smart", { autoAlpha: 0 });
      gsap.timeline({ repeat: -1 })
        .to(".work-smart", { autoAlpha: 1, duration: 1.15, ease: "sine.out" })
        .to(".work-smart", { autoAlpha: 1, duration: 1.15 })
        .to(".work-smart", { autoAlpha: 0, duration: 1.15, ease: "sine.in" })
        .to(".work-smart", { autoAlpha: 0, duration: 0.35 });
      gsap.set([".card-left-text", ".card-right-text", ".mockup-scroll-wrapper", ".floating-badge", ".orbit-badge", ".phone-widget"], { autoAlpha: 0 });
      gsap.set(".cta-wrapper", { autoAlpha: 0, scale: 0.8, filter: "blur(30px)" });

      const introTl = gsap.timeline({ delay: 0.3 });
      introTl
        .to(".text-track", { duration: 1.8, autoAlpha: 1, y: 0, scale: 1, filter: "blur(0px)", rotationX: 0, ease: "expo.out" })
        .to(".text-days", { duration: 1.4, clipPath: "inset(-30% -10% -30% -10%)", ease: "power4.inOut" }, "-=1.0")
        .set(".text-days", { clearProps: "clipPath" });

      const scrollTl = gsap.timeline({
        scrollTrigger: {
          trigger: trackRef.current,
          ...(scroller ? { scroller } : {}),
          start: "top top",
          end: "bottom bottom",
          scrub: 1,
          invalidateOnRefresh: true,
        },
      });

      scrollTl
        .to([".hero-text-wrapper", ".bg-grid-theme"], { scale: 1.15, filter: "blur(20px)", opacity: 0.2, ease: "power2.inOut", duration: 2 }, 0)
        .to(".main-card", { y: 0, ease: "power3.inOut", duration: 2 }, 0)
        .to({}, { duration: 0.5 })
        .to(".main-card", { width: "100%", height: "100%", borderRadius: "0px", ease: "power3.inOut", duration: 1.5 }, "expand");

      if (cardCoverImage) {
        scrollTl.to(".card-cover-overlay", { autoAlpha: 0, scale: 1.05, ease: "power2.inOut", duration: 1.1 }, "expand");
      }

      scrollTl
        .fromTo(".mockup-scroll-wrapper",
          { y: 300, z: -500, rotationX: 50, rotationY: -30, autoAlpha: 0, scale: 0.6 },
          { y: 0, z: 0, rotationX: 0, rotationY: 0, autoAlpha: 1, scale: 1, ease: "expo.out", duration: 2.5 }, "-=0.8")
        .fromTo(".phone-widget", { y: 40, autoAlpha: 0, scale: 0.95 }, { y: 0, autoAlpha: 1, scale: 1, stagger: 0.15, ease: "back.out(1.2)", duration: 1.5 }, "-=1.5")
        .to(".progress-ring", { strokeDashoffset: 40, duration: 2, ease: "power3.inOut" }, "-=1.2")
        .to(".counter-val", { innerHTML: metricValue, snap: { innerHTML: 1 }, duration: 2, ease: "expo.out" }, "-=2.0")
        .addLabel("badges", "-=1.4")
        .fromTo(".floating-badge", { y: 100, autoAlpha: 0, scale: 0.7, rotationZ: -10 }, { y: 0, autoAlpha: 1, scale: 1, rotationZ: 0, ease: "back.out(1.5)", duration: 1.5, stagger: 0.35 }, "badges")
        .fromTo(".orbit-badge", { y: 12, autoAlpha: 0, scale: 0.92 }, { y: 0, autoAlpha: 1, scale: 1, ease: "power2.out", duration: 0.36, stagger: 0.78 }, "badges")
        .fromTo(".card-left-text", { x: -50, autoAlpha: 0 }, { x: 0, autoAlpha: 1, ease: "power4.out", duration: 1.5 }, "-=1.5")
        .fromTo(".card-right-text", { x: 50, autoAlpha: 0, scale: 0.8 }, { x: 0, autoAlpha: 1, scale: 1, ease: "expo.out", duration: 1.5 }, "<")
        .to({}, { duration: 3.2 })
        .set(".hero-text-wrapper", { autoAlpha: 0 })
        .set(".cta-wrapper", { autoAlpha: 1 })
        .to({}, { duration: 1.2 })
        .to([".mockup-scroll-wrapper", ".card-left-text", ".card-right-text"], {
          scale: 0.9, y: -40, z: -200, autoAlpha: 0, ease: "power3.in", duration: 1.2, stagger: 0.05,
        }, "outro")
        .to(".floating-badge", { scale: 0.9, y: -40, autoAlpha: 0, ease: "power3.in", duration: 1.2, stagger: 0.05 }, "outro")
        .to(".main-card", {
          width: () => (dockCardAtEnd ? getDockedCardMetrics().width : getCollapsedCardMetrics().width),
          height: () => (dockCardAtEnd ? getDockedCardMetrics().height : getCollapsedCardMetrics().height),
          y: () => (dockCardAtEnd ? getDockedCardMetrics().y : 0),
          borderRadius: () => `${dockCardAtEnd ? getDockedCardMetrics().borderRadius : getCollapsedCardMetrics().borderRadius}px`,
          ease: "expo.inOut",
          duration: 1.8,
        }, "pullback");

      if (cardCoverImage) {
        scrollTl.to(".card-cover-overlay", { autoAlpha: 1, scale: 1, ease: "power2.inOut", duration: 1.3 }, "pullback+=0.25");
      }

      scrollTl.to(".cta-wrapper", { scale: 1, filter: "blur(0px)", ease: "expo.inOut", duration: 1.8 }, "pullback");
      if (dockCardAtEnd) scrollTl.to({}, { duration: 0.8 });
      else scrollTl.to({}, { duration: 0.4 }).to(".main-card", { y: -window.innerHeight - 300, ease: "power3.in", duration: 1.5 });
    }, trackRef);

    const rafId = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => {
      cancelAnimationFrame(rafId);
      ctx.revert();
    };
  }, [metricValue, scrollContainerRef, scrollDistancePx, cardCoverImage, cardAspectRatio, dockCardAtEnd]);

  const ctaInner = (
    <>
      <h2 className={cn(
        "max-w-5xl font-bold tracking-tight px-4",
        dockCardAtEnd ? "text-3xl sm:text-5xl lg:text-6xl mb-4" : "text-4xl md:text-6xl lg:text-7xl mb-6",
        showDitherWave ? "text-white drop-shadow-[0_10px_28px_rgba(0,0,0,0.35)]" : "text-silver-matte"
      )}>
        {ctaHeading}
      </h2>
      {ctaPoints.length > 0 ? (
        <ul className="mx-auto mb-6 grid max-w-2xl grid-cols-1 gap-x-8 gap-y-1.5 px-2 text-left sm:grid-cols-2">
          {ctaPoints.map((item, index) => (
            <li
              key={item}
              className={cn(
                "flex items-start gap-2 text-[13px] sm:text-[15px] leading-snug text-white",
                index === ctaPoints.length - 1 && "sm:col-span-2 justify-center font-semibold",
              )}
            >
              <span className="mt-[1px] text-[#fff7f8]" aria-hidden="true">✦</span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={cn(
          "max-w-xl mx-auto font-light leading-relaxed mb-8",
          dockCardAtEnd ? "text-base md:text-lg" : "text-lg md:text-xl",
          showDitherWave ? "text-[#fff5f7]/90" : "text-muted-foreground"
        )}>
          {ctaDescription}
        </p>
      )}
      {ctaButtonsVariant === "dither" ? (
        <div className="dh-dbutton-row">
          <DitherButton href={primaryCta?.href ?? "#"} onClick={(event) => activateCta(event, primaryCta)} aria-label={primaryCta?.ariaLabel ?? primaryCta?.label ?? "Get started"}>
            {primaryCta?.label ?? "Get started"}
          </DitherButton>
          {showSecondaryCta && (
            <DitherButton quiet href={secondaryCta?.href ?? "#"} onClick={(event) => activateCta(event, secondaryCta)} aria-label={secondaryCta?.ariaLabel ?? secondaryCta?.label ?? "Sign in"}>
              {secondaryCta?.label ?? "Sign in"}
            </DitherButton>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row gap-4">
          <a href={primaryCta?.href ?? "#"} onClick={(event) => activateCta(event, primaryCta)} className="btn-modern-light px-8 py-4 rounded-[1.25rem] font-semibold">{primaryCta?.label ?? "Get started"}</a>
          {showSecondaryCta && (
            <a href={secondaryCta?.href ?? "#"} onClick={(event) => activateCta(event, secondaryCta)} className="btn-modern-dark px-8 py-4 rounded-[1.25rem] font-semibold">{secondaryCta?.label ?? "Sign in"}</a>
          )}
        </div>
      )}
    </>
  );

  return (
    <div ref={trackRef} className={cn("relative w-full hc-cinematic", className)} style={{ height: `calc(100vh + ${scrollDistancePx}px)` }} {...props}>
      <div className="sticky top-0 w-full h-screen overflow-hidden flex items-center justify-center bg-background text-foreground font-sans antialiased" style={{ perspective: "1500px" }}>
        <style dangerouslySetInnerHTML={{ __html: INJECTED_STYLES }} />
        <div className="film-grain" aria-hidden="true" />
        <div className="bg-grid-theme absolute inset-0 z-0 pointer-events-none opacity-50" aria-hidden="true" />

        <div className="hero-text-wrapper absolute z-10 flex flex-col items-center justify-center text-center w-full px-4 will-change-transform">
          <div className="text-track gsap-reveal flex flex-col items-center gap-1 sm:gap-2">
            <h1 className="text-3d-matte text-[1.7rem] sm:text-5xl md:text-6xl lg:text-7xl font-medium tracking-tight leading-[1.08]">{tagline1}</h1>
            <h1 className="text-days text-3d-matte text-[1.7rem] sm:text-5xl md:text-6xl lg:text-7xl font-medium tracking-tight leading-[1.08]">{tagline2}</h1>
            {tagline3 && <h1 className="text-3d-matte text-[1.7rem] sm:text-5xl md:text-6xl lg:text-7xl font-medium tracking-tight leading-[1.08]">{tagline3}</h1>}
          </div>
        </div>

        <div className={cn("cta-wrapper absolute z-10 flex flex-col items-center text-center w-full gsap-reveal pointer-events-auto", showDitherWave ? "inset-0" : "justify-center px-4")}>
          {showDitherWave ? <DitherWave className={dockCardAtEnd ? "dh-wave--docked" : undefined}>{ctaInner}</DitherWave> : ctaInner}
        </div>

        <div className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none" style={{ perspective: "1500px" }}>
          <div ref={mainCardRef} className="main-card premium-depth-card relative overflow-hidden gsap-reveal flex items-center justify-center pointer-events-auto">
            <div className="card-sheen" aria-hidden="true" />
            {cardCoverImage && (
              <div className="card-cover-overlay absolute inset-0 z-30 bg-[#12080e] overflow-hidden">
                {cardCoverHref ? (
                  <a href={cardCoverHref} className="block w-full h-full">
                    <img src={cardCoverImage} alt={cardCoverAlt} className="w-full h-full object-cover" />
                  </a>
                ) : (
                  <img src={cardCoverImage} alt={cardCoverAlt} className="w-full h-full object-cover" />
                )}
                {coverLine && (
                  <p className="work-smart gsap-reveal text-3d-matte absolute inset-0 z-10 flex items-center justify-center px-6 pb-[14%] text-center text-[2rem] sm:text-5xl md:text-6xl font-medium tracking-tight leading-none pointer-events-none">
                    {coverLine}
                  </p>
                )}
              </div>
            )}

            <div className="relative w-full h-full max-w-7xl mx-auto px-4 lg:px-12 flex items-center justify-center lg:grid lg:grid-cols-3 lg:gap-8 z-10">
              <div className="card-left-text gsap-reveal hidden lg:flex flex-col justify-center text-left z-20 w-full">
                <h3 className="text-white text-2xl md:text-3xl lg:text-4xl font-medium mb-3 tracking-tight">{cardHeading}</h3>
                <p className="text-[#f7d5e0]/80 text-sm md:text-base lg:text-lg leading-relaxed max-w-sm mb-4">{cardDescription}</p>
                <ul className="space-y-2">
                  {sideBenefits.map((item) => (
                    <li key={item} className="text-sm leading-tight text-[#f7d5e0]">
                      <span className="text-[#e88baa] mr-1.5">✦</span>{item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mockup-scroll-wrapper relative w-full h-[560px] lg:h-[620px] flex items-center justify-center z-10" style={{ perspective: "1000px" }}>
                <div className="relative w-[246px] h-[510px] lg:w-[280px] lg:h-[580px]">
                {mobileBadges.map((item, index) => (
                  <div
                    key={index}
                    className={cn(
                      "orbit-badge absolute lg:hidden floating-ui-badge z-30 flex items-center gap-2 rounded-2xl px-2.5 py-2",
                      [
                        "left-[-42px] top-[4%]",
                        "right-[-42px] top-[22%]",
                        "left-[-42px] top-[40%]",
                        "right-[-42px] top-[58%]",
                        "left-[-42px] top-[76%]",
                        "right-[-42px] bottom-[2%]",
                      ][index % 6],
                    )}
                  >
                    <div className="w-7 h-7 rounded-lg bg-[#e88baa]/15 border border-[#e88baa]/30 flex items-center justify-center shrink-0">{item.icon}</div>
                    <p className="text-[13px] font-semibold leading-none text-white whitespace-nowrap">{item.title}</p>
                  </div>
                ))}
                <div className="absolute top-0 left-0 w-[280px] h-[580px] origin-top-left scale-[0.879] lg:relative lg:top-auto lg:left-auto lg:origin-center lg:scale-100">
                  <div ref={mockupRef} className="relative w-[280px] h-[580px] rounded-[3rem] iphone-bezel flex flex-col will-change-transform">
                    <div className="absolute top-[120px] -left-[3px] w-[3px] h-[25px] hardware-btn rounded-l-md" />
                    <div className="absolute top-[160px] -left-[3px] w-[3px] h-[45px] hardware-btn rounded-l-md" />
                    <div className="absolute top-[220px] -left-[3px] w-[3px] h-[45px] hardware-btn rounded-l-md" />
                    <div className="absolute top-[170px] -right-[3px] w-[3px] h-[70px] hardware-btn rounded-r-md scale-x-[-1]" />
                    <div className="absolute inset-[7px] bg-[#140c12] rounded-[2.5rem] overflow-hidden text-white z-10">
                      <div className="absolute inset-0 screen-glare z-40 pointer-events-none" />
                      <div className="absolute top-[5px] left-1/2 -translate-x-1/2 w-[100px] h-[28px] bg-black rounded-full z-50 flex items-center justify-end px-3">
                        <div className="w-1.5 h-1.5 rounded-full bg-[#e88baa] shadow-[0_0_8px_rgba(232,139,170,0.9)]" />
                      </div>
                      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(232,139,170,0.22),transparent_55%)] pointer-events-none" />
                      <div className="relative w-full h-full pt-12 px-4 pb-6 flex flex-col justify-between">
                        <div>
                          <div className="phone-widget flex justify-between items-center mb-3.5">
                            <div>
                              <span className="block text-[9px] text-[#f3b4c8] uppercase tracking-[0.18em] font-bold mb-0.5">{phoneEyebrow}</span>
                              <span className="text-base font-semibold tracking-tight text-white">{phoneTitle}</span>
                            </div>
                            <div className="w-8 h-8 rounded-full bg-[#e88baa]/20 text-white flex items-center justify-center font-bold text-[11px] border border-[#e88baa]/40">{phoneAvatar}</div>
                          </div>
                          {phonePreviewImage && (
                            <div className="phone-widget widget-depth rounded-2xl overflow-hidden mb-3 relative">
                              <img src={phonePreviewImage} alt={phonePreviewAlt} className="w-full aspect-[16/9] object-cover" />
                              <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between">
                                <span className="text-[10px] font-semibold text-white">{phoneTitle}</span>
                                <span className="px-1.5 py-0.5 rounded-full bg-black/40 text-[8px] font-bold uppercase tracking-wider text-[#fff5f7]">{phonePreviewTag}</span>
                              </div>
                            </div>
                          )}
                          <div className="phone-widget widget-depth rounded-2xl p-2.5 flex items-center gap-3">
                            <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                              <svg className="w-12 h-12" viewBox="0 0 48 48" aria-hidden="true">
                                <circle cx="24" cy="24" r="19" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="4.5" />
                                <circle className="progress-ring" cx="24" cy="24" r="19" fill="none" stroke="#e88baa" strokeWidth="4.5" />
                              </svg>
                              <span className="counter-val absolute text-xs font-semibold text-white">0</span>
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-white truncate">{metricLabel}</p>
                              <p className="text-[9px] text-[#f3b4c8]/80 truncate mt-0.5">{metricSublabel}</p>
                            </div>
                          </div>
                        </div>
                        <div className="space-y-2 pb-2">
                          {features.map((feat, idx) => (
                            <div key={idx} className="phone-widget widget-depth rounded-2xl p-2.5 flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">{feat.icon}</div>
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-semibold text-white truncate">{feat.title}</p>
                                <p className="text-[9px] text-neutral-400 truncate mt-0.5">{feat.subtitle}</p>
                              </div>
                              {feat.tag && <span className="px-1.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-[8px] font-bold text-neutral-300">{feat.tag}</span>}
                            </div>
                          ))}
                        </div>
                        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-[110px] h-[4px] bg-white/20 rounded-full" />
                      </div>
                    </div>
                  </div>

                  <div className="floating-badge absolute hidden lg:flex top-16 left-[-150px] floating-ui-badge rounded-2xl p-3 items-center gap-3 z-30">
                    <div className="w-9 h-9 rounded-xl bg-[#e88baa]/15 border border-[#e88baa]/30 flex items-center justify-center">{floating[0].icon}</div>
                    <div>
                      <p className="text-white text-xs lg:text-sm font-semibold whitespace-nowrap">{floating[0].title}</p>
                      <p className="text-[#f3b4c8]/80 text-[10px] lg:text-xs whitespace-nowrap">{floating[0].subtitle}</p>
                    </div>
                  </div>
                  <div className="floating-badge absolute hidden lg:flex bottom-16 right-[-170px] floating-ui-badge rounded-2xl p-3 items-center gap-3 z-30">
                    <div className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">{floating[1].icon}</div>
                    <div>
                      <p className="text-white text-xs lg:text-sm font-semibold whitespace-nowrap">{floating[1].title}</p>
                      <p className="text-[#f3b4c8]/80 text-[10px] lg:text-xs whitespace-nowrap">{floating[1].subtitle}</p>
                    </div>
                  </div>
                </div>
                </div>
              </div>

              <div className="card-right-text gsap-reveal order-3 hidden lg:flex justify-end z-20 w-full">
                <h2 className={cn("font-medium tracking-tight text-card-silver-matte text-4xl xl:text-6xl leading-[0.95] max-w-[8ch] text-right", brandClassName)}>{brandName}</h2>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
