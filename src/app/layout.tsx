import React, { Suspense } from 'react';
import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { Navbar } from '../components/layout/Navbar';
import { Footer } from '../components/layout/Footer';
import { getSiteContentMap } from '../lib/site-content-repository.ts';
import { SITE_CONTENT_DEFAULTS } from '../lib/site-content-defaults.ts';
import { DEFAULT_OG_DESCRIPTION, getSiteUrl, SITE_NAME } from '../lib/seo.ts';

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: '--font-plus-jakarta-sans',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('lcb-theme');
    if (stored === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: `${SITE_NAME} | District 306 Sri Lanka`,
  description: DEFAULT_OG_DESCRIPTION,
  openGraph: {
    type: 'website',
    locale: 'en_LK',
    siteName: SITE_NAME,
    title: `${SITE_NAME} | District 306 Sri Lanka`,
    description: DEFAULT_OG_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} | District 306 Sri Lanka`,
    description: DEFAULT_OG_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  let siteContent = SITE_CONTENT_DEFAULTS;
  try {
    siteContent = getSiteContentMap();
  } catch {
    // Fallback to defaults when DB is unavailable at build time
  }

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-white text-slate-900 dark:bg-[#0B1120] dark:text-white antialiased font-sans transition-colors duration-200"
      >
        <Suspense fallback={<div className="h-16 sm:h-20 w-full bg-[#4A0000]" />}>
          <Navbar />
        </Suspense>
        <main className="flex-1 flex flex-col">{children}</main>
        <Footer initialContent={siteContent} />
      </body>
    </html>
  );
}
