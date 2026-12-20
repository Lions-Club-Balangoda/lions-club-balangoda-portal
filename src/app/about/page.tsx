import React from 'react';
import type { Metadata } from 'next';
import { AboutContent } from '../../components/about/AboutContent.tsx';

export const metadata: Metadata = {
  title: 'About Us | Lions Club of Balangoda',
  description:
    'Learn about the Lions Club of Balangoda (District 306, Sri Lanka), our mission, vision, heritage, and four humanitarian service pillars.',
};

export default function AboutPage() {
  return <AboutContent />;
}
