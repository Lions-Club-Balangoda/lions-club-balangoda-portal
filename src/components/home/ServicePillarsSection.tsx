import React from 'react';
import Link from 'next/link';
import { SERVICE_PILLARS } from '../../data/club-pillars';
import type { ServicePillar } from '../../types/homepage';

function PillarCard({ pillar, index }: { pillar: ServicePillar; index: number }) {
  const num = String(index + 1).padStart(2, '0');

  return (
    <article
      aria-labelledby={`pillar-title-${pillar.id}`}
      className="flex flex-col justify-between bg-[#fffdfa] border border-[#e2d8cb] p-7 transition-colors hover:border-[#b08a4e]"
    >
      <div>
        <div className="flex items-center justify-between pb-4 mb-5 border-b border-[#e2d8cb]">
          <span className="font-serif text-2xl font-medium text-[#b08a4e]">{num}</span>
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[#5a1822]">
            {pillar.category.replace('_', ' ')}
          </span>
        </div>

        <h3
          id={`pillar-title-${pillar.id}`}
          className="font-serif text-2xl font-medium text-[#3e0f16] tracking-[-0.01em] leading-snug"
        >
          {pillar.title}
        </h3>

        <p className="mt-3 text-sm text-[#5c5052] leading-relaxed">
          {pillar.shortDescription}
        </p>

        <ul className="mt-6 space-y-2 text-sm text-[#1f1a1b]">
          {pillar.keyInitiatives.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2.5">
              <span className="mt-2 h-1 w-1 shrink-0 bg-[#b08a4e]" aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-8 pt-5 border-t border-[#e2d8cb] space-y-4">
        <p className="text-xs italic font-serif text-[#5a1822] leading-relaxed">
          {pillar.impactHighlight}
        </p>

        <Link
          href={`/projects?category=${pillar.category}`}
          className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-[#5a1822] hover:text-[#3e0f16] border-b border-[#b08a4e] pb-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#b08a4e]"
        >
          <span>View Projects</span>
          <span aria-hidden="true">&rarr;</span>
        </Link>
      </div>
    </article>
  );
}

export function ServicePillarsSection() {
  return (
    <section
      aria-labelledby="service-pillars-heading"
      className="py-20 sm:py-28 bg-[#fffdfa] border-b border-[#e2d8cb]"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-14">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b08a4e]">
            Lions International Global Causes
          </p>
          <h2
            id="service-pillars-heading"
            className="mt-2 font-serif text-3xl sm:text-4xl font-medium text-[#3e0f16] tracking-[-0.015em]"
          >
            Humanitarian Service Pillars
          </h2>
          <div className="mt-4 h-[2px] w-14 bg-[#b08a4e]" aria-hidden="true" />
          <p className="mt-5 text-sm sm:text-base text-[#5c5052] leading-relaxed">
            Our initiatives address enduring community priorities across four foundational pillars,
            tailored to the people of Balangoda.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
          {SERVICE_PILLARS.map((pillar, idx) => (
            <PillarCard key={pillar.id} pillar={pillar} index={idx} />
          ))}
        </div>
      </div>
    </section>
  );
}
