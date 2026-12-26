import React from 'react';
import Link from 'next/link';
import { CLUB_CONTACT_INFO } from '../../data/navigation';
import { CLUB_MISSION_VISION } from '../../data/club-pillars';
import type { SiteContentMap } from '../../lib/site-content-defaults';

export interface HeroSectionProps {
  content?: Partial<SiteContentMap>;
}

export function HeroSection({ content }: HeroSectionProps) {
  const eyebrow = content?.hero_eyebrow || `${CLUB_CONTACT_INFO.district} • Sri Lanka`;
  const titleLine1 = content?.hero_title_line1 || 'Lions Club of';
  const titleHighlight = content?.hero_title_highlight || 'Balangoda';
  const tagline =
    content?.hero_tagline || `“${CLUB_MISSION_VISION.motto}” — Serving with Dignity and Purpose`;
  const purpose = content?.hero_purpose || CLUB_MISSION_VISION.purpose;
  const ctaPrimary = content?.hero_cta_primary || 'Explore Our Projects';
  const ctaSecondary = content?.hero_cta_secondary || 'Join as a Volunteer';

  return (
    <section
      aria-labelledby="hero-heading"
      className="relative -mt-16 sm:-mt-20 flex min-h-[90vh] w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#3A0000] via-[#680000] to-[#2B0000] pt-28 pb-20 sm:pt-36 sm:pb-24 text-white"
    >
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_center,rgba(245,184,0,0.16),transparent_62%)]"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/40"
        aria-hidden="true"
      />

      <div className="relative mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 text-center">
        <div className="mx-auto max-w-4xl">
          <p className="text-xs sm:text-sm font-bold uppercase tracking-[0.22em] text-[#F5B800] mb-5">
            {eyebrow}
          </p>

          <h1
            id="hero-heading"
            className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight leading-[1.08] text-white"
          >
            {titleLine1} <span className="block text-[#F5B800] mt-1">{titleHighlight}</span>
          </h1>

          <p className="mt-6 text-lg sm:text-xl font-semibold text-white/95 tracking-wide">
            {tagline}
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-sm sm:text-base text-white/80 leading-relaxed">
            {purpose}
          </p>

          <div className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4">
            <Link
              href="/projects"
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#F5B800] px-8 py-4 text-sm sm:text-base font-extrabold text-[#4A0000] shadow-lg transition-all hover:bg-[#E0A800] hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] active:scale-[0.98]"
            >
              <span>{ctaPrimary}</span>
              <svg
                className="h-4 w-4"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={2.5}
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"
                />
              </svg>
            </Link>

            <Link
              href="/volunteer"
              className="inline-flex items-center justify-center rounded-full border border-white/40 bg-white/10 px-8 py-4 text-sm sm:text-base font-bold text-white backdrop-blur-sm transition-all hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white active:scale-[0.98]"
            >
              {ctaSecondary}
            </Link>
          </div>
        </div>
      </div>

      <div
        className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-transparent via-[#F5B800] to-transparent opacity-80"
        aria-hidden="true"
      />
    </section>
  );
}
