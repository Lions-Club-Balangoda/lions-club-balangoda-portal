import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { HeroSection } from '../components/home/HeroSection';
import { ImpactMetricsSection } from '../components/home/ImpactMetricsSection';
import { ServicePillarsSection } from '../components/home/ServicePillarsSection';
import { MissionVisionSection } from '../components/home/MissionVisionSection';
import { HistorySection } from '../components/home/HistorySection';
import { getVerifiedImpactStatistics } from '../lib/impact-statistics-repository';

export const metadata: Metadata = {
  title: 'Lions Club of Balangoda | District 306 Sri Lanka - We Serve',
  description:
    'Official community portal of Lions Club of Balangoda (District 306). Explore our mission, vision, history, and humanitarian service pillars across healthcare, education, environment, and poverty relief.',
  keywords: [
    'Lions Club of Balangoda',
    'Lions District 306',
    'Balangoda Charity',
    'Balangoda Community Projects',
    'Vision Screenings Sri Lanka',
    'Sabaragamuwa Humanitarian Service',
  ],
};

async function VerifiedImpactMetricsLoader() {
  await connection();
  const metrics = getVerifiedImpactStatistics();
  return <ImpactMetricsSection metrics={metrics} />;
}

export default function HomePage() {
  return (
    <div className="flex flex-col flex-1 w-full bg-white text-slate-900 dark:bg-[#0B1120] dark:text-white transition-colors">
      {/* 1. Full-Bleed Deep Maroon Hero */}
      <HeroSection />

      {/* 2. About / Mission & Vision Split (sabraleos.org rhythm) */}
      <MissionVisionSection />

      {/* 3. Verified Community Impact Milestones (hidden if empty) */}
      <Suspense fallback={null}>
        <VerifiedImpactMetricsLoader />
      </Suspense>

      {/* 4. Four Core Humanitarian Service Pillars */}
      <ServicePillarsSection />

      {/* 5. Balangoda Charter Heritage & Deep Maroon Highlight Band */}
      <HistorySection />
    </div>
  );
}
