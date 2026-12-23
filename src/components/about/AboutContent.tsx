import React from 'react';
import Link from 'next/link';
import type { VerifiedAboutData } from '../../types/about-contact';

interface AboutContentProps {
  data: VerifiedAboutData;
}

export function AboutContent({ data }: AboutContentProps) {
  const { charter, missionVision, pillars, impactMetrics, officers } = data;

  return (
    <div className="flex flex-col flex-1 w-full bg-white dark:bg-black text-zinc-900 dark:text-zinc-50 overflow-x-hidden">
      {/* Hero Banner */}
      <section
        aria-labelledby="about-hero-heading"
        className="relative bg-gradient-to-br from-blue-950 via-blue-900 to-blue-950 text-white py-16 sm:py-24 border-b border-blue-800/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-400/30 px-3.5 py-1 text-xs font-bold text-amber-300">
              <span>🦁</span>
              <span>{charter.district}</span>
            </div>

            <h1
              id="about-hero-heading"
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-tight"
            >
              About {charter.clubName}
            </h1>

            <p className="text-base sm:text-lg text-zinc-200 leading-relaxed">
              {charter.establishedSummary}
            </p>

            <div className="pt-2 flex flex-wrap gap-3">
              <Link
                href="/projects"
                className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-blue-950 hover:bg-amber-400 transition-colors shadow-sm"
              >
                Explore Our Projects
              </Link>
              <Link
                href="/volunteer"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 bg-white/10 px-5 py-2.5 text-sm font-bold text-white hover:bg-white/20 transition-colors"
              >
                Join as a Volunteer
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Mission, Vision & Purpose */}
      <section
        aria-labelledby="about-mission-heading"
        className="py-14 sm:py-20 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <span className="text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-amber-400">
              Motto: &quot;{missionVision.motto}&quot;
            </span>
            <h2
              id="about-mission-heading"
              className="mt-2 text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight"
            >
              Mission, Vision &amp; Humanitarian Purpose
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <article className="rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-7 border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wider text-blue-950 dark:text-amber-400 mb-3">
                Our Mission
              </h3>
              <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {missionVision.mission}
              </p>
            </article>

            <article className="rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-7 border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wider text-blue-950 dark:text-amber-400 mb-3">
                Our Vision
              </h3>
              <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {missionVision.vision}
              </p>
            </article>

            <article className="rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-7 border border-zinc-200 dark:border-zinc-800 shadow-sm">
              <h3 className="text-sm font-bold uppercase tracking-wider text-blue-950 dark:text-amber-400 mb-3">
                Community Purpose
              </h3>
              <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                {missionVision.purpose}
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Charter Commitments & Impact */}
      <section aria-labelledby="about-charter-heading" className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-7 space-y-6">
            <h2
              id="about-charter-heading"
              className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight"
            >
              Charter Commitments &amp; Regional Scope
            </h2>

            <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Our service footprint encompasses{' '}
              <strong className="text-zinc-900 dark:text-zinc-100">{charter.regionServed}</strong>.{' '}
              {charter.globalAffiliation}
            </p>

            <ul className="space-y-3">
              {charter.keyCommitments.map((commitment) => (
                <li
                  key={commitment}
                  className="flex items-start gap-3 rounded-xl bg-zinc-50 dark:bg-zinc-900 p-4 border border-zinc-200/80 dark:border-zinc-800"
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-blue-950 text-xs font-black"
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {commitment}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {/* Impact Snapshot */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl bg-blue-950 text-white p-6 sm:p-8 border border-blue-900 shadow-lg">
              <h3 className="text-base font-bold text-amber-400 uppercase tracking-wider mb-5">
                Verified Community Impact
              </h3>
              <div className="grid grid-cols-2 gap-4">
                {impactMetrics.map((metric) => (
                  <div
                    key={metric.key}
                    className="rounded-xl bg-white/5 border border-white/10 p-4"
                  >
                    <p className="text-xl sm:text-2xl font-extrabold text-amber-400">
                      {metric.formattedValue}
                    </p>
                    <p className="mt-1 text-xs font-semibold text-zinc-200">{metric.label}</p>
                  </div>
                ))}
              </div>
              <div className="mt-6 pt-5 border-t border-blue-800/80 flex items-center justify-between gap-3">
                <span className="text-xs text-zinc-300">
                  Motto: &quot;{charter.motto}&quot;
                </span>
                <Link
                  href="/contact"
                  className="text-xs font-bold text-amber-400 hover:text-amber-300 hover:underline"
                >
                  Contact Secretariat →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Four Humanitarian Service Pillars */}
      <section
        aria-labelledby="about-pillars-heading"
        className="py-14 sm:py-20 bg-zinc-50 dark:bg-zinc-950 border-t border-b border-zinc-200 dark:border-zinc-800"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2
              id="about-pillars-heading"
              className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight"
            >
              Four Core Humanitarian Pillars
            </h2>
            <p className="mt-2 text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
              Every project executed by Lions Club of Balangoda aligns with four core service
              disciplines.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {pillars.map((pillar) => (
              <article
                key={pillar.id}
                className="rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-7 border border-zinc-200 dark:border-zinc-800 shadow-sm flex flex-col justify-between gap-4"
              >
                <div>
                  <span className="inline-block rounded-full bg-blue-50 dark:bg-blue-950/60 px-3 py-1 text-xs font-bold text-blue-900 dark:text-amber-400 mb-3">
                    {pillar.category}
                  </span>
                  <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                    {pillar.title}
                  </h3>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {pillar.fullDescription}
                  </p>
                </div>
                <p className="text-xs font-semibold text-blue-950 dark:text-amber-400 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  {pillar.impactHighlight}
                </p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* Verified Executive Leadership Summary */}
      <section aria-labelledby="about-leadership-heading" className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2
                id="about-leadership-heading"
                className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight"
              >
                Verified Club Leadership
              </h2>
              <p className="mt-2 text-sm sm:text-base text-zinc-600 dark:text-zinc-400">
                Active executive committee officers steering club governance and service delivery.
              </p>
            </div>
            <Link
              href="/board"
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-xs sm:text-sm font-bold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors self-start sm:self-auto"
            >
              <span>Full Board Directory</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {officers.map((officer) => (
              <article
                key={officer.id}
                className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-5 border border-zinc-200 dark:border-zinc-800"
              >
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  {officer.designation}
                </p>
                <h3 className="mt-1.5 text-base font-bold text-zinc-900 dark:text-white">
                  {officer.displayName}
                </h3>
                {officer.contactEmail && (
                  <a
                    href={`mailto:${officer.contactEmail}`}
                    className="mt-3 inline-block text-xs font-medium text-blue-900 dark:text-amber-300 hover:underline break-all"
                  >
                    {officer.contactEmail}
                  </a>
                )}
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
