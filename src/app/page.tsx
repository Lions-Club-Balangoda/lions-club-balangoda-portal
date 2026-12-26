import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { HeroSection } from '../components/home/HeroSection';
import { ImpactMetricsSection } from '../components/home/ImpactMetricsSection';
import { ServicePillarsSection } from '../components/home/ServicePillarsSection';
import { MissionVisionSection } from '../components/home/MissionVisionSection';
import { HistorySection } from '../components/home/HistorySection';
import { getVerifiedImpactStatistics } from '../lib/impact-statistics-repository';
import { getSiteContentMap } from '../lib/site-content-repository';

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

async function LiveHomeContent() {
  await connection();
  const content = getSiteContentMap();
  return (
    <>
      <HeroSection content={content} />
      <MissionVisionSection content={content} />
      <Suspense fallback={null}>
        <VerifiedImpactMetricsLoader />
      </Suspense>
      <ServicePillarsSection />
      <HistorySection content={content} />
    </>
  );
}

export default function HomePage() {
  return (
    <div className="flex flex-col flex-1 w-full bg-white text-slate-900 dark:bg-[#0B1120] dark:text-white transition-colors">
      <Suspense
        fallback={
          <>
            <HeroSection />
            <MissionVisionSection />
            <ServicePillarsSection />
            <HistorySection />
          </>
        }
      >
        <LiveHomeContent />
      </Suspense>
    </div>
  );
}
