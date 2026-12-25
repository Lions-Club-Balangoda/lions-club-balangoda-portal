import React from 'react';
import type { Metadata } from 'next';
import { AboutContent } from '../../components/about/AboutContent';
import { getVerifiedAboutData } from '../../lib/about-contact';
import { getVerifiedImpactStatistics } from '../../lib/impact-statistics-repository';

export const metadata: Metadata = {
  title: 'About Us | Lions Club of Balangoda - District 306 Sri Lanka',
  description:
    'Learn about the Lions Club of Balangoda charter heritage, mission, vision, humanitarian service pillars, verified impact, and executive leadership in District 306.',
};

export default function AboutPage() {
  const impactMetrics = getVerifiedImpactStatistics().map((stat) => ({
    key: stat.key,
    label: stat.label,
    value: stat.value,
    formattedValue: stat.formattedValue,
    description: stat.provenance.sourceReference,
    iconName: stat.iconName ?? 'Users',
  }));
  const aboutData = getVerifiedAboutData(impactMetrics);
  return <AboutContent data={aboutData} />;
}
