import React from 'react';
import Link from 'next/link';
import { resolveAboutViewModel } from '../../lib/about-contact.ts';
import type { ClubAboutInput } from '../../types/about-contact.ts';
import { VERIFIED_CLUB_ABOUT_CONTENT } from '../../data/club-about-contact.ts';

interface AboutContentProps {
  content?: ClubAboutInput;
}

export function AboutContent({ content = VERIFIED_CLUB_ABOUT_CONTENT }: AboutContentProps) {
  const model = resolveAboutViewModel(content);
  const hasCharterMetadata = Boolean(model.charterDate || model.charterPresident);

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-zinc-50/70 dark:bg-black text-zinc-900 dark:text-zinc-50">
      {/* Page Header / Hero */}
      <section
        aria-labelledby="about-heading"
        className="relative overflow-hidden bg-gradient-to-b from-blue-950 via-blue-900 to-blue-950 text-white py-12 sm:py-16 lg:py-20"
      >
        <div
          className="absolute inset-0 opacity-10 bg-[radial-gradient(#f59e0b_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            {(model.district || model.motto) && (
              <div className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-amber-500/15 px-3.5 py-1 text-xs font-bold text-amber-300 border border-amber-500/30 mb-4">
                {model.district && <span>{model.district}</span>}
                {model.district && model.motto && (
                  <span className="text-amber-500/70" aria-hidden="true">
                    •
                  </span>
                )}
                {model.motto && <span>Motto: &ldquo;{model.motto}&rdquo;</span>}
              </div>
            )}

            <h1
              id="about-heading"
              className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight"
            >
              About {model.clubName ?? 'Our Club'}
            </h1>

            {model.purpose && (
              <p className="mt-4 text-sm sm:text-base lg:text-lg text-zinc-200 leading-relaxed">
                {model.purpose}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Heritage & Operational Overview */}
      {(model.establishedSummary ||
        model.charterDistrict ||
        model.regionServed ||
        model.keyCommitments.length > 0 ||
        hasCharterMetadata ||
        model.extendedHistory) && (
        <section
          aria-labelledby="about-heritage-heading"
          className="py-12 sm:py-16 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
              <div className="lg:col-span-7 min-w-0 space-y-5">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Our Heritage &amp; Purpose
                </p>
                <h2
                  id="about-heritage-heading"
                  className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white"
                >
                  Who We Are
                </h2>

                {model.establishedSummary && (
                  <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {model.establishedSummary}
                  </p>
                )}

                {model.extendedHistory && (
                  <p className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {model.extendedHistory}
                  </p>
                )}

                {model.keyCommitments.length > 0 && (
                  <div className="pt-2">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-200 mb-3">
                      Core Operational Commitments
                    </h3>
                    <ul className="space-y-2.5">
                      {model.keyCommitments.map((commitment) => (
                        <li
                          key={commitment}
                          className="flex items-start gap-3 text-sm text-zinc-700 dark:text-zinc-300"
                        >
                          <span
                            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-blue-950 text-xs font-black mt-0.5"
                            aria-hidden="true"
                          >
                            ✓
                          </span>
                          <span className="min-w-0">{commitment}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <aside
                aria-labelledby="about-facts-heading"
                className="lg:col-span-5 min-w-0 rounded-2xl bg-blue-950 text-zinc-100 p-6 sm:p-8 shadow-lg border border-blue-900/60 dark:bg-zinc-900 dark:border-zinc-800 space-y-4"
              >
                <h3
                  id="about-facts-heading"
                  className="text-lg font-bold text-white tracking-tight"
                >
                  Club Profile
                </h3>

                <dl className="space-y-3 text-sm">
                  {model.charterDistrict && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                      <dt className="text-xs font-bold uppercase tracking-wider text-amber-400">
                        Chartered District
                      </dt>
                      <dd className="mt-1 text-white font-medium">{model.charterDistrict}</dd>
                    </div>
                  )}

                  {model.regionServed && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                      <dt className="text-xs font-bold uppercase tracking-wider text-amber-400">
                        Region Served
                      </dt>
                      <dd className="mt-1 text-white font-medium">{model.regionServed}</dd>
                    </div>
                  )}

                  {model.charterDate && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                      <dt className="text-xs font-bold uppercase tracking-wider text-amber-400">
                        Charter Date
                      </dt>
                      <dd className="mt-1 text-white font-medium">{model.charterDate}</dd>
                    </div>
                  )}

                  {model.charterPresident && (
                    <div className="rounded-xl bg-white/5 border border-white/10 p-3.5">
                      <dt className="text-xs font-bold uppercase tracking-wider text-amber-400">
                        Charter President
                      </dt>
                      <dd className="mt-1 text-white font-medium">{model.charterPresident}</dd>
                    </div>
                  )}
                </dl>

                <div className="pt-2 flex flex-col sm:flex-row lg:flex-col gap-3">
                  <Link
                    href="/board"
                    className="inline-flex items-center justify-center rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-blue-950 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 transition"
                  >
                    View Executive Board
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition"
                  >
                    Contact the Secretariat
                  </Link>
                </div>
              </aside>
            </div>
          </div>
        </section>
      )}

      {/* Mission & Vision */}
      {(model.mission || model.vision) && (
        <section
          aria-labelledby="about-mission-vision-heading"
          className="py-12 sm:py-16 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-black"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Guiding Principles
              </p>
              <h2
                id="about-mission-vision-heading"
                className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white"
              >
                Mission &amp; Vision
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8 items-stretch">
              {model.mission && (
                <article className="flex flex-col justify-between rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-sm border border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h3 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white mb-4">
                      Our Mission
                    </h3>
                    <blockquote className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed italic border-l-4 border-amber-500 pl-4 py-1">
                      &ldquo;{model.mission}&rdquo;
                    </blockquote>
                  </div>
                </article>
              )}

              {model.vision && (
                <article className="flex flex-col justify-between rounded-2xl bg-white dark:bg-zinc-900 p-6 sm:p-8 shadow-sm border border-zinc-200 dark:border-zinc-800">
                  <div>
                    <h3 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-white mb-4">
                      Our Vision
                    </h3>
                    <blockquote className="text-sm sm:text-base text-zinc-700 dark:text-zinc-300 leading-relaxed italic border-l-4 border-blue-900 dark:border-blue-500 pl-4 py-1">
                      &ldquo;{model.vision}&rdquo;
                    </blockquote>
                  </div>
                </article>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Humanitarian Service Pillars */}
      {model.servicePillars.length > 0 && (
        <section
          aria-labelledby="about-pillars-heading"
          className="py-12 sm:py-16 bg-white dark:bg-zinc-950"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-10">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                Areas of Service
              </p>
              <h2
                id="about-pillars-heading"
                className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-white"
              >
                Core Humanitarian Pillars
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
              {model.servicePillars.map((pillar) => (
                <article
                  key={pillar.id}
                  className="flex flex-col justify-between rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 min-w-0"
                >
                  <div>
                    <h3 className="text-lg font-bold text-zinc-900 dark:text-white">
                      {pillar.title}
                    </h3>
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {pillar.fullDescription}
                    </p>
                  </div>
                  <div className="mt-5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <Link
                      href={`/projects?category=${pillar.category}`}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-900 dark:text-amber-400 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 rounded-sm"
                    >
                      <span>View {pillar.title} Projects</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-4">
              <Link
                href="/projects"
                className="inline-flex items-center justify-center rounded-xl bg-blue-950 px-6 py-3 text-sm font-bold text-amber-400 hover:bg-blue-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-950 transition"
              >
                Browse All Projects
              </Link>
              <Link
                href="/volunteer"
                className="inline-flex items-center justify-center rounded-xl border border-zinc-300 dark:border-zinc-700 px-6 py-3 text-sm font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 transition"
              >
                Join as a Volunteer
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
