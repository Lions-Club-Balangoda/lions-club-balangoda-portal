import React from 'react';
import Link from 'next/link';
import { NAV_ITEMS, CLUB_CONTACT_INFO } from '../../data/navigation';

export function Footer() {
  const currentYear = 2026;

  return (
    <footer
      role="contentinfo"
      className="w-full bg-[#3e0f16] text-[#f8f4ee] border-t-2 border-[#b08a4e]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-5">
            <div className="flex items-center gap-3.5">
              <span
                className="flex h-11 w-11 items-center justify-center border border-[#b08a4e] bg-[#5a1822] text-[#f8f4ee] font-serif text-2xl font-semibold"
                aria-hidden="true"
              >
                L
              </span>
              <div>
                <h2 className="font-serif text-lg font-semibold text-[#f8f4ee] leading-tight">
                  {CLUB_CONTACT_INFO.clubName}
                </h2>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#cbb082]">
                  {CLUB_CONTACT_INFO.district}
                </p>
              </div>
            </div>
            <p className="text-sm text-[#f8f4ee]/80 leading-relaxed max-w-sm">
              Dedicated to uplifting the community of Balangoda through humanitarian service across
              healthcare, education, environmental preservation, and relief.
            </p>
            <p className="font-serif italic text-base text-[#cbb082]">
              &ldquo;{CLUB_CONTACT_INFO.motto}&rdquo;
            </p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-sans text-[11px] font-bold uppercase tracking-[0.18em] text-[#cbb082] mb-5">
              Navigation
            </h3>
            <ul className="space-y-2.5">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm text-[#f8f4ee]/80 hover:text-[#cbb082] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3 className="font-sans text-[11px] font-bold uppercase tracking-[0.18em] text-[#cbb082] mb-5">
              Secretariat
            </h3>
            <address className="not-italic space-y-3 text-sm text-[#f8f4ee]/80 leading-relaxed">
              <p>
                {CLUB_CONTACT_INFO.address}
                <br />
                {CLUB_CONTACT_INFO.city}, {CLUB_CONTACT_INFO.country}
              </p>
              <p>
                <a
                  href={`mailto:${CLUB_CONTACT_INFO.email}`}
                  className="text-[#cbb082] underline underline-offset-4 decoration-[#b08a4e]/60 hover:text-[#f8f4ee] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e]"
                  aria-label={`Send email to ${CLUB_CONTACT_INFO.email}`}
                >
                  {CLUB_CONTACT_INFO.email}
                </a>
              </p>
            </address>
          </div>

          <div className="lg:col-span-3 space-y-4">
            <h3 className="font-sans text-[11px] font-bold uppercase tracking-[0.18em] text-[#cbb082] mb-5">
              Service Pillars
            </h3>
            <ul className="space-y-1.5 text-sm text-[#f8f4ee]/80">
              <li>Vision &amp; Healthcare</li>
              <li>Youth Education &amp; Literacy</li>
              <li>Environmental Stewardship</li>
              <li>Hunger &amp; Poverty Relief</li>
            </ul>
            <div className="pt-2">
              <Link
                href="/volunteer"
                className="inline-flex items-center justify-center border border-[#b08a4e] bg-transparent px-5 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#f8f4ee] transition-colors hover:bg-[#b08a4e] hover:text-[#3e0f16] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e]"
              >
                Join as a Volunteer
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-14 pt-6 border-t border-[#f8f4ee]/15 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#f8f4ee]/65">
          <p>
            &copy; {currentYear} {CLUB_CONTACT_INFO.clubName}. All rights reserved.
          </p>
          <p className="text-center sm:text-right">
            Sabaragamuwa University of Sri Lanka &middot; IS5109 Community Project
          </p>
        </div>
      </div>
    </footer>
  );
}
