import React from 'react';
import Link from 'next/link';
import { CLUB_HISTORY } from '../../data/club-pillars';
import { CLUB_CONTACT_INFO } from '../../data/navigation';
import type { SiteContentMap } from '../../lib/site-content-defaults';

export interface HistorySectionProps {
  content?: Partial<SiteContentMap>;
}

export function HistorySection({ content }: HistorySectionProps) {
  const heading = content?.heritage_heading || 'The Story of Lions Club of Balangoda';
  const summary = content?.heritage_summary || CLUB_HISTORY.establishedSummary;
  const region = content?.heritage_region || CLUB_HISTORY.regionServed;
  const clubName = content?.club_name || CLUB_CONTACT_INFO.clubName;

  return (
    <section aria-labelledby="history-heading" className="py-20 sm:py-24 bg-[#7A0000] text-white">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#F5B800]">
              Our Heritage &amp; Roots
            </p>
            <h2
              id="history-heading"
              className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight"
            >
              {heading}
            </h2>
            <div className="h-1 w-14 rounded-full bg-[#F5B800]" aria-hidden="true" />

            <p className="text-base sm:text-lg text-white/95 leading-relaxed">{summary}</p>

            <p className="text-sm sm:text-base text-white/80 leading-relaxed">
              Serving the diverse communities of <strong className="text-white">{region}</strong>,
              our members include civic leaders, healthcare professionals, business founders, and
              educators dedicated to lasting local impact.
            </p>

            <ul className="space-y-3 pt-2">
              {CLUB_HISTORY.keyCommitments.map((commitment, index) => (
                <li key={index} className="flex items-start gap-3 text-sm text-white/90">
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#F5B800] text-[#4A0000] text-[11px] font-black mt-0.5"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span>{commitment}</span>
                </li>
              ))}
            </ul>

            <div className="pt-4 flex flex-wrap gap-4 items-center">
              <Link
                href="/about"
                className="inline-flex items-center gap-2 rounded-full bg-[#F5B800] px-7 py-3 text-sm font-extrabold text-[#4A0000] transition-colors hover:bg-[#E0A800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800]"
              >
                <span>Read Our Full Story</span>
                <span aria-hidden="true">→</span>
              </Link>
              <Link
                href="/board"
                className="inline-flex items-center gap-2 rounded-full border border-white/40 px-7 py-3 text-sm font-bold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <span>Meet Our Leadership</span>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white dark:bg-[#0F172A] text-slate-900 dark:text-white p-8 sm:p-10 shadow-2xl">
              <div className="flex items-center gap-3 mb-6">
                <span
                  className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#7A0000] ring-2 ring-[#F5B800] font-extrabold text-base text-[#F5B800]"
                  aria-hidden="true"
                >
                  LC
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-[#7A0000] dark:text-white">
                    {clubName}
                  </h3>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#9A6F00] dark:text-[#F5B800]">
                    {CLUB_HISTORY.charterDistrict}
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-sm">
                <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-800/80 p-4 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:text-[#F5B800] block mb-1">
                    Chartered District
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {CLUB_HISTORY.charterDistrict}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-800/80 p-4 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:text-[#F5B800] block mb-1">
                    Geographic Focus
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white">{region}</p>
                </div>

                <div className="rounded-2xl bg-[#F8FAFC] dark:bg-slate-800/80 p-4 border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:text-[#F5B800] block mb-1">
                    Global Affiliation
                  </span>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    Lions Clubs International — Over 1.4 million members in 200+ countries
                    worldwide.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
