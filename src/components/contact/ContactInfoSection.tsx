'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import type { VerifiedContactData } from '../../types/about-contact';
import {
  buildGoogleMapsSearchUrl,
  buildMailtoHref,
} from '../../lib/about-contact';

interface ContactInfoSectionProps {
  data: VerifiedContactData;
}

const INQUIRY_TOPICS = [
  'General Club Inquiry',
  'Sponsorship & Community Partnership',
  'Medical Camp / Community Assistance Request',
  'Volunteer & Membership Inquiry',
] as const;

export function ContactInfoSection({ data }: ContactInfoSectionProps) {
  const { secretariat, officers, channels, donationGuidance } = data;
  const [selectedTopic, setSelectedTopic] = useState<string>(INQUIRY_TOPICS[0]);
  const [copiedEmail, setCopiedEmail] = useState(false);

  const mapsUrl = buildGoogleMapsSearchUrl(secretariat.mapSearchQuery);
  const directMailtoUrl = buildMailtoHref(secretariat.email, selectedTopic);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(secretariat.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      setCopiedEmail(false);
    }
  };

  return (
    <div className="flex flex-col flex-1 w-full bg-white dark:bg-black text-zinc-900 dark:text-zinc-50 overflow-x-hidden">
      {/* Hero Banner */}
      <section
        aria-labelledby="contact-hero-heading"
        className="bg-gradient-to-br from-blue-950 via-blue-900 to-blue-950 text-white py-14 sm:py-20 border-b border-blue-800/60"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-400/30 px-3.5 py-1 text-xs font-bold text-amber-300">
              <span>📍</span>
              <span>Balangoda Secretariat • District 306</span>
            </div>

            <h1
              id="contact-hero-heading"
              className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white"
            >
              Contact Lions Club of Balangoda
            </h1>

            <p className="text-base sm:text-lg text-zinc-200 leading-relaxed">
              Reach our club secretariat for humanitarian partnerships, community assistance
              requests, sponsorships, or volunteer coordination across Balangoda and the
              Sabaragamuwa region.
            </p>
          </div>
        </div>
      </section>

      {/* Primary Contact Details & Quick Correspondence */}
      <section aria-labelledby="secretariat-heading" className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Verified Secretariat Card */}
          <div className="lg:col-span-7 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 space-y-6">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-900 dark:text-amber-400">
                Verified Club Secretariat
              </span>
              <h2
                id="secretariat-heading"
                className="mt-1 text-2xl font-extrabold text-zinc-900 dark:text-white"
              >
                {secretariat.officeName}
              </h2>
            </div>

            <address className="not-italic grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm text-zinc-700 dark:text-zinc-300">
              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Physical Address
                </p>
                <p className="font-medium text-zinc-900 dark:text-zinc-100">
                  {secretariat.addressLine}
                </p>
                <p>
                  {secretariat.city}, {secretariat.country}
                </p>
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 pt-1 text-xs font-bold text-blue-900 dark:text-amber-400 hover:underline"
                >
                  <span>View Balangoda on Google Maps</span>
                  <span aria-hidden="true">↗</span>
                </a>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Official Email
                </p>
                <p>
                  <a
                    href={buildMailtoHref(secretariat.email)}
                    className="font-bold text-blue-950 dark:text-amber-300 hover:underline break-all"
                  >
                    {secretariat.email}
                  </a>
                </p>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                >
                  {copiedEmail ? '✓ Email Copied' : 'Copy Official Email'}
                </button>
              </div>
            </address>

            <div className="pt-5 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Service Region
                </p>
                <p className="text-zinc-700 dark:text-zinc-300">{secretariat.serviceRegion}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Meeting &amp; Correspondence
                </p>
                <p className="text-zinc-700 dark:text-zinc-300">{secretariat.meetingSchedule}</p>
              </div>
            </div>
          </div>

          {/* Right: Direct Inquiry Launcher */}
          <div className="lg:col-span-5 rounded-2xl bg-blue-950 text-white p-6 sm:p-8 border border-blue-900 shadow-lg space-y-5">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Direct Secretariat Inquiry
              </span>
              <h2 className="mt-1 text-xl font-extrabold text-white">
                Send an Official Inquiry
              </h2>
              <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                Select an inquiry topic below to open a pre-addressed email to the Club Secretary at{' '}
                <span className="font-semibold text-amber-300">{secretariat.email}</span>.
              </p>
            </div>

            <div className="space-y-2">
              <label
                htmlFor="inquiry-topic-select"
                className="block text-xs font-bold uppercase tracking-wider text-amber-300"
              >
                Inquiry Subject
              </label>
              <select
                id="inquiry-topic-select"
                value={selectedTopic}
                onChange={(e) => setSelectedTopic(e.target.value)}
                className="w-full rounded-xl border border-blue-800 bg-blue-900/70 px-4 py-2.5 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                {INQUIRY_TOPICS.map((topic) => (
                  <option key={topic} value={topic}>
                    {topic}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <a
                href={directMailtoUrl}
                className="inline-flex flex-1 items-center justify-center rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-blue-950 hover:bg-amber-400 transition-colors shadow-sm"
              >
                Compose Email to Secretariat
              </a>
              <Link
                href="/volunteer"
                className="inline-flex items-center justify-center rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white hover:bg-white/20 transition-colors"
              >
                Volunteer Form
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Sponsorship & Donation Coordination */}
      <section
        aria-labelledby="donation-guidance-heading"
        className="py-10 sm:py-12 bg-zinc-50 dark:bg-zinc-950 border-t border-b border-zinc-200 dark:border-zinc-800"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2 max-w-3xl">
              <span className="inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-700 dark:text-amber-300">
                Financial Governance &amp; Transparency
              </span>
              <h2
                id="donation-guidance-heading"
                className="text-xl sm:text-2xl font-extrabold text-zinc-900 dark:text-white"
              >
                {donationGuidance.title}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                {donationGuidance.summary}
              </p>
              <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Designated Officer: {donationGuidance.treasurerLabel}
              </p>
            </div>

            <a
              href={buildMailtoHref(
                donationGuidance.contactEmail,
                'Sponsorship & Donation Coordination - Lions Club of Balangoda'
              )}
              className="inline-flex shrink-0 items-center justify-center rounded-xl bg-blue-950 px-5 py-3 text-sm font-bold text-amber-400 hover:bg-blue-900 transition-colors"
            >
              Request Sponsorship Details
            </a>
          </div>
        </div>
      </section>

      {/* Engagement Channels & Verified Officers */}
      <section aria-labelledby="channels-heading" className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-14">
          <div>
            <h2
              id="channels-heading"
              className="text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-6"
            >
              Public Engagement Channels
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {channels.map((channel) => {
                const isExternalMail = channel.kind === 'EMAIL';
                return (
                  <article
                    key={channel.id}
                    className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 p-5 border border-zinc-200 dark:border-zinc-800 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <h3 className="text-base font-bold text-zinc-900 dark:text-white">
                        {channel.title}
                      </h3>
                      <p className="mt-2 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                        {channel.description}
                      </p>
                    </div>
                    {isExternalMail ? (
                      <a
                        href={channel.href}
                        className="text-xs font-bold text-blue-900 dark:text-amber-400 hover:underline break-all"
                      >
                        {channel.ctaLabel} →
                      </a>
                    ) : (
                      <Link
                        href={channel.href}
                        className="text-xs font-bold text-blue-900 dark:text-amber-400 hover:underline"
                      >
                        {channel.ctaLabel} →
                      </Link>
                    )}
                  </article>
                );
              })}
            </div>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-6">
              Verified Club Officers
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {officers.map((officer) => (
                <article
                  key={officer.id}
                  className="rounded-2xl bg-white dark:bg-zinc-900 p-5 border border-zinc-200 dark:border-zinc-800 shadow-sm"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                    {officer.designation}
                  </p>
                  <h3 className="mt-1 text-base font-bold text-zinc-900 dark:text-white">
                    {officer.displayName}
                  </h3>
                  {officer.contactEmail ? (
                    <a
                      href={buildMailtoHref(officer.contactEmail)}
                      className="mt-3 inline-block text-xs font-medium text-blue-900 dark:text-amber-300 hover:underline break-all"
                    >
                      {officer.contactEmail}
                    </a>
                  ) : (
                    <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                      Contact via Club Secretariat
                    </p>
                  )}
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
