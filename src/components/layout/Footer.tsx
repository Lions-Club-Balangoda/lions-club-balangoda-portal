import React from 'react';
import Link from 'next/link';
import { NAV_ITEMS, CLUB_CONTACT_INFO } from '../../data/navigation';

export function Footer() {
  const currentYear = 2026;

  return (
    <footer
      role="contentinfo"
      className="w-full bg-white text-slate-700 border-t border-slate-200 dark:bg-[#0B1120] dark:text-slate-300 dark:border-slate-800 transition-colors"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 lg:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand Identity */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7A0000] ring-2 ring-[#F5B800] font-extrabold text-sm text-[#F5B800]"
                aria-hidden="true"
              >
                LC
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-[#7A0000] dark:text-white tracking-tight">
                  {CLUB_CONTACT_INFO.clubName}
                </h2>
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#9A6F00] dark:text-[#F5B800]">
                  {CLUB_CONTACT_INFO.district}
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Dedicated to uplifting the community of Balangoda through humanitarian service across
              healthcare, education, environmental preservation, and disaster relief.
            </p>
            <div className="inline-flex items-center rounded-full bg-[#7A0000]/8 px-3.5 py-1 text-xs font-bold text-[#7A0000] dark:bg-[#F5B800]/15 dark:text-[#F5B800]">
              Motto: &quot;{CLUB_CONTACT_INFO.motto}&quot;
            </div>
          </div>

          {/* Column 2: Quick Navigation */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#7A0000] dark:text-[#F5B800] mb-4">
              Navigation
            </h3>
            <ul className="space-y-2.5">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-sm font-medium text-slate-600 hover:text-[#7A0000] dark:text-slate-300 dark:hover:text-[#F5B800] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] rounded-sm"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 3: Secretariat Contact */}
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#7A0000] dark:text-[#F5B800] mb-4">
              Secretariat Contact
            </h3>
            <address className="not-italic space-y-3 text-sm text-slate-600 dark:text-slate-300">
              <div className="flex items-start gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B800] text-[#4A0000]"
                  aria-hidden="true"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
                    />
                  </svg>
                </span>
                <span className="leading-relaxed">
                  {CLUB_CONTACT_INFO.address}
                  <br />
                  {CLUB_CONTACT_INFO.city}, {CLUB_CONTACT_INFO.country}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B800] text-[#4A0000]"
                  aria-hidden="true"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2.2}
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                    />
                  </svg>
                </span>
                <a
                  href={`mailto:${CLUB_CONTACT_INFO.email}`}
                  className="font-semibold text-[#7A0000] hover:underline dark:text-[#F5B800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] rounded-sm"
                  aria-label={`Send email to ${CLUB_CONTACT_INFO.email}`}
                >
                  {CLUB_CONTACT_INFO.email}
                </a>
              </div>
            </address>
          </div>

          {/* Column 4: Get Involved */}
          <div className="space-y-4">
            <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#7A0000] dark:text-[#F5B800] mb-4">
              Service Pillars
            </h3>
            <ul className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Vision & Healthcare
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Youth Education & Literacy
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Environmental Stewardship
              </li>
              <li className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F5B800]" aria-hidden="true" />
                Hunger & Poverty Relief
              </li>
            </ul>
            <div className="pt-2">
              <Link
                href="/volunteer"
                className="inline-flex w-full items-center justify-center rounded-full bg-[#F5B800] px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#4A0000] transition-colors hover:bg-[#E0A800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800] shadow-sm"
              >
                Join as a Volunteer
              </Link>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>
            © {currentYear} {CLUB_CONTACT_INFO.clubName}. All rights reserved.
          </p>
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 font-semibold text-slate-700 dark:bg-white dark:text-slate-800">
            <span>Lions Clubs International</span>
            <span className="text-[#7A0000]" aria-hidden="true">
              •
            </span>
            <span>District 306</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
