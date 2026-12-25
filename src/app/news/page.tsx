import React from 'react';
import type { Metadata } from 'next';
import { NewsList } from '../../components/news/NewsList.tsx';
import { getPublishedNewsFromDb } from '../../lib/news-repository.ts';

export const metadata: Metadata = {
  title: 'News & Announcements | Lions Club of Balangoda',
  description:
    'Stay updated with official news, press releases, and upcoming community activities from the Lions Club of Balangoda (District 306).',
};

export default function NewsPage() {
  const publishedNews = getPublishedNewsFromDb();

  return (
    <div className="min-h-screen bg-[#f8f4ee] py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Page Header */}
        <header className="mb-10 sm:mb-14 pb-8 border-b border-[#e2d8cb]">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#b08a4e] mb-2">
            Lions Clubs International &middot; District 306
          </p>
          <h1 className="font-serif text-3xl sm:text-5xl font-medium tracking-[-0.02em] text-[#3e0f16]">
            News &amp; Announcements
          </h1>
          <p className="mt-3 max-w-3xl text-sm sm:text-base text-[#5c5052] leading-relaxed">
            Read the latest updates, event briefings, and humanitarian impact reports directly from
            the Lions Club of Balangoda secretariat.
          </p>
        </header>

        {/* Public News Directory Slice */}
        <main>
          <NewsList initialNews={publishedNews} />
        </main>
      </div>
    </div>
  );
}
