import React from 'react';
import Link from 'next/link';
import { SERVICE_PILLARS } from '../../data/club-pillars';
import type { ServicePillar } from '../../types/homepage';

const CATEGORY_LABELS: Record<ServicePillar['category'], string> = {
  HEALTHCARE: 'Healthcare & Vision',
  EDUCATION: 'Education & Youth',
  ENVIRONMENT: 'Environment & Climate',
  RELIEF: 'Hunger & Relief',
};

function PillarCard({ pillar, index }: { pillar: ServicePillar; index: number }) {
  const categoryLabel = CATEGORY_LABELS[pillar.category];

  return (
    <article
      aria-labelledby={`pillar-title-${pillar.id}`}
      className="flex flex-col justify-between rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 sm:p-7 shadow-sm transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5"
    >
      <div>
        <div className="flex items-center justify-between gap-3 mb-5">
          <span className="inline-flex items-center rounded-full bg-[#7A0000]/8 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:bg-[#F5B800]/15 dark:text-[#F5B800]">
            {categoryLabel}
          </span>
          <span className="text-sm font-extrabold tabular-nums text-[#9A6F00] dark:text-[#F5B800]">
            0{index + 1}
          </span>
        </div>

        <h3
          id={`pillar-title-${pillar.id}`}
          className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight"
        >
          {pillar.title}
        </h3>

        <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {pillar.shortDescription}
        </p>

        <div className="mt-5">
          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A0000] dark:text-[#F5B800] mb-2.5">
            Key Initiatives
          </h4>
          <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {pillar.keyInitiatives.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F5B800]"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="mt-7 pt-5 border-t border-slate-100 dark:border-slate-800">
        <p className="mb-4 text-xs font-semibold text-slate-700 dark:text-slate-300 bg-[#F8FAFC] dark:bg-slate-800/70 rounded-xl px-3.5 py-2.5">
          {pillar.impactHighlight}
        </p>

        <Link
          href={`/projects?category=${pillar.category}`}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#7A0000] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#5C0000] dark:bg-[#F5B800] dark:text-[#4A0000] dark:hover:bg-[#E0A800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5B800]"
        >
          <span>View Projects</span>
          <svg
            className="h-3.5 w-3.5"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth={2.5}
            stroke="currentColor"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
          </svg>
        </Link>
      </div>
    </article>
  );
}

export function ServicePillarsSection() {
  return (
    <section
      aria-labelledby="service-pillars-heading"
      className="py-20 sm:py-24 bg-white dark:bg-[#0B1120] transition-colors"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2
            id="service-pillars-heading"
            className="text-3xl sm:text-4xl font-extrabold text-[#7A0000] dark:text-white tracking-tight"
          >
            Our Service Pillars
          </h2>
          <div className="mx-auto mt-3 h-1 w-14 rounded-full bg-[#F5B800]" aria-hidden="true" />
          <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Our initiatives address critical community needs across four core causes established by
            Lions Clubs International and tailored to the Balangoda region.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
          {SERVICE_PILLARS.map((pillar, index) => (
            <PillarCard key={pillar.id} pillar={pillar} index={index} />
          ))}
        </div>
      </div>
    </section>
  );
}
