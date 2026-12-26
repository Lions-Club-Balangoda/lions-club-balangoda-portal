import React from 'react';
import { CLUB_MISSION_VISION } from '../../data/club-pillars';
import type { SiteContentMap } from '../../lib/site-content-defaults';

export interface MissionVisionSectionProps {
  content?: Partial<SiteContentMap>;
}

export function MissionVisionSection({ content }: MissionVisionSectionProps) {
  const mission = content?.about_mission || CLUB_MISSION_VISION.mission;
  const missionNote =
    content?.about_mission_note ||
    'Empowerment through direct humanitarian action across Balangoda, uniting volunteers, medical professionals, and educators.';
  const vision = content?.about_vision || CLUB_MISSION_VISION.vision;
  const visionNote =
    content?.about_vision_note ||
    'A resilient, healthy, and educated community where every child and elder is supported with dignity.';
  const eyebrow = content?.about_eyebrow || 'Discovery & Impact';
  const headingPrefix = content?.about_heading_prefix || 'Our Journey Through';
  const headingAccent = content?.about_heading_accent || 'Collective Service';
  const quote =
    content?.about_quote ||
    'Guided by over a century of Lions Clubs International service and firmly rooted in the immediate humanitarian priorities of the Balangoda region in District 306.';

  return (
    <section
      aria-labelledby="mission-vision-heading"
      className="py-20 sm:py-24 bg-[#F8FAFC] dark:bg-[#0B1120] border-b border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <div className="lg:col-span-6 space-y-6">
            <div className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#0F172A] p-8 sm:p-10 shadow-md border border-slate-200/80 dark:border-slate-800">
              <div
                className="pointer-events-none absolute -right-12 -bottom-12 h-36 w-36 rounded-full bg-[#7A0000]/6 dark:bg-[#F5B800]/10"
                aria-hidden="true"
              />
              <span className="inline-flex items-center rounded-full bg-[#7A0000] px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-white">
                Our Mission
              </span>
              <blockquote className="relative mt-5 text-base sm:text-lg font-medium text-slate-800 dark:text-slate-100 leading-relaxed">
                &ldquo;{mission}&rdquo;
              </blockquote>
              <p className="relative mt-4 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {missionNote}
              </p>
            </div>

            <div className="relative overflow-hidden rounded-3xl bg-[#141414] dark:bg-[#1E293B] p-8 sm:p-10 shadow-lg border border-black/10 dark:border-slate-700 text-white">
              <div
                className="pointer-events-none absolute -right-10 -bottom-10 h-36 w-36 rounded-full bg-[#F5B800]/15"
                aria-hidden="true"
              />
              <span className="inline-flex items-center rounded-full bg-[#F5B800] px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#4A0000]">
                Our Vision
              </span>
              <blockquote className="relative mt-5 text-base sm:text-lg font-medium text-white leading-relaxed">
                &ldquo;{vision}&rdquo;
              </blockquote>
              <p className="relative mt-4 text-sm text-slate-300 leading-relaxed">
                {visionNote}
              </p>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#9A6F00] dark:text-[#F5B800]">
              {eyebrow}
            </p>
            <h2
              id="mission-vision-heading"
              className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-[1.12] text-slate-900 dark:text-white"
            >
              {headingPrefix}{' '}
              <span className="italic text-[#7A0000] dark:text-[#F5B800]">{headingAccent}</span>
            </h2>
            <div className="h-1 w-14 rounded-full bg-[#F5B800]" aria-hidden="true" />

            <p className="border-l-2 border-[#F5B800] pl-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed italic">
              {quote}
            </p>

            <div className="grid grid-cols-3 gap-4 pt-4">
              {[
                { label: 'Leadership', desc: 'Civic integrity' },
                { label: 'Service', desc: 'Direct action' },
                { label: 'Community', desc: 'Lasting care' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4 text-center shadow-sm"
                >
                  <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl bg-[#7A0000]/10 dark:bg-[#F5B800]/15 text-[#7A0000] dark:text-[#F5B800] font-extrabold text-sm">
                    {item.label.slice(0, 1)}
                  </div>
                  <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-900 dark:text-white">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
