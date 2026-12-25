import React from 'react';
import Link from 'next/link';
import { CLUB_CONTACT_INFO } from '../../data/navigation';
import { CLUB_MISSION_VISION } from '../../data/club-pillars';

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="relative bg-[#3e0f16] text-[#f8f4ee] border-b border-[#b08a4e]"
    >
      {/* Subtle architectural hairline grid (editorial, zero glowing orbs) */}
      <div
        className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-end">
          {/* Primary Editorial Lead */}
          <div className="lg:col-span-8">
            <div className="flex items-center gap-4 mb-8">
              <span className="h-px w-10 bg-[#b08a4e]" aria-hidden="true" />
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#cbb082]">
                {CLUB_CONTACT_INFO.district} &middot; Balangoda, Sri Lanka
              </p>
            </div>

            <h1
              id="hero-heading"
              className="font-serif text-4xl sm:text-5xl lg:text-[62px] font-medium tracking-[-0.02em] leading-[1.08] text-[#f8f4ee]"
            >
              Quiet, enduring service for the people of{' '}
              <span className="italic text-[#cbb082]">Balangoda</span>.
            </h1>

            <p className="mt-7 max-w-2xl text-base sm:text-lg text-[#f8f4ee]/80 leading-relaxed">
              {CLUB_MISSION_VISION.purpose}
            </p>

            <div className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <Link
                href="/projects"
                className="inline-flex items-center justify-center border border-[#b08a4e] bg-[#b08a4e] px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-[#3e0f16] transition-colors hover:bg-[#cbb082] hover:border-[#cbb082] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cbb082]"
              >
                Explore Our Projects
              </Link>

              <Link
                href="/volunteer"
                className="inline-flex items-center justify-center border border-[#f8f4ee]/35 px-7 py-3.5 text-xs font-bold uppercase tracking-[0.14em] text-[#f8f4ee] transition-colors hover:border-[#b08a4e] hover:text-[#cbb082] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#cbb082]"
              >
                Join as a Volunteer
              </Link>
            </div>
          </div>

          {/* Right Editorial Ledger Panel */}
          <aside className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#f8f4ee]/20 pt-8 lg:pt-0 lg:pl-10 space-y-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#cbb082]">
                Club Motto
              </p>
              <p className="mt-1.5 font-serif text-3xl italic text-[#f8f4ee]">
                &ldquo;{CLUB_MISSION_VISION.motto}&rdquo;
              </p>
            </div>

            <div className="h-px w-full bg-[#f8f4ee]/15" aria-hidden="true" />

            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#cbb082] mb-3">
                Four Service Pillars
              </p>
              <ol className="space-y-2 text-sm text-[#f8f4ee]/85">
                <li className="flex items-baseline gap-3">
                  <span className="font-serif text-xs text-[#cbb082]">01</span>
                  <span>Vision Care &amp; Healthcare</span>
                </li>
                <li className="flex items-baseline gap-3">
                  <span className="font-serif text-xs text-[#cbb082]">02</span>
                  <span>Youth Education &amp; Literacy</span>
                </li>
                <li className="flex items-baseline gap-3">
                  <span className="font-serif text-xs text-[#cbb082]">03</span>
                  <span>Environmental Stewardship</span>
                </li>
                <li className="flex items-baseline gap-3">
                  <span className="font-serif text-xs text-[#cbb082]">04</span>
                  <span>Hunger &amp; Relief Support</span>
                </li>
              </ol>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
