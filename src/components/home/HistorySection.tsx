import React from 'react';
import Link from 'next/link';
import { CLUB_HISTORY } from '../../data/club-pillars';
import { CLUB_CONTACT_INFO } from '../../data/navigation';

export function HistorySection() {
  return (
    <section
      aria-labelledby="history-heading"
      className="py-20 sm:py-28 bg-[#fffdfa]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b08a4e]">
              Heritage &amp; Roots
            </p>
            <h2
              id="history-heading"
              className="font-serif text-3xl sm:text-4xl font-medium text-[#3e0f16] tracking-[-0.015em]"
            >
              The Story of Lions Club of Balangoda
            </h2>
            <div className="h-[2px] w-14 bg-[#b08a4e]" aria-hidden="true" />

            <p className="text-base sm:text-lg text-[#1f1a1b] leading-relaxed">
              {CLUB_HISTORY.establishedSummary}
            </p>

            <p className="text-sm sm:text-base text-[#5c5052] leading-relaxed">
              Serving the communities of{' '}
              <strong className="font-semibold text-[#1f1a1b]">{CLUB_HISTORY.regionServed}</strong>,
              our membership brings together civic leaders, doctors, educators, and neighbours
              committed to steady, accountable service.
            </p>

            <ul className="pt-2 space-y-3 border-t border-[#e2d8cb]">
              {CLUB_HISTORY.keyCommitments.map((commitment, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 text-sm text-[#1f1a1b] pt-2"
                >
                  <span className="font-serif text-xs text-[#b08a4e] mt-0.5">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>{commitment}</span>
                </li>
              ))}
            </ul>

            <div className="pt-6 flex flex-wrap gap-4 items-center">
              <Link
                href="/about"
                className="inline-flex items-center justify-center bg-[#5a1822] px-6 py-3 text-xs font-bold uppercase tracking-[0.12em] text-[#f8f4ee] transition-colors hover:bg-[#73212d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e]"
              >
                Read Full Charter History
              </Link>
              <Link
                href="/board"
                className="inline-flex items-center justify-center border border-[#5a1822] px-6 py-3 text-xs font-bold uppercase tracking-[0.12em] text-[#5a1822] transition-colors hover:bg-[#f2e8e9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b08a4e]"
              >
                Executive Board Directory
              </Link>
            </div>
          </div>

          <aside className="lg:col-span-5 bg-[#5a1822] text-[#f8f4ee] p-8 sm:p-10 border-t-4 border-[#b08a4e]">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#cbb082]">
              Charter Ledger
            </p>
            <h3 className="mt-2 font-serif text-2xl font-medium text-[#f8f4ee]">
              {CLUB_CONTACT_INFO.clubName}
            </h3>

            <dl className="mt-8 divide-y divide-[#f8f4ee]/15 text-sm">
              <div className="py-4">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#cbb082]">
                  Chartered District
                </dt>
                <dd className="mt-1 font-medium text-[#f8f4ee]">{CLUB_HISTORY.charterDistrict}</dd>
              </div>
              <div className="py-4">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#cbb082]">
                  Region Served
                </dt>
                <dd className="mt-1 font-medium text-[#f8f4ee]">{CLUB_HISTORY.regionServed}</dd>
              </div>
              <div className="py-4">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#cbb082]">
                  Affiliation
                </dt>
                <dd className="mt-1 text-[#f8f4ee]/85 leading-relaxed">
                  Lions Clubs International &mdash; 1.4 million members across 200+ countries.
                </dd>
              </div>
              <div className="pt-4">
                <dt className="text-[11px] uppercase tracking-[0.14em] text-[#cbb082]">
                  Motto
                </dt>
                <dd className="mt-1 font-serif italic text-xl text-[#f8f4ee]">
                  &ldquo;{CLUB_CONTACT_INFO.motto}&rdquo;
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </section>
  );
}
