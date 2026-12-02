import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { CLUB_CONTACT_INFO } from '../../data/navigation.ts';
import { InquiryForm } from '../../components/forms/InquiryForm.tsx';

export const metadata: Metadata = {
  title: 'Contact Us | Lions Club of Balangoda',
  description:
    'Send a general inquiry or sponsorship proposal to the Lions Club of Balangoda (District 306, Sri Lanka).',
};

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-zinc-50/70 py-10 px-4 sm:px-6 lg:px-8 font-sans dark:bg-black w-full max-w-full overflow-x-hidden">
      <div className="mx-auto max-w-7xl w-full">
        {/* Page Header */}
        <header className="mb-8 sm:mb-12 text-center sm:text-left">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3.5 py-1 text-xs font-semibold text-blue-900 dark:bg-blue-950 dark:text-amber-300 mb-3 border border-blue-200 dark:border-blue-900">
            <span>{CLUB_CONTACT_INFO.district}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">
            Contact &amp; Sponsorship Inquiries
          </h1>
          <p className="mt-2.5 max-w-3xl text-sm sm:text-base text-zinc-600 dark:text-zinc-400 leading-relaxed">
            Reach the {CLUB_CONTACT_INFO.clubName} secretariat with community questions, corporate
            sponsorship proposals, partnership requests, or feedback.
          </p>
        </header>

        {/* Responsive Contact Details + Inquiry Form Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Verified Secretariat Contact Column */}
          <aside className="lg:col-span-5 space-y-6">
            <section
              aria-labelledby="secretariat-heading"
              className="rounded-3xl bg-blue-950 text-zinc-100 p-6 sm:p-8 shadow-xl border border-blue-900/60 dark:bg-zinc-900 dark:border-zinc-800"
            >
              <span className="inline-block rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 border border-amber-500/30 mb-3">
                Motto: &ldquo;{CLUB_CONTACT_INFO.motto}&rdquo;
              </span>
              <h2
                id="secretariat-heading"
                className="text-xl sm:text-2xl font-extrabold text-white tracking-tight"
              >
                {CLUB_CONTACT_INFO.clubName}
              </h2>
              <p className="mt-1.5 text-sm text-zinc-300">{CLUB_CONTACT_INFO.district}</p>

              <address className="not-italic mt-6 space-y-4 text-sm text-zinc-200">
                <div className="flex items-start gap-3">
                  <svg
                    className="h-5 w-5 text-amber-400 shrink-0 mt-0.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                    aria-hidden="true"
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
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Secretariat Address
                    </p>
                    <p className="mt-0.5 leading-relaxed">
                      {CLUB_CONTACT_INFO.address}
                      <br />
                      {CLUB_CONTACT_INFO.city}, {CLUB_CONTACT_INFO.country}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <svg
                    className="h-5 w-5 text-amber-400 shrink-0 mt-0.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    strokeWidth={2}
                    stroke="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"
                    />
                  </svg>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                      Official Email
                    </p>
                    <a
                      href={`mailto:${CLUB_CONTACT_INFO.email}`}
                      className="mt-0.5 inline-block text-amber-300 hover:text-amber-200 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-sm break-all"
                    >
                      {CLUB_CONTACT_INFO.email}
                    </a>
                  </div>
                </div>
              </address>
            </section>

            {/* Sponsorship & Volunteer Guidance Card */}
            <section
              aria-labelledby="ways-to-connect-heading"
              className="rounded-3xl bg-white p-6 sm:p-7 shadow-md border border-zinc-200/80 dark:bg-zinc-900 dark:border-zinc-800 space-y-4"
            >
              <h2
                id="ways-to-connect-heading"
                className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white"
              >
                Partnering or Volunteering?
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Sponsors and community partners can choose <strong>Sponsorship</strong> or{' '}
                <strong>Partnership</strong> in the inquiry form to connect directly with our
                administrators.
              </p>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Interested in joining hands-on community service camps? Use our dedicated volunteer
                registration intake.
              </p>
              <Link
                href="/volunteer"
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-blue-950 hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 transition shadow-xs"
              >
                Go to Volunteer Registration
              </Link>
            </section>
          </aside>

          {/* Inquiry Form Column */}
          <section aria-label="Inquiry Form" className="lg:col-span-7 min-w-0">
            <InquiryForm />
          </section>
        </div>
      </div>
    </div>
  );
}
