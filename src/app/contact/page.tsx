import React from 'react';
import type { Metadata } from 'next';
import { ContactInfoSection } from '../../components/contact/ContactInfoSection';
import { getVerifiedContactData } from '../../lib/about-contact';

export const metadata: Metadata = {
  title: 'Contact Us | Lions Club of Balangoda - District 306 Sri Lanka',
  description:
    'Verified secretariat address, official email, officer directory, and sponsorship coordination for Lions Club of Balangoda (District 306).',
};

export default function ContactPage() {
  const contactData = getVerifiedContactData();
  return <ContactInfoSection data={contactData} />;
}
