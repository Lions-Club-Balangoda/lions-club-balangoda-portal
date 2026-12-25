import React from 'react';
import type { Metadata } from 'next';
import { buildCanonicalUrl, SITE_NAME } from '../../lib/seo.ts';

export const metadata: Metadata = {
  title: `Volunteer With Us | ${SITE_NAME}`,
  description:
    'Register to volunteer with the Lions Club of Balangoda (District 306) and support healthcare, education, environment, and poverty relief initiatives.',
  alternates: {
    canonical: buildCanonicalUrl('/volunteer'),
  },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: `Volunteer With Us | ${SITE_NAME}`,
    description:
      'Join Lions Club of Balangoda community service camps and humanitarian projects across Sabaragamuwa.',
    url: buildCanonicalUrl('/volunteer'),
  },
};

export default function VolunteerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
