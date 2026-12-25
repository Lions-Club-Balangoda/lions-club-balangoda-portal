import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactInfoSection } from '../../components/contact/ContactInfoSection';
import { getVerifiedContactData } from '../../lib/about-contact';
import { CLUB_CONTACT_INFO } from '../../data/navigation';
import { InquiryForm } from '../../components/forms/InquiryForm';

export const metadata: Metadata = {
  title: 'Contact Us | Lions Club of Balangoda - District 306 Sri Lanka',
  description:
    'Verified secretariat address, official email, officer directory, and sponsorship inquiry form for Lions Club of Balangoda (District 306).',
};

export default function ContactPage() {
  const contactData = getVerifiedContactData();

  return (
    <div className="min-h-screen bg-zinc-50/70 dark:bg-black w-full max-w-full overflow-x-hidden">
      <ContactInfoSection data={contactData} />

      <section
        aria-label="Inquiry Form"
        className="mx-auto max-w-4xl w-full px-4 sm:px-6 lg:px-8 pb-16 space-y-6"
      >
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="text-sm text-zinc-600 dark:text-zinc-400">
            <p className="font-semibold text-zinc-900 dark:text-white">
              Direct Secretariat Email:{' '}
              <a
                href={`mailto:${CLUB_CONTACT_INFO.email}`}
                className="text-blue-900 dark:text-amber-400 hover:underline"
              >
                {CLUB_CONTACT_INFO.email}
              </a>
            </p>
            <p className="text-xs mt-1">
              Interested in joining hands-on community service camps? Use our volunteer intake.
            </p>
          </div>
          <Link
            href="/volunteer"
            className="inline-flex shrink-0 items-center justify-center rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-blue-950 hover:bg-amber-400 transition shadow-xs"
          >
            Go to Volunteer Registration
          </Link>
        </div>

        <InquiryForm />
      </section>
    </div>
  );
}
