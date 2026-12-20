import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactInfoSection } from '../../components/contact/ContactInfoSection.tsx';
import { VERIFIED_CLUB_CONTACT_INFO } from '../../data/club-about-contact.ts';
import { resolveContactViewModel } from '../../lib/about-contact.ts';

export const metadata: Metadata = {
  title: 'Contact Us | Lions Club of Balangoda',
  description:
    'Find verified contact details for the Lions Club of Balangoda (District 306, Sri Lanka) secretariat and explore ways to get involved.',
};

export default function ContactPage() {
  const model = resolveContactViewModel(VERIFIED_CLUB_CONTACT_INFO);

  return (
    <div className="min-h-screen bg-zinc-50/70 py-10 sm:py-12 px-4 sm:px-6 lg:px-8 font-sans dark:bg-black w-full max-w-full overflow-x-hidden">
      <div className="mx-auto max-w-7xl w-full">
        {/* Page Header */}
        <header className="mb-8 sm:mb-12 text-center sm:text-left">
          {model.district && (
            <div className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3.5 py-1 text-xs font-semibold text-blue-900 dark:bg-blue-950 dark:text-amber-300 mb-3 border border-blue-200 dark:border-blue-900">
              <span>{model.district}</span>
            </div>
          )}
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
            Contact the Secretariat
          </h1>
          <p className="mt-2.5 max-w-3xl text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Reach the {model.clubName ?? 'club'} for community questions, sponsorships,
            partnerships, and volunteer coordination.
          </p>
        </header>

        {/* Responsive Contact Grid — designed so LBW-52 InquiryForm mounts cleanly in the right column */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-5 min-w-0">
            <ContactInfoSection contact={VERIFIED_CLUB_CONTACT_INFO} />
          </aside>

          <div className="lg:col-span-7 min-w-0 space-y-6">
            <section
              aria-labelledby="ways-to-connect-heading"
              className="rounded-3xl bg-white p-6 sm:p-8 shadow-md border border-zinc-200/80 dark:bg-zinc-900 dark:border-zinc-800 space-y-5"
            >
              <h2
                id="ways-to-connect-heading"
                className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-white tracking-tight"
              >
                Ways to Connect
              </h2>

              {model.hasEmail && model.mailtoHref && model.email && (
                <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  For general questions, sponsorship proposals, or community partnerships, send a
                  message directly to{' '}
                  <a
                    href={model.mailtoHref}
                    className="font-semibold text-blue-900 dark:text-amber-400 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 rounded-sm break-all"
                  >
                    {model.email}
                  </a>
                  .
                </p>
              )}

              {(!model.hasPhone || !model.hasOfficeHours) && (
                <p className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 leading-relaxed">
                  Additional secretariat details (such as verified telephone and office hours) are
                  published only after official club approval.
                </p>
              )}

              <div className="flex flex-col sm:flex-row flex-wrap gap-3 pt-1">
                <Link
                  href="/volunteer"
                  className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-bold text-blue-950 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 transition shadow-xs"
                >
                  Volunteer Registration
                </Link>
                <Link
                  href="/board"
                  className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 transition"
                >
                  Executive Board Directory
                </Link>
                <Link
                  href="/about"
                  className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-zinc-300 dark:border-zinc-700 px-5 py-2.5 text-sm font-bold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500 transition"
                >
                  About the Club
                </Link>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
