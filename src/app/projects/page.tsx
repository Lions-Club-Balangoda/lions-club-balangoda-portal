import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { ProjectsList } from '../../components/projects/ProjectsList';
import { getPublishedProjects } from '../../lib/projects-repository';
import { Project } from '../../types/project';

export const metadata: Metadata = {
  title: 'Community Projects & Service Archive | Lions Club of Balangoda',
  description:
    'Explore verified humanitarian service projects, eye screening camps, educational book drives, and reforestation initiatives organized by the Lions Club of Balangoda (District 306).',
};

function ProjectsLoadingFallback() {
  return (
    <div className="w-full max-w-full animate-pulse space-y-6">
      <div className="h-28 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <div className="h-64 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
        <div className="h-64 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
        <div className="h-64 bg-zinc-200 dark:bg-zinc-800 rounded-2xl" />
      </div>
    </div>
  );
}
export default async function ProjectsPage() {
  let initialProjects: Project[] = [];
  let initialError: string | null = null;

  try {
    // Database-backed retrieval via parameterised repository query
    initialProjects = getPublishedProjects();
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown server error';
    console.error('[ProjectsPage] Failed to fetch published projects:', message);
    initialError = 'Unable to load projects at this time.';
  }

  return (
    <div className="min-h-screen bg-[#f8f4ee] py-12 sm:py-16 px-4 sm:px-6 lg:px-8 w-full max-w-full overflow-x-hidden">
      <div className="mx-auto max-w-7xl w-full">
        {/* Page Header */}
        <header className="mb-10 sm:mb-14 pb-8 border-b border-[#e2d8cb]">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b08a4e] mb-2">
            Lions Clubs International &middot; District 306
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-[-0.02em] text-[#3e0f16]">
            Community Service Projects
          </h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base text-[#5c5052] leading-relaxed">
            Preserving our humanitarian service legacy across Balangoda, Medadumbara, and Kaltota.
            Browse verified service activities in healthcare, education, environmental protection,
            and poverty relief.
          </p>
        </header>

        {/* Main Projects List Container with Suspense for useSearchParams */}
        <main className="w-full max-w-full min-w-0">
          <Suspense fallback={<ProjectsLoadingFallback />}>
            <ProjectsList initialProjects={initialProjects} initialError={initialError} />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
