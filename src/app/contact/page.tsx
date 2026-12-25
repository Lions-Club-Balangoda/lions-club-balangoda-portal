import React from 'react';
import type { Metadata } from 'next';
import { ContactInfoSection } from '../../components/contact/ContactInfoSection';
import { getVerifiedContactData } from '../../lib/about-contact';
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
        className="mx-auto max-w-4xl w-full px-4 sm:px-6 lg:px-8 pb-16"
      >
        <InquiryForm />
      </section>
    </div>
  );
}
